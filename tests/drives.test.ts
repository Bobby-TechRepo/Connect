import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type { Role, User } from "../src/common";
import FilesRepository from "../src/repositories/files_repository";
import { privateFolder } from "../src/utils/app";
import { drivesFor, listDrives, parseDrives, splitDrivePath } from "../src/utils/drives";

// Folders stand in for the drives, so that this runs on any computer. On Linux, E: really is another drive.
let base: string, other: string, files: FilesRepository;

const as = (role: Role): User => ({ id: role, email: "", username: role, role, accessLevel: "read-write", initialized: true, createdAt: new Date(), updatedAt: new Date() });
const admin = as("admin");

beforeAll(()=>{
    base = realpathSync(mkdtempSync(join(tmpdir(), "connect-drives-")));
    other = realpathSync(mkdtempSync(join(existsSync("/dev/shm") ? "/dev/shm" : tmpdir(), "connect-drives-")));

    for(const folder of ["d/users/me/Documents", "d/Photos/2025", "d/Windows/System32", "d/$RECYCLE.BIN", "d/System Volume Information"]){
        mkdirSync(join(base, folder), { recursive: true });
    }
    writeFileSync(join(base, "d/Photos/2025/a.jpg"), "photo");
    writeFileSync(join(base, "d/users/me/Documents/note.txt"), "note");
    writeFileSync(join(base, "secret.txt"), "secret");

    const roots: Record<string, string> = { "D:": join(base, "d"), "E:": other, "X:": join(base, "missing") };
    files = new FilesRepository({ homePath: join(base, "d/users/me"), driveRoot: letter => roots[letter], systemPaths: [join(base, "d/Windows")] });
});

afterAll(()=>{
    rmSync(base, { recursive: true, force: true });
    rmSync(other, { recursive: true, force: true });
});

test("nobody can reach the folder of this app, not even the admin", async ()=>{
    const homePath = join(base, "d/users/me");
    const appPath = join(homePath, "Apps/connect");
    mkdirSync(appPath, { recursive: true });
    writeFileSync(join(appPath, ".env"), "secret");
    symlinkSync(appPath, join(homePath, "Documents/link"), "junction");
    const repository = new FilesRepository({ homePath, appPath, driveRoot: letter => letter === "D:" ? join(base, "d") : undefined, systemPaths: [] });

    for(const [user, root] of [[as("user"), ""], [admin, ""], [admin, "/D:/users/me"]] as const){
        const attempts = [
            () => repository.get(user, `${root}/Apps/connect`),
            () => repository.get(user, `${root}/Documents/link`),
            () => repository.open(user, `${root}/Apps/connect/.env`),
            () => repository.open(user, `${root}/Documents/link/.env`),
            () => repository.copy({ user, filePath: `${root}/Apps/connect/.env`, dest: "/Documents" }),
            () => repository.copy({ user, filePath: `${root}/Apps/connect`, dest: "/Documents" }),
            () => repository.copy({ user, filePath: `${root}/Documents/link`, dest: "/Documents" }),
            () => repository.copy({ user, filePath: `${root}/Apps`, dest: "/Documents" }),
            () => repository.move({ user, filePath: `${root}/Apps/connect/.env`, dest: "/Documents" }),
            () => repository.move({ user, filePath: `${root}/Apps`, dest: "/Documents" }),
            () => repository.move({ user, filePath: "/Documents/note.txt", dest: `${root}/Apps/connect` }),
            () => repository.rename({ user, directory: `${root}/Apps/connect`, fileName: ".env", newName: "env.txt" }),
            () => repository.rename({ user, directory: `${root}/Apps`, fileName: "connect", newName: "x" }),
            () => repository.delete({ user, path: `${root}/Apps/connect`, fileName: ".env" }),
            () => repository.delete({ user, path: `${root}/`, fileName: "Apps" }),
            () => repository.createDir(user, `${root}/Apps/connect`, "new"),
            () => repository.save({ user, path: `${root}/Apps/connect`, file: new File(["x"], "x.txt") })
        ];
        for(const attempt of attempts){
            expect(await attempt().then(() => "allowed", error => error.code)).toBe(403);
        }
        expect((await repository.get(user, `${root}/Apps`)).files).toEqual([]);
    }
    expect(readFileSync(join(appPath, ".env"), "utf8")).toBe("secret");
    unlinkSync(join(homePath, "Documents/link"));
    rmSync(join(homePath, "Apps"), { recursive: true });
});

test("names that start with a dot are out of reach for everyone but the admin", async ()=>{
    const homePath = join(base, "dots");
    mkdirSync(join(homePath, "Documents/.keys"), { recursive: true });
    writeFileSync(join(homePath, "Documents/.keys/id"), "secret");
    writeFileSync(join(homePath, "Documents/.note"), "secret");
    writeFileSync(join(homePath, "Documents/a.txt"), "a");
    symlinkSync(join(homePath, "Documents/.keys"), join(homePath, "Documents/link"), "junction");
    const repository = new FilesRepository({ homePath, systemPaths: [] });

    for(const user of [as("user"), as("guest")]){
        const attempts = [
            () => repository.get(user, "/Documents/.keys"),
            () => repository.get(user, "/Documents/link"),
            () => repository.get(user, "/Documents/.missing"),
            () => repository.open(user, "/Documents/.note"),
            () => repository.open(user, "/Documents/.keys/id"),
            () => repository.open(user, "/Documents/link/id"),
            () => repository.copy({ user, filePath: "/Documents/.keys/id", dest: "/Documents" }),
            () => repository.copy({ user, filePath: "/Documents/a.txt", dest: "/Documents/.keys" }),
            () => repository.move({ user, filePath: "/Documents/.note", dest: "/" }),
            () => repository.rename({ user, directory: "/Documents", fileName: ".note", newName: "note" }),
            () => repository.rename({ user, directory: "/Documents", fileName: "a.txt", newName: ".a" }),
            () => repository.delete({ user, path: "/Documents", fileName: ".note" }),
            () => repository.createDir(user, "/Documents", ".new"),
            () => repository.save({ user, path: "/Documents", file: new File(["x"], ".new") })
        ];
        for(const attempt of attempts){
            expect(await attempt().then(() => "allowed", error => error.code)).toBe(403);
        }
        expect((await repository.get(user, "/Documents")).files.some(({ name }) => name.startsWith("."))).toBe(false);
    }
    expect(await (await repository.open(as("user"), "/Documents/a.txt")).file.text()).toBe("a");
    const names = async (user: User) => (await repository.get(user, "/Documents")).files.map(({ name }) => name).sort();
    const count = async (user: User) => (await repository.get(user, "/")).files.find(({ name }) => name === "Documents")!.fileCount;
    expect(await names(admin)).toEqual([".keys", ".note", "a.txt", "link"]);
    expect([await count(admin), await count(as("user"))]).toEqual([3, 2]);
    expect((await repository.get(admin, "/Documents/.keys")).files.map(({ path }) => path)).toEqual(["/Documents/.keys/id"]);
    expect(await (await repository.open(admin, "/Documents/.note")).file.text()).toBe("secret");
});

test("a program inside the project's dist folder keeps the whole project private", ()=>{
    const project = join(base, "project");
    mkdirSync(join(project, "dist/connect"), { recursive: true });
    expect(privateFolder(join(project, "dist/connect"))).toBe(join(project, "dist/connect"));
    writeFileSync(join(project, "release.ts"), "");
    expect(privateFolder(join(project, "dist/connect"))).toBe(project);
    expect(privateFolder(project)).toBe(project);
});

// Reaching a folder that this app runs from has to be refused
const expectProtected = async (repository: FilesRepository, parent: string, name: string) =>{
    const user = as("user");
    const attempts = [
        () => repository.get(user, `${parent}/${name}`),
        () => repository.delete({ user, path: parent, fileName: name }),
        () => repository.move({ user, filePath: `${parent}/${name}`, dest: "/Documents" }),
        () => repository.rename({ user, directory: parent, fileName: name, newName: "x" }),
        () => repository.delete({ user: admin, path: parent, fileName: name })
    ];
    for(const attempt of attempts){
        expect(await attempt().then(() => "allowed", error => error.code)).toBe(403);
    }
}

test("folders are protected when they are set up through a link", async ()=>{
    const real = join(base, "linked/real");
    const link = join(base, "linked/link");
    mkdirSync(join(real, "Documents"), { recursive: true });
    mkdirSync(join(real, "app"));
    mkdirSync(join(real, "system/inner"), { recursive: true });
    symlinkSync(real, link, "junction");

    const repository = new FilesRepository({ homePath: link, appPath: join(link, "app"), systemPaths: [join(link, "system")] });
    await expectProtected(repository, "", "app");
    await expect(repository.delete({ user: admin, path: "/system", fileName: "inner" })).rejects.toThrow("system folders");
});

test.if(process.platform === "win32")("folders are protected when they are named by their short Windows name", async ()=>{
    const homePath = join(base, "short");
    const appPath = join(homePath, "connect application");
    mkdirSync(join(homePath, "Documents"), { recursive: true });
    mkdirSync(appPath);

    const script = "(New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:FOLDER).ShortName";
    const shortName = Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], { env: { ...process.env, FOLDER: appPath } }).stdout.toString().trim();
    // Short names can be turned off for a drive
    if(shortName && existsSync(join(homePath, shortName))){
        await expectProtected(new FilesRepository({ homePath, appPath, systemPaths: [] }), "", shortName);
    }
    expect(existsSync(appPath)).toBe(true);
}, 20_000);

test("a drive path is told apart from a path in the home folder", ()=>{
    expect(splitDrivePath("/D:")).toEqual({ letter: "D:", rest: "" });
    expect(splitDrivePath("/d:/Photos/2025")).toEqual({ letter: "D:", rest: "Photos/2025" });
    expect(splitDrivePath("D:\\Photos")).toEqual({ letter: "D:", rest: "Photos" });
    for(const path of ["/", "/Documents", "/Documents/D:", "/DD:/a", "/D:a"]){
        expect(splitDrivePath(path)).toBeUndefined();
    }
});

test("the drives reported by Windows are read", ()=>{
    const output = [
        `{"DeviceID":"D:","VolumeName":"Données","FileSystem":"NTFS","DriveType":3,"Size":1000,"FreeSpace":250}`,
        `{"DeviceID":"F:","VolumeName":null,"FileSystem":null,"DriveType":5,"Size":null,"FreeSpace":null}`,
        `{"DeviceID":"C:","VolumeName":"","FileSystem":"NTFS","DriveType":3,"Size":2000,"FreeSpace":0}`
    ].join("\r\n") + "\r\n";

    expect(parseDrives(output)).toEqual([
        { letter: "C:", label: "", type: "local", fileSystem: "NTFS", total: 2000, free: 0 },
        { letter: "D:", label: "Données", type: "local", fileSystem: "NTFS", total: 1000, free: 250 }
    ]);
    expect(parseDrives("")).toEqual([]);
});

test.if(process.platform === "win32")("this computer's drives are listed", async ()=>{
    const drives = await listDrives();
    const system = drives.find(({ letter }) => letter === process.env.SystemDrive);
    expect(system!.total).toBeGreaterThan(system!.free);

    const { path, files } = await new FilesRepository().get(admin, `/${process.env.SystemDrive}`);
    expect(path).toBe(`/${process.env.SystemDrive}`);
    expect(files.some(({ name }) => name.toLowerCase() === "windows")).toBe(true);
}, 20_000);

test("only the admin gets every drive, for others the main one opens the home folder", ()=>{
    const drive = (letter: string) => ({ letter, label: "", type: "local" as const, fileSystem: "NTFS", total: 10, free: 5 });
    const paths = (role: Role, letters: string[], main: string) => drivesFor(role, letters.map(drive), main).map(({ letter, path }) => [letter, path]);

    expect(paths("admin", ["C:", "D:"], "C:")).toEqual([["C:", "/C:"], ["D:", "/D:"]]);
    for(const role of ["user", "guest"] as const){
        expect(paths(role, ["C:", "D:"], "C:")).toEqual([["C:", "/"]]);
    }
    // Linux
    expect(paths("user", ["/"], "/")).toEqual([["/", "/"]]);
    expect(paths("admin", ["/"], "/")).toEqual([["/", "/"]]);
});

test("the admin can browse a drive, without what Windows keeps there", async ()=>{
    const drive = await files.get(admin, "/D:");
    expect([drive.name, drive.path, drive.files.map(({ path }) => path)]).toEqual(["D:", "/D:", ["/D:/Photos", "/D:/users", "/D:/Windows"]]);
    expect((await files.get(admin, "/D:/Photos/2025")).files[0]!.path).toBe("/D:/Photos/2025/a.jpg");
    expect(await (await files.open(admin, "/D:/Photos/2025/a.jpg")).file.text()).toBe("photo");
});

test("nobody else can use a drive, for anything", async ()=>{
    for(const user of [as("user"), as("guest")]){
        const attempts = [
            ()=> files.get(user, "/D:"), ()=> files.get(user, "\\d:\\Photos"), ()=> files.open(user, "/D:/Photos/2025/a.jpg"),
            ()=> files.createDir(user, "/D:", "new"), ()=> files.save({ user, path: "/D:", file: new File(["x"], "x.txt") }),
            ()=> files.move({ user, filePath: "/D:/Photos", dest: "/" }), ()=> files.move({ user, filePath: "/Documents/note.txt", dest: "/D:" }),
            ()=> files.copy({ user, filePath: "/D:/Photos", dest: "/" }), ()=> files.copy({ user, filePath: "/Documents/note.txt", dest: "/D:" }),
            ()=> files.rename({ user, directory: "/D:", fileName: "Photos", newName: "x" }), ()=> files.delete({ user, path: "/D:", fileName: "Photos" })
        ];
        for(const attempt of attempts){
            await expect(attempt()).rejects.toThrow("only the admin can open drives");
        }
    }
});

test("a drive can't be left, and one that isn't there is reported", async ()=>{
    await expect(files.open(admin, "/D:/../secret.txt")).rejects.toThrow("not allowed");
    await expect(files.get(admin, "/X:")).rejects.toThrow("drive X: isn't available");
});

test("system folders, and what holds the home folder, can't be changed", async ()=>{
    const refused = [
        ()=> files.createDir(admin, "/D:/Windows", "new"), ()=> files.save({ user: admin, path: "/D:/Windows/System32", file: new File(["x"], "x.dll") }),
        ()=> files.delete({ user: admin, path: "/D:/Windows", fileName: "System32" }), ()=> files.delete({ user: admin, path: "/D:", fileName: "Windows" }),
        ()=> files.move({ user: admin, filePath: "/D:/Photos", dest: "/D:/Windows" }), ()=> files.rename({ user: admin, directory: "/D:", fileName: "Windows", newName: "x" }),
        ()=> files.delete({ user: admin, path: "/D:", fileName: "users" }), ()=> files.delete({ user: admin, path: "/D:/users", fileName: "me" })
    ];
    for(const attempt of refused){
        await expect(attempt()).rejects.toThrow(/system/);
    }
    await expect(files.move({ user: admin, filePath: "/D:", dest: "/" })).rejects.toThrow("a drive can't be changed");
    await expect(files.copy({ user: admin, filePath: "/D:", dest: "/" })).rejects.toThrow("a whole drive can't be copied");
});

test("files can be moved from one drive to another", async ()=>{
    await files.move({ user: admin, filePath: "/D:/Photos", dest: "/E:" });
    expect(existsSync(join(base, "d/Photos"))).toBe(false);
    expect(readFileSync(join(other, "Photos/2025/a.jpg"), "utf8")).toBe("photo");

    mkdirSync(join(base, "d/Photos"));
    await files.move({ user: admin, filePath: "/E:/Photos", dest: "/D:" });
    expect(readdirSync(other)).toEqual([]);
    expect(readFileSync(join(base, "d/Photos-1/2025/a.jpg"), "utf8")).toBe("photo");
});
