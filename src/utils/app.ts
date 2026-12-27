// Has to be the first import of the server: other modules read the environment and the current folder as they load.
import { existsSync, readFileSync } from "fs";
import { basename, dirname, join, resolve } from "path";
import { parseEnv } from "util";

// Set by release.ts when it compiles Connect into a program
export const isPackaged = process.env.CONNECT_PACKAGED === "true";

const SETTINGS = ["ADMIN_PASSWORD", "ADMIN_USERNAME", "ADMIN_PASSWORD_RESET", "JWT_SECRET", "PORT", "TLS_CERT", "TLS_KEY", "COOKIE_SECURE"];

// The program can be started from any folder, so relative paths in .env start at the folder of the program
const absoluteDatabase = (url: string): string =>{
    const [path = "", options] = url.replace(/^file:/, "").split("?");
    return `file:${resolve(path).replaceAll("\\", "/")}${options ? `?${options}` : ""}`;
}

if(isPackaged){
    process.chdir(dirname(process.execPath));

    if(existsSync(".env")){
        for(const [name, value] of Object.entries(parseEnv(readFileSync(".env", "utf8")))){
            process.env[name] ??= value;
        }
    }
    // Prisma also reads the .env of the folder the program was built in, but only for names that aren't set yet
    for(const name of SETTINGS){
        process.env[name] ??= "";
    }
    process.env.DATABASE_URL = absoluteDatabase(process.env.DATABASE_URL || "file:./dev.db");
    process.env.PRISMA_QUERY_ENGINE_LIBRARY = resolve("lib/query_engine.node");
}

// The folder that nobody can open through Connect, because it holds .env and the database.
// A program that is still where release.ts built it is inside the project, which has a .env of its own.
export const privateFolder = (folder: string): string =>{
    const project = resolve(folder, "../..");
    return basename(dirname(folder)) === "dist" && existsSync(join(project, "release.ts")) ? project : folder;
}

const library = process.platform === "win32" ? "file_handle.dll" : "libfile_handle.so";

export const libraryPath = join(process.cwd(), isPackaged ? "lib" : "file-handle/target/release", library);
export const migrationsPath = join(process.cwd(), "lib/migrations");
