import { randomBytes } from "crypto";
import { existsSync, readFileSync, writeFileSync } from "fs";
import path from "path";

const secretPath = path.join(process.cwd(), ".jwt-secret");

// Uses JWT_SECRET when it is set, otherwise a random secret that is created once and kept out of Git.
const loadSecret = (): string =>{
    if(process.env.JWT_SECRET){
        return process.env.JWT_SECRET;
    }

    if(!existsSync(secretPath)){
        writeFileSync(secretPath, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
    }

    const secret = readFileSync(secretPath, "utf8").trim();
    if(!secret){
        throw new Error(`${secretPath} is empty, delete it to create a new one`);
    }
    return secret;
}

export const signingSecret = loadSecret();
