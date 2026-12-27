// Builds Connect into dist/connect: the program, and the files it needs next to it. Run it with: bun run package
import { cpSync, mkdirSync, readdirSync, rmSync } from "fs";
import { join } from "path";

const isWindows = process.platform === "win32";
const folder = join(import.meta.dir, "dist", "connect");
const library = isWindows ? "file_handle.dll" : "libfile_handle.so";

const run = (command: string[], cwd = import.meta.dir) =>{
    console.log(`> ${command.join(" ")}`);
    if(Bun.spawnSync(command, { cwd, stdout: "inherit", stderr: "inherit" }).exitCode !== 0){
        console.error(`\n${command[0]} failed, so the program wasn't built`);
        process.exit(1);
    }
}

run(["cargo", "build", "--release", "--locked"], join(import.meta.dir, "file-handle"));
run(["bun", "x", "prisma", "generate"]);

// Only what this script makes is replaced, so a .env and database of a program that was used here are kept
mkdirSync(folder, { recursive: true });
for(const name of [isWindows ? "connect.exe" : "connect", "lib", "public"]){
    rmSync(join(folder, name), { recursive: true, force: true });
}

run(["bun", "build.ts", join(folder, "public", "js")]);
run(["bun", "x", "sass", "--no-source-map", "--style=compressed", `src/sass:${join(folder, "public", "css")}`]);
cpSync("public/images", join(folder, "public", "images"), { recursive: true });
cpSync("public/favicon.ico", join(folder, "public", "favicon.ico"));

const client = "src/generated/prisma";
const engine = readdirSync(client).find(name => name.includes("query_engine") && name.endsWith(".node"));
if(!engine){
    throw new Error(`no Prisma query engine in ${client}`);
}
cpSync(join(client, engine), join(folder, "lib", "query_engine.node"));
cpSync(join("file-handle/target/release", library), join(folder, "lib", library));
cpSync("prisma/migrations", join(folder, "lib", "migrations"), { recursive: true });

// Never the .env of this project: it holds passwords
cpSync(".env-sample", join(folder, ".env-sample"));
cpSync("docs/start-here.txt", join(folder, "START-HERE.txt"));

run([
    "bun", "build", "--compile", "--minify", "src/index.ts", "--outfile", join(folder, "connect"),
    "--define", 'process.env.CONNECT_PACKAGED="true"',
    // src/utils/app.ts reads the .env next to the program instead of one in the folder it is started from
    "--no-compile-autoload-dotenv", "--no-compile-autoload-bunfig"
]);
console.log(`\nConnect is ready in ${folder}`);
