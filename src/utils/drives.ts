import { statfs } from "fs/promises";
import { homedir } from "os";
import type { Drive, DriveType, OpenableDrive, Role } from "../common";

const isWindows = process.platform === "win32";

// How long a list is reused. Reading it starts a process, and pages ask for it often.
const FRESH_FOR = 5000;
const GIVE_UP_AFTER = 10_000;

// "/D:/Photos" is on drive D:. Windows doesn't allow ":" in names, so this never clashes with a folder.
const DRIVE_PATH = /^[\\/]*([a-z]:)(?:[\\/]+(.*))?$/is;

export const splitDrivePath = (path: string): { letter: string, rest: string } | undefined =>{
    const match = DRIVE_PATH.exec(path);
    return match ? { letter: match[1]!.toUpperCase(), rest: match[2] ?? "" } : undefined;
}

export const driveRoot = (letter: string): string | undefined => isWindows ? `${letter}\\` : undefined;

const driveTypes: Record<number, DriveType> = { 2: "removable", 3: "local", 4: "network", 5: "disc" };

// One line of JSON for each drive
const SCRIPT = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Get-CimInstance Win32_LogicalDisk | ForEach-Object {
    $_ | Select-Object DeviceID, VolumeName, FileSystem, DriveType, Size, FreeSpace | ConvertTo-Json -Compress
}`;

// Card readers and disc drives without anything in them have no size, and can't be opened
export const parseDrives = (output: string): Drive[] =>{
    const drives: Drive[] = [];
    for(const line of output.replace(/^\uFEFF/, "").split(/\r?\n/).filter(line => line.trim() !== "")){
        const { DeviceID, VolumeName, FileSystem, DriveType, Size, FreeSpace } = JSON.parse(line);
        if(Size){
            drives.push({ letter: DeviceID, label: VolumeName || "", type: driveTypes[DriveType] ?? "local", fileSystem: FileSystem || "", total: Number(Size), free: Number(FreeSpace) });
        }
    }
    return drives.sort((a, b)=> a.letter.localeCompare(b.letter));
}

// Linux has no drive letters. There, the main drive is the one that holds the home folder.
const readMainDrive = async (): Promise<Drive> =>{
    const { bsize, blocks, bavail } = await statfs(homedir());
    return { letter: "/", label: "", type: "local", fileSystem: "", total: blocks * bsize, free: bavail * bsize };
}

const readDrives = async (): Promise<Drive[]> =>{
    if(!isWindows){
        return [await readMainDrive()];
    }

    const child = Bun.spawn(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", SCRIPT], { stdout: "pipe", stderr: "pipe", windowsHide: true });
    const timeout = setTimeout(()=> child.kill(), GIVE_UP_AFTER);
    try{
        const [output, errors, exitCode] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
        if(exitCode !== 0){
            throw new Error(`reading the drives failed (${exitCode}): ${errors}`);
        }
        return parseDrives(output);
    }finally{
        clearTimeout(timeout);
    }
}

let latest: { time: number, drives: Promise<Drive[]> } | undefined;

// The drives that can be opened now, with their size and free space
export const listDrives = (): Promise<Drive[]> =>{
    if(!latest || Date.now() - latest.time > FRESH_FOR){
        const current = { time: Date.now(), drives: readDrives() };
        current.drives.catch(()=>{
            if(latest === current){
                latest = undefined; // a failure isn't worth keeping
            }
        });
        latest = current;
    }
    return latest.drives;
}

const systemDrive = isWindows ? (process.env.SystemDrive ?? "C:").toUpperCase() : "/";

// The admin can open every drive. Everyone else only sees the main one, which takes them to the home folder.
export const drivesFor = (role: Role, drives: Drive[], main = systemDrive): OpenableDrive[] =>{
    if(role === "admin"){
        return drives.map(drive => ({ ...drive, path: splitDrivePath(drive.letter) ? `/${drive.letter}` : "/" }));
    }
    return drives.filter(({ letter }) => letter === main).map(drive => ({ ...drive, path: "/" }));
}
