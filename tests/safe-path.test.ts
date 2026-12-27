import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { checkName, resolveEntry, resolveInside } from "../src/utils/safe-path";
import { LoginLimiter } from "../src/utils/login-limiter";

let base: string, root: string;

beforeAll(()=>{
    base = realpathSync.native(mkdtempSync(join(tmpdir(), "connect-paths-")));
    root = join(base, "home");
    mkdirSync(join(root, "Documents"), { recursive: true });
    mkdirSync(join(base, "outside"));
    writeFileSync(join(base, "outside", "secret.txt"), "secret");

    // "junction" lets this run on Windows without administrator rights
    symlinkSync(join(base, "outside"), join(root, "Documents", "escape"), "junction");
    symlinkSync(join(base, "missing"), join(root, "Documents", "broken"), "junction");
    symlinkSync(join(root, "Documents"), join(root, "docs"), "junction");
});

afterAll(()=> rmSync(base, { recursive: true, force: true }));

test("paths inside the root are resolved", async ()=>{
    expect(await resolveInside(root, "/")).toBe(root);
    expect(await resolveInside(root, "/Documents")).toBe(join(root, "Documents"));
    expect(await resolveInside(root, "//Documents/./new/file.txt")).toBe(join(root, "Documents", "new", "file.txt"));
    expect(await resolveInside(root, "/docs")).toBe(join(root, "Documents"));
});

test("paths that leave the root are refused", async ()=>{
    for(const path of ["..", "/../outside/secret.txt", "/Documents/../../outside", "/Documents/escape", "/Documents/escape/secret.txt", "/Documents/escape/new.txt", "/Documents/broken", "/Documents/broken/new.txt", "/a\0b"]){
        await expect(resolveInside(root, path)).rejects.toThrow();
    }
});

test("a link can be named as an entry without being followed", async ()=>{
    expect(await resolveEntry(root, "/Documents", "escape")).toBe(join(root, "Documents", "escape"));
    await expect(resolveEntry(root, "/Documents/escape", "secret.txt")).rejects.toThrow();
});

test("names can't be paths", ()=>{
    expect(checkName("100% #1 é.txt")).toBe("100% #1 é.txt");
    for(const name of ["", ".", "..", "a/b", "../a", "/a", "a/"]){
        expect(()=> checkName(name)).toThrow();
    }
});

test.if(process.platform === "win32")("Windows forms of a path are refused", ()=>{
    for(const name of ["..\\a", "a\\b", "C:", "a.txt:stream", "a.", ".. ", "CON", "nul.txt"]){
        expect(()=> checkName(name)).toThrow();
    }
});

test("the login limiter blocks after the limit and recovers", async ()=>{
    const limiter = new LoginLimiter(2, 50);
    expect([limiter.tryAttempt("a"), limiter.tryAttempt("a"), limiter.tryAttempt("a"), limiter.tryAttempt("b")]).toEqual([true, true, false, true]);
    await Bun.sleep(60);
    expect(limiter.tryAttempt("a")).toBe(true);
});
