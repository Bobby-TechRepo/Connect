// Runs the real server against a temporary home folder and database.
// Needs the native module: bun run compile-rs
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { PrismaClient } from "../src/generated/prisma/client";

setDefaultTimeout(60_000);

const PORT = 3999;
const URL_BASE = `http://localhost:${PORT}`;

let base: string, home: string, outside: string, database: PrismaClient;
let server: ReturnType<typeof Bun.spawn> | undefined;
let env: Record<string, string>;
let admin: string, guest: string, user: string, userID: string, invite: string;

const startServer = async (extra: Record<string, string> = {}) =>{
    server = Bun.spawn(["bun", "src/index.ts"], { env: { ...env, ...extra }, stdout: Bun.file(join(base, "server.log")), stderr: "ignore" });
    for(let i = 0; i < 100; i++){
        if(await fetch(`${URL_BASE}/config`).then(response => response.ok).catch(() => false)){
            return;
        }
        await Bun.sleep(100);
    }
    throw new Error("the server didn't start, is the native module compiled?");
}

const stopServer = async () =>{
    server?.kill();
    await server?.exited;
}

const call = async (method: string, path: string, cookie?: string, body?: any) =>{
    const isForm = body instanceof FormData;
    const response = await fetch(URL_BASE + path, {
        method,
        headers: { ...(cookie ? { cookie } : {}), ...(body && !isForm ? { "content-type": "application/json" } : {}) },
        body: isForm ? body : body && JSON.stringify(body)
    });
    const text = await response.text();
    let data: any = text;
    try{ data = JSON.parse(text); }catch{}
    return { status: response.status, data, cookie: response.headers.get("set-cookie")?.split(";")[0] ?? "", headers: response.headers };
}

const login = (email: string, password?: string) => call("POST", "/auth/login", undefined, { email, password });

const openSocket = async (path: string, cookie: string) =>{
    const messages: any[] = [];
    const socket = new WebSocket(`ws://localhost:${PORT}${path}`, { headers: { cookie } } as any);
    socket.onmessage = event => messages.push(JSON.parse(event.data));
    await new Promise((resolve, reject) =>{ socket.onopen = resolve; socket.onerror = reject; });

    const waitFor = async (matches: (message: any) => boolean) =>{
        for(let i = 0; i < 100; i++){
            const found = messages.find(matches);
            if(found) return found;
            await Bun.sleep(50);
        }
        throw new Error(`no matching message in ${JSON.stringify(messages)}`);
    }
    const run = (operation: string, data: any) =>{
        messages.length = 0;
        socket.send(JSON.stringify({ operation, data }));
        return waitFor(message => message.completed || message.status !== 200);
    }
    return { socket, waitFor, run };
}

const write = (path: string, text: string) =>{
    mkdirSync(join(home, path, ".."), { recursive: true });
    writeFileSync(join(home, path), text);
}
const read = (path: string) => readFileSync(join(home, path), "utf8");

beforeAll(async ()=>{
    base = realpathSync(mkdtempSync(join(tmpdir(), "connect-server-")));
    home = join(base, "home");
    outside = join(base, "outside");
    mkdirSync(outside);
    for(const folder of ["Documents", "Desktop", "Private"]){
        mkdirSync(join(home, folder), { recursive: true });
    }
    writeFileSync(join(outside, "secret.txt"), "secret");
    writeFileSync(join(outside, "clip.mp4"), "video");

    const DATABASE_URL = `file:${join(base, "test.db").replaceAll("\\", "/")}`;
    env = { ...process.env as Record<string, string>, HOME: home, USERPROFILE: home, DATABASE_URL, PORT: String(PORT), JWT_SECRET: "test-only", TLS_CERT: "", TLS_KEY: "", COOKIE_SECURE: "", ADMIN_PASSWORD_RESET: "", ADMIN_USERNAME: "admin", ADMIN_PASSWORD: "admin-pass" };

    const migration = Bun.spawnSync(["bun", "x", "prisma", "migrate", "deploy"], { env, stdout: "pipe", stderr: "pipe" });
    if(migration.exitCode !== 0){
        throw new Error(migration.stderr.toString());
    }
    database = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });

    await startServer();
    admin = (await login("admin@connect.com", "admin-pass")).cookie;
    guest = (await call("POST", "/auth/register", undefined, { email: "guest@test.com", username: "guest", password: "guest-pass" })).cookie;
});

afterAll(async ()=>{
    await stopServer();
    await database?.$disconnect();
    rmSync(base, { recursive: true, force: true });
});

test("a new account can only be opened with its invite link, once", async ()=>{
    const created = await call("POST", "/api/user", admin, { email: "user@test.com", username: "useru", role: "user", accessLevel: "read-write" });
    expect(created.status).toBe(201);
    userID = created.data.user.id;
    invite = created.data.invite;

    expect((await login("user@test.com")).status).toBe(401);
    expect((await call("POST", "/auth/invite", undefined, { token: admin.slice("auth=".length), password: "user-pass" })).status).toBe(400);
    expect((await call("GET", "/api/user", `auth=${invite}`)).status).toBe(401);
    expect((await call("POST", "/auth/invite", undefined, { token: invite, password: "123" })).status).toBe(400);

    const again = await call("POST", "/api/user/invite", admin, { id: userID });
    expect(again.status).toBe(200);
    expect((await call("POST", "/api/user/invite", guest, { id: userID })).status).toBe(401);

    const accepted = await call("POST", "/auth/invite", undefined, { token: invite, password: "user-pass" });
    expect(accepted.status).toBe(201);
    user = accepted.cookie;
    expect((await call("GET", "/api/user", user)).data.user.username).toBe("useru");

    expect((await call("POST", "/auth/invite", undefined, { token: again.data.invite, password: "other-pass" })).status).toBe(400);
    expect((await login("user@test.com", "user-pass")).status).toBe(200);
});

test("passwords are hashed and never logged", async ()=>{
    for(const { password } of await database.credentials.findMany()){
        expect(password).toStartWith("$argon2");
    }
    expect(readFileSync(join(base, "server.log"), "utf8")).not.toContain("guest-pass");
});

test("the main drive is shown to everyone who is signed in", async ()=>{
    expect((await call("GET", "/drives")).status).toBe(401);
    for(const cookie of [guest, user]){
        const { status, data } = await call("GET", "/drives", cookie);
        expect(status).toBe(200);
        expect(data).toHaveLength(1);
        expect(data[0].path).toBe("/");
        expect(data[0].total).toBeGreaterThan(data[0].free);
    }
});

test("no operation can leave the home folder", async ()=>{
    write("Documents/mine.txt", "mine");
    const up = "/../outside";
    const attempts = await Promise.all([
        call("GET", "/download/..%2Foutside%2Fsecret.txt", user),
        call("GET", "/files/..%2Foutside%2Fsecret.txt", user),
        call("GET", "/files/..%2Foutside%2Fclip.mp4", guest),
        call("GET", "/api/..%2Foutside", user),
        call("POST", "/api/", user, { name: "made", directory: up }),
        call("POST", "/api/", user, { name: "../../outside/made", directory: "/Documents" }),
        call("DELETE", "/api/", user, { file: "secret.txt", directory: up }),
        call("DELETE", "/api/", user, { file: "../../outside/secret.txt", directory: "/Documents" }),
        call("DELETE", "/api/", user, { file: "", directory: "/" }),
        call("PATCH", "/api/move", user, { filePath: "/Documents/mine.txt", dest: up }),
        call("PATCH", "/api/move", user, { filePath: `${up}/secret.txt`, dest: "/Documents" }),
        call("PATCH", "/api/copy", user, { filePath: `${up}/secret.txt`, dest: "/Documents" }),
        call("PATCH", "/api/copy", user, { filePath: "/Documents/mine.txt", dest: up }),
        call("PATCH", "/api/rename", user, { directory: "/Documents", fileName: "mine.txt", newName: "../../outside/mine.txt" })
    ]);
    expect(attempts.map(({ status }) => status >= 400 && status < 500)).toEqual(attempts.map(() => true));

    const form = new FormData();
    form.append("file", new File(["x"], "up.txt"));
    form.append("dest", up);
    expect((await call("POST", "/api/upload", user, form)).status).toBe(403);

    const { socket, run } = await openSocket("/api/process", user);
    expect((await run("delete", { path: up, file: "secret.txt" })).status).toBe(403);
    expect((await run("copy", { filePath: `${up}/secret.txt`, destination: "/Documents" })).status).toBe(403);
    socket.close();

    expect(readFileSync(join(outside, "secret.txt"), "utf8")).toBe("secret");
    expect(existsSync(join(outside, "made")) || existsSync(join(outside, "up.txt")) || existsSync(join(outside, "mine.txt"))).toBe(false);
    expect(read("Documents/mine.txt")).toBe("mine");
});

test("guests only reach the library folders", async ()=>{
    write("Private/film.mp4", "film");
    write("Documents/film.mp4", "0123456789");
    write("Documents/note.txt", "note");

    expect((await call("GET", "/api/", guest)).data.files.map((file: any) => file.name)).toEqual(["Desktop", "Documents"]);
    expect((await call("GET", "/api/Private", guest)).status).toBe(403);
    expect((await call("GET", "/files/Private/film.mp4", guest)).status).toBe(403);
    expect((await call("GET", "/files/Documents/film.mp4", guest)).data).toBe("0123456789");
    expect((await call("GET", "/files/Documents/note.txt", guest)).status).toBe(403);
    expect((await call("GET", "/api/Private", user)).status).toBe(200);

    const part = await fetch(`${URL_BASE}/files/Documents/film.mp4`, { headers: { cookie: guest, range: "bytes=2-4" } });
    expect([part.status, await part.text()]).toEqual([206, "234"]);
});

test("unusual file names can be listed and downloaded", async ()=>{
    const name = "100% #1 é.txt";
    write(`Documents/odd names/${name}`, "odd");
    const listed = await call("GET", `/api/Documents/${encodeURIComponent("odd names")}`, user);
    expect(listed.data.files[0]).toMatchObject({ name, path: `/Documents/odd names/${name}`, isDir: false });
    expect((await call("GET", `/download/Documents/odd%20names/${encodeURIComponent(name)}`, user)).data).toBe("odd");
    expect((await call("GET", "/api/Documents/missing", user)).status).toBe(404);
    expect((await call("GET", "/files/Documents", user)).status).toBe(404);
});

test("rename and create never replace a file", async ()=>{
    write("Documents/r/a.txt", "a");
    write("Documents/r/b.txt", "b");
    expect((await call("PATCH", "/api/rename", user, { directory: "/Documents/r", fileName: "a.txt", newName: "b.txt" })).status).toBe(409);
    expect(read("Documents/r/b.txt")).toBe("b");
    expect((await call("PATCH", "/api/rename", user, { directory: "/Documents/r", fileName: "a.txt", newName: "A.txt" })).status).toBe(200);
    expect(read("Documents/r/A.txt")).toBe("a");
    expect((await call("POST", "/api/", user, { name: "r", directory: "/Documents" })).status).toBe(409);
});

test("uploads report the truth", async ()=>{
    write("Documents/blocker", "x");
    const upload = (dest: string, text: string) =>{
        const form = new FormData();
        form.append("file", new File([text], "Up.TXT"));
        form.append("dest", dest);
        return call("POST", "/api/upload", user, form);
    }
    expect((await upload("/Documents/blocker", "x")).status).toBe(404);
    expect((await upload("/Desktop", "one")).status).toBe(201);
    expect((await upload("/Desktop", "two")).status).toBe(201);
    expect([read("Desktop/Up.TXT"), read("Desktop/Up-1.TXT")]).toEqual(["one", "two"]);
});

test("copy and move work, but not into the folder itself", async ()=>{
    write("Documents/tree/sub/leaf.txt", "leaf");
    const { socket, run } = await openSocket("/api/process", user);
    expect((await run("copy", { filePath: "/Documents/tree", destination: "/Desktop" })).completed).toBe(true);
    expect(read("Desktop/tree/sub/leaf.txt")).toBe("leaf");
    expect((await run("copy", { filePath: "/Documents/tree", destination: "/Documents/tree/sub" })).status).toBe(400);
    socket.close();
    expect(existsSync(join(home, "Documents/tree/sub/tree"))).toBe(false);

    expect((await call("PATCH", "/api/move", user, { filePath: "/Documents/tree", dest: "/Documents/tree/sub" })).status).toBe(400);
    expect((await call("PATCH", "/api/move", user, { filePath: "/Documents/tree", dest: "/Desktop" })).status).toBe(200);
    expect(read("Desktop/tree-1/sub/leaf.txt")).toBe("leaf");
});

test("deleting a folder removes links but not what they point to", async ()=>{
    write("Documents/linked/own.txt", "own");
    symlinkSync(outside, join(home, "Documents/linked/link"), "junction");
    const { socket, run } = await openSocket("/api/process", user);
    expect((await run("delete", { path: "/Documents", file: "linked" })).completed).toBe(true);
    expect(existsSync(join(home, "Documents/linked"))).toBe(false);

    symlinkSync(outside, join(home, "Documents/alone"), "junction");
    expect((await run("delete", { path: "/Documents", file: "alone" })).completed).toBe(true);
    expect(() => lstatSync(join(home, "Documents/alone"))).toThrow();
    socket.close();

    expect(readFileSync(join(outside, "secret.txt"), "utf8")).toBe("secret");
});

test("the admin is notified with the details", async ()=>{
    const { socket, waitFor } = await openSocket("/api/notifications", admin);
    write("Documents/n.txt", "n");
    await call("PATCH", "/api/rename", user, { directory: "/Documents", fileName: "n.txt", newName: "m.txt" });
    expect((await waitFor(message => message.operation === "notification")).notification.message).toContain("n.txt to m.txt");
    socket.close();
});

test("the admin can change their email and password", async ()=>{
    expect((await call("PATCH", "/api/user", admin, { email: "boss@test.com" })).data.email).toBe("boss@test.com");
    expect((await call("GET", "/api/user", guest)).status).toBe(200);

    const other = (await login("boss@test.com", "admin-pass")).cookie;
    expect((await call("PATCH", "/api/user/password", admin, { oldPassword: "wrong-pass", newPassword: "new-admin-pass" })).data.error.oldPassword).toBeString();
    expect((await call("PATCH", "/api/user/password", admin, { oldPassword: "admin-pass", newPassword: "new-admin-pass" })).status).toBe(200);
    expect((await call("GET", "/api/user", admin)).status).toBe(200);
    expect((await call("GET", "/api/user", other)).status).toBe(401);
});

test("a profile update can't change the role", async ()=>{
    await call("PATCH", "/api/user", guest, { role: "admin", accessLevel: "read-write", username: "guest2" });
    expect((await call("GET", "/api/user", guest)).data.user).toMatchObject({ role: "guest", accessLevel: "read-only", username: "guest2" });
});

test("maintenance mode keeps everyone but the admin out", async ()=>{
    const { socket, run } = await openSocket("/api/process", user);
    write("Documents/kept.txt", "kept");
    expect((await call("PATCH", "/config", admin, { maintenanceMode: true })).status).toBe(200);

    expect((await call("GET", "/api/", user)).status).toBe(503);
    expect((await call("GET", "/download/Documents/kept.txt", user)).status).toBe(503);
    expect((await run("delete", { path: "/Documents", file: "kept.txt" })).status).toBe(401);
    expect((await call("GET", "/api/", admin)).status).toBe(200);
    expect(read("Documents/kept.txt")).toBe("kept");

    await call("PATCH", "/config", admin, { maintenanceMode: false });
    expect((await call("GET", "/api/", user)).status).toBe(200);
    socket.close();
});

test("an open connection stops working when access is reduced or removed", async ()=>{
    write("Documents/safe.txt", "safe");
    const first = await openSocket("/api/process", user);
    await call("PATCH", "/api/user/access", admin, { id: userID, role: "user", accessLevel: "read-only" });
    expect((await first.run("delete", { path: "/Documents", file: "safe.txt" })).status).toBe(401);

    await call("DELETE", "/api/user", admin, { id: userID });
    expect((await first.run("delete", { path: "/Documents", file: "safe.txt" })).status).toBe(401);
    expect(read("Documents/safe.txt")).toBe("safe");
});

test("sign-in gives the same answer for unknown accounts and slows down guessing", async ()=>{
    const wrong = await login("guest@test.com", "wrong-pass");
    const unknown = await login("nobody@test.com", "wrong-pass");
    expect([wrong.status, wrong.data]).toEqual([unknown.status, unknown.data]);

    for(let i = 0; i < 4; i++){
        await login("guest@test.com", "wrong-pass");
    }
    expect((await login("guest@test.com", "guest-pass")).status).toBe(429);
});

test("a restart keeps the admin's changes, hashes old passwords and can reset the admin", async ()=>{
    await stopServer();
    const { id } = (await database.credentials.findUnique({ where: { email: "guest@test.com" } }))!;
    await database.credentials.update({ where: { id }, data: { password: "old-plain-text" } });

    await startServer();
    expect((await login("boss@test.com", "admin-pass")).status).toBe(401);
    expect((await login("boss@test.com", "new-admin-pass")).status).toBe(200);
    expect((await login("guest@test.com", "old-plain-text")).status).toBe(200);
    expect((await database.credentials.findUnique({ where: { id } }))!.password).toStartWith("$argon2");

    await stopServer();
    await startServer({ ADMIN_PASSWORD_RESET: "true" });
    expect((await login("boss@test.com", "admin-pass")).status).toBe(200);
});
