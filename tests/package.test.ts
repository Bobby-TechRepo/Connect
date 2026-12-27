// Runs the program made by "bun run package" the way someone who downloaded it would. Skipped when it hasn't been built.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { applyMigrations } from "../src/utils/migrations";
import { Database } from "bun:sqlite";

setDefaultTimeout(60_000);

const PORT = 3998;
const URL_BASE = `http://localhost:${PORT}`;
const program = process.platform === "win32" ? "connect.exe" : "connect";
const built = join(import.meta.dir, "..", "dist", "connect");
const packaged = test.skipIf(!existsSync(join(built, program)));

let base: string, home: string, folder: string, elsewhere: string;
let server: ReturnType<typeof Bun.spawn> | undefined;

// The settings have to come from the .env next to the program, not from this computer or this project
const cleanEnv = () =>{
    const env = { ...process.env, HOME: home, USERPROFILE: home } as Record<string, string | undefined>;
    for(const name of ["DATABASE_URL", "ADMIN_PASSWORD", "ADMIN_USERNAME", "ADMIN_PASSWORD_RESET", "JWT_SECRET", "PORT", "TLS_CERT", "TLS_KEY", "COOKIE_SECURE"]){
        delete env[name];
    }
    return env;
}

const start = async () =>{
    const log = join(base, "program.log");
    server = Bun.spawn([join(folder, program)], { cwd: elsewhere, env: cleanEnv(), stdin: "ignore", stdout: "ignore", stderr: Bun.file(log) });
    for(let i = 0; i < 200 && server.exitCode === null; i++){
        if(await fetch(`${URL_BASE}/config`).then(response => response.ok).catch(() => false)){
            return;
        }
        await Bun.sleep(100);
    }
    throw new Error(`the program didn't start: ${readFileSync(log, "utf8")}`);
}

const stop = async () =>{
    server?.kill();
    await server?.exited;
}

const post = (path: string, body: any) => fetch(URL_BASE + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const cookieOf = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";
const status = async (path: string, cookie = "") => (await fetch(URL_BASE + path, { headers: { cookie } })).status;

beforeAll(()=>{
    base = realpathSync(mkdtempSync(join(tmpdir(), "connect-package-")));
    home = join(base, "home");
    folder = join(home, "Downloads", "connect app");
    elsewhere = join(base, "elsewhere");
    mkdirSync(folder, { recursive: true });
    mkdirSync(elsewhere);
    if(existsSync(join(built, program))){
        for(const name of [program, "lib", "public"]){
            cpSync(join(built, name), join(folder, name), { recursive: true });
        }
    }
    writeFileSync(join(folder, ".env"), `DATABASE_URL="file:./dev.db"\nADMIN_PASSWORD="right-pass"\nPORT=${PORT}\n`);
    writeFileSync(join(elsewhere, ".env"), `ADMIN_PASSWORD="wrong-pass"\nPORT=1\n`);
});

afterAll(async ()=>{
    await stop();
    rmSync(base, { recursive: true, force: true });
});

test("migrations run once, and one that fails changes nothing", ()=>{
    const migrations = join(base, "migrations");
    const url = `file:${join(base, "migrations.db")}`;
    cpSync(join(import.meta.dir, "..", "prisma", "migrations"), migrations, { recursive: true });

    expect(applyMigrations(url, migrations).length).toBeGreaterThan(0);
    expect(applyMigrations(url, migrations)).toEqual([]);

    mkdirSync(join(migrations, "99999999999999_broken"));
    writeFileSync(join(migrations, "99999999999999_broken", "migration.sql"), "CREATE TABLE Half (id INT); INSERT INTO Missing VALUES (1);");
    expect(() => applyMigrations(url, migrations)).toThrow();

    const database = new Database(join(base, "migrations.db"));
    expect(database.query("SELECT name FROM sqlite_master WHERE name = 'Half'").all()).toEqual([]);
    database.close();
});

packaged("the program sets up its database, and starts from any folder", async ()=>{
    await start();
    expect(existsSync(join(folder, "dev.db"))).toBe(true);
    expect((await post("/auth/login", { email: "admin@connect.com", password: "wrong-pass" })).status).not.toBe(200);
    expect((await post("/auth/login", { email: "admin@connect.com", password: "right-pass" })).status).toBe(200);
    for(const path of ["/", "/assets/css/app.css", "/assets/js/signin.js", "/assets/images/logo.png", "/favicon.ico"]){
        expect(await status(path)).toBe(200);
    }
});

packaged("the program doesn't start without an admin password, and says why", async ()=>{
    const empty = join(base, "empty");
    // a password in the project's own .env must not be used either
    for(const name of [program, "lib", "public"]){
        cpSync(join(built, name), join(empty, name), { recursive: true });
    }
    const attempt = Bun.spawn([join(empty, program)], { cwd: elsewhere, env: { ...cleanEnv(), PORT: "3997" }, stdin: "ignore", stdout: "ignore", stderr: "pipe", timeout: 20_000 });
    expect(await new Response(attempt.stderr).text()).toContain("set ADMIN_PASSWORD in the .env file");
    expect(await attempt.exited).toBe(1);
});

packaged("the native module copies files", async ()=>{
    const admin = cookieOf(await post("/auth/login", { email: "admin@connect.com", password: "right-pass" }));
    mkdirSync(join(home, "Documents"));
    writeFileSync(join(home, "Documents", "a.txt"), "a");
    const response = await fetch(`${URL_BASE}/api/copy`, { method: "PATCH", headers: { "content-type": "application/json", cookie: admin }, body: JSON.stringify({ filePath: "/Documents/a.txt", dest: "/Downloads" }) });
    expect(response.status).toBe(200);
    expect(readFileSync(join(home, "Downloads", "a.txt"), "utf8")).toBe("a");
});

packaged("accounts are kept after a restart, and nobody can open the program's folder", async ()=>{
    const guest = cookieOf(await post("/auth/register", { email: "guest@test.com", username: "guest", password: "guest-pass" }));
    await stop();
    await start();

    expect((await post("/auth/login", { email: "guest@test.com", password: "guest-pass" })).status).toBe(200);
    expect(await status("/api/Downloads", guest)).toBe(200);
    expect(await status("/api/Downloads/connect%20app", guest)).toBe(403);
    const admin = cookieOf(await post("/auth/login", { email: "admin@connect.com", password: "right-pass" }));
    for(const path of ["/api/Downloads/connect%20app", "/files/Downloads/connect%20app/.env", "/download/Downloads/connect%20app/.env", "/download/Downloads/connect%20app/dev.db"]){
        expect(await status(path, admin)).toBe(403);
    }
    const listing = await (await fetch(`${URL_BASE}/api/Downloads`, { headers: { cookie: admin } })).text();
    expect(listing).not.toContain("connect app");
});
