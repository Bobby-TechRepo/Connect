import { lstat, realpath } from "fs/promises";
import { basename, dirname, isAbsolute, join, relative, sep } from "path";
import { Err } from "./error";

const isWindows = process.platform === "win32";

const RESERVED_WINDOWS_NAME = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

const isMissing = (error: any) => error?.code === "ENOENT" || error?.code === "ENOTDIR";

// Splits a path sent by a client into names, refusing anything that could step out of its folder.
export const splitPath = (input: string): string[] =>{
    if(input.includes("\0")){
        throw new Err(400, undefined, "invalid path");
    }

    const names = (isWindows ? input.replaceAll("\\", "/") : input).split("/").filter(name => name !== "" && name !== ".");
    for(const name of names){
        if(name === ".."){
            throw new Err(403, undefined, "access to this path is not allowed");
        }
        // Windows ignores trailing dots and spaces, and gives these characters and names a special meaning
        if(isWindows && (/[<>:"|?*\x00-\x1f]|[. ]$/.test(name) || RESERVED_WINDOWS_NAME.test(name))){
            throw new Err(400, undefined, `invalid file name: ${name}`);
        }
    }
    return names;
}

// Checks that a client supplied value is a single file or folder name, not a path.
export const checkName = (name: string): string =>{
    const names = splitPath(name);
    if(names.length !== 1 || names[0] !== name){
        throw new Err(400, undefined, `invalid file name: ${name}`);
    }
    return name;
}

export const isInside = (parent: string, child: string): boolean =>{
    const path = relative(parent, child);
    return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

export const pathExists = async (path: string): Promise<boolean> =>{
    try{
        await lstat(path);
        return true;
    }catch(error){
        if(isMissing(error)){
            return false;
        }
        throw error;
    }
}

// Follows every link in the path. Names at the end that don't exist yet are kept as they are.
const followLinks = async (path: string): Promise<string> =>{
    try{
        return await realpath(path);
    }catch(error){
        if(!isMissing(error)){
            throw error;
        }
        // the name exists but can't be followed: a broken link, whose target could be anywhere
        if(await pathExists(path)){
            throw new Err(403, undefined, "access to this path is not allowed");
        }
        return join(await followLinks(dirname(path)), basename(path));
    }
}

// Turns a client supplied path into an absolute one that is guaranteed to be inside the root folder.
export const resolveInside = async (root: string, input: string): Promise<string> =>{
    const names = splitPath(input);
    const realRoot = await realpath(root);
    const path = await followLinks(join(realRoot, ...names));

    if(!isInside(realRoot, path)){
        throw new Err(403, undefined, "access to this path is not allowed");
    }
    return path;
}

// Like resolveInside, but a link in the last position is not followed, so the link itself can be moved or deleted.
export const resolveEntry = async (root: string, directory: string, name: string): Promise<string> =>{
    checkName(name);
    return join(await resolveInside(root, directory), name);
}
