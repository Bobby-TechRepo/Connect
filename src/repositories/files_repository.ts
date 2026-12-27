import { homedir } from "os";
import { join, parse, posix, relative, sep } from "path";
import { cp, lstat, mkdir, readdir, realpath, rename as fsRename, rm, stat } from 'fs/promises';
import { copy, deleteFile, type CopyProgressEvent, type DeletePregressEvent } from "../utils/file-handle_bridge";
import type { FileReport, User } from "../common";
import { Err } from "../utils/error";
import { checkName, isInside, pathExists, realEntry, realFolder, resolveEntry, resolveInside, splitPath } from "../utils/safe-path";
import { privateFolder } from "../utils/app";
import { driveRoot, splitDrivePath } from "../utils/drives";
import { fileName } from "../utils/util";

export interface DirectoryFile{ 
    name: string, path: string, size?: number, fileCount?: number, folderCount?: number, isDir: boolean 
}

export interface DirectoryDetails{
    name: string,
    path: string,
    files: DirectoryFile[]
}

type Report = (fileReport: FileReport) => void | Promise<void>;

// Kept by Windows for itself at the top of a drive
const SYSTEM_ENTRIES = ["system volume information", "pagefile.sys", "hiberfil.sys", "swapfile.sys", "dumpstack.log.tmp", "config.msi"];

const isHidden = (name: string) => name.startsWith(".");
const isSystemEntry = (name: string) => name.startsWith("$") || SYSTEM_ENTRIES.includes(name.toLowerCase());

const { SystemRoot, ProgramFiles, "ProgramFiles(x86)": ProgramFilesX86, ProgramData } = process.platform === "win32" ? process.env : {} as NodeJS.ProcessEnv;

// Where a path sent by a client starts: the home folder, or a drive for paths like "/D:/Photos"
interface Location{ root: string, path: string, drive?: string }

interface Options{
    homePath?: string,
    driveRoot?: (letter: string) => string | undefined,
    // folders that can be opened, but in which nothing can be changed
    systemPaths?: string[],
    appPath?: string
}

// Adds a number to the name until it doesn't clash with an existing file or folder.
const freePath = async (directory: string, name: string): Promise<string> =>{
    const { name: base, ext } = parse(name);

    let path = join(directory, name);
    for(let suffix = 1; await pathExists(path); suffix++){
        path = join(directory, `${base}-${suffix}${ext}`);
    }
    return path;
}

class FilesRepository{
    private homePath: string;
    private driveRoot: (letter: string) => string | undefined;
    private systemPaths: string[];
    private appPath: string;

    constructor(options: Options = {}){
        this.homePath = realFolder(options.homePath ?? homedir());
        this.driveRoot = options.driveRoot ?? driveRoot;
        const systemPaths = options.systemPaths ?? [SystemRoot, ProgramFiles, ProgramFilesX86, ProgramData].filter(path => path !== undefined);
        this.systemPaths = systemPaths.map(realFolder);
        this.appPath = realFolder(options.appPath ?? privateFolder(process.cwd()));
    }

    // Everyone starts in the home folder, only the admin can leave it for a drive
    private locate = async (user: User, input: string): Promise<Location> =>{
        const target = splitDrivePath(input);
        const root = target && this.driveRoot(target.letter);
        if(!target || !root){
            return { root: this.homePath, path: input };
        }

        if(user.role !== "admin"){
            throw new Err(403, undefined, "only the admin can open drives");
        }
        if(!await pathExists(root).catch(() => false)){
            throw new Err(404, undefined, `drive ${target.letter} isn't available`);
        }
        return { root, path: target.rest, drive: target.letter };
    }

    // Names that start with a dot often hold settings and keys. Only the admin can see and use them.
    private checkHidden = (user: User, name: string) =>{
        if(user.role !== "admin" && isHidden(name)){
            throw new Err(403, undefined, "names that start with a dot are only for the admin");
        }
    }

    // The folder of this app holds its passwords and database, so nobody can reach it from here, not even the admin
    private checkPrivate = async (user: User, path: string): Promise<string> =>{
        const real = await realEntry(path);
        if(isInside(this.appPath, real)){
            throw new Err(403, undefined, "the folder of this app can't be opened or changed from here");
        }
        // The real path is used, because a link or a short Windows name can lead to a hidden folder without the dot
        relative(this.homePath, real).split(sep).forEach(name => this.checkHidden(user, name));
        return path;
    }

    private resolve = async (user: User, input: string): Promise<string> =>{
        const { root, path } = await this.locate(user, input);
        return await this.checkPrivate(user, await resolveInside(root, path));
    }

    private resolveEntry = async (user: User, directory: string, name: string): Promise<string> =>{
        const { root, path } = await this.locate(user, directory);
        return await this.checkPrivate(user, await resolveEntry(root, path, name));
    }

    // Splits a path into the folder and the name of the file or folder it points to
    private entry = async (user: User, input: string): Promise<string> =>{
        const { root, path, drive } = await this.locate(user, input);
        const names = splitPath(path);
        const name = names.pop();
        if(!name){
            throw new Err(400, undefined, `${drive ? "a drive" : "the home folder"} can't be changed`);
        }
        return await this.checkPrivate(user, await resolveEntry(root, names.join("/"), name));
    }

    private checkWritable = (directory: string) =>{
        if(this.systemPaths.some(path => isInside(path, directory))){
            throw new Err(403, undefined, "system folders can't be changed");
        }
    }

    // Moving, renaming or deleting one of these, or a folder around it, would break this computer or this app
    private checkRemovable = async (entry: string) =>{
        const path = await realEntry(entry);
        this.checkWritable(path);
        if([...this.systemPaths, this.homePath, this.appPath].some(kept => isInside(path, kept))){
            throw new Err(403, undefined, "this folder is needed by the system or by this app, so it can't be moved, renamed or deleted");
        }
    }

    private directory = async (user: User, path: string): Promise<string> =>{
        const directory = await this.resolve(user, path);
        if(!await pathExists(directory) || !(await stat(directory)).isDirectory()){
            throw new Err(404, undefined, "folder not found");
        }
        return directory;
    }

    // Guests can only read what is inside the library folders
    private checkGuest = async (user: User, absolutePath: string) =>{
        if(user.role !== "guest"){
            return;
        }
        for(const library of FilesRepository.Libraries){
            const libraryPath = await realpath(join(this.homePath, library)).catch(() => undefined);
            if(libraryPath && isInside(libraryPath, absolutePath)){
                return;
            }
        }
        throw new Err(403, undefined, "you are not allowed to open this path");
    }

    get = async (user: User, input: string): Promise<DirectoryDetails> => {
        const { path: inner, drive } = await this.locate(user, input);
        const path = `/${[...(drive ? [drive] : []), ...splitPath(inner)].join("/")}`;
        const directory = await this.directory(user, path);
        const isDrive = path === `/${drive}`;

        const isShown = (name: string) => user.role === "admin" || !isHidden(name);

        let names: string[];
        if(user.role === "guest" && path === "/"){
            names = FilesRepository.Libraries;
        }else{
            await this.checkGuest(user, directory);
            names = (await readdir(directory)).filter(name => isShown(name) && !(isDrive && isSystemEntry(name)));
        }

        const folders: DirectoryFile[] = [];
        const files: DirectoryFile[] = [];
        for(const name of names){
            const absolutePath = join(directory, name);
            if(absolutePath === this.appPath){
                continue;
            }
            const filePath = posix.join(path, name);
            try {
                const stats = await stat(absolutePath);

                if(stats.isDirectory()){
                    const children = (await readdir(absolutePath, { withFileTypes: true })).filter(child => isShown(child.name));
                    const folderCount = children.filter(child => child.isDirectory()).length;

                    folders.push({ name, path: filePath, fileCount: children.length - folderCount, folderCount, isDir: true });
                }else{
                    files.push({ name, path: filePath, size: stats.size, isDir: false });
                }
            }catch (error) {
                console.error(`Error processing file ${name} in path ${path}:`, error);
            }
        }

        folders.sort((a, b)=> a.name.localeCompare(b.name));
        files.sort((a, b)=> a.name.localeCompare(b.name));

        return { name: path === "/" ? "Home" : posix.basename(path), path, files: [...folders, ...files] };
    }

    // Finds a file that the user is about to preview or download
    open = async (user: User, path: string) =>{
        const { path: inner } = await this.locate(user, path);
        const absolutePath = await this.resolve(user, path);
        await this.checkGuest(user, absolutePath);

        if(!await pathExists(absolutePath) || !(await stat(absolutePath)).isFile()){
            throw new Err(404, undefined, "File not found");
        }
        return { file: Bun.file(absolutePath), name: splitPath(inner).pop()! };
    }

    save = async (input: { user: User, path: string, file: File, report?: Report }) =>{
        const directory = await this.directory(input.user, input.path);
        this.checkWritable(directory);
        this.checkHidden(input.user, input.file.name);
        const finalPath = await freePath(directory, checkName(input.file.name));

        await Bun.write(finalPath, input.file);
        console.log(`finished saving file: ${finalPath}`);

        await input.report?.({ message: `${input.user.username} uploaded file: ${input.file.name} to path: ${input.path}`, ntype: "info" });
    }

    copy = async (input: { user: User, filePath: string, dest: string, onProcess?: (progress: CopyProgressEvent)=>void, report?: Report }) =>{
        const { root, path, drive } = await this.locate(input.user, input.filePath);
        if(splitPath(path).length === 0){
            throw new Err(400, undefined, `${drive ? "a whole drive" : "the home folder"} can't be copied`);
        }

        const source = await this.checkPrivate(input.user, await resolveInside(root, path));
        if(isInside(source, this.appPath)){
            throw new Err(403, undefined, "this folder contains the folder of this app, so it can't be copied");
        }
        if(!await pathExists(source)){
            throw new Err(404, undefined, "File not found");
        }

        const dest = await this.directory(input.user, input.dest);
        this.checkWritable(dest);
        if(isInside(source, dest)){
            throw new Err(400, undefined, "a folder can't be copied into itself");
        }

        await copy(source, dest, input.onProcess);
        await input.report?.({ message: `${input.user.username} copied file: ${fileName(input.filePath)} to path: ${input.dest}`, ntype: "info" });
    }

    move = async (input: { user: User, filePath: string, dest: string, report?: Report }) =>{
        const source = await this.entry(input.user, input.filePath);
        await this.checkRemovable(source);
        if(!await pathExists(source)){
            throw new Err(404, undefined, "File not found");
        }

        const dest = await this.directory(input.user, input.dest);
        this.checkWritable(dest);
        if(isInside(source, dest)){
            throw new Err(400, undefined, "a folder can't be moved into itself");
        }

        await this.relocate(source, await freePath(dest, parse(source).base));
        await input.report?.({ message: `${input.user.username} moved file: ${fileName(input.filePath)} to path: ${input.dest}`, ntype: "important" });
    }

    // A rename can't reach another drive, so there the files are copied, and removed once that has worked
    private relocate = async (source: string, dest: string) =>{
        try{
            await fsRename(source, dest);
        }catch(error: any){
            if(error?.code !== "EXDEV"){
                throw error;
            }
            try{
                await cp(source, dest, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true, errorOnExist: true, force: false });
            }catch(error){
                await rm(dest, { recursive: true, force: true }).catch((error)=> console.error("unable to clean up a failed move:", error));
                throw error;
            }
            await rm(source, { recursive: true });
        }
    }

    rename = async(input: { user: User, directory: string, fileName: string, newName: string, report?: Report }) =>{
        const source = await this.resolveEntry(input.user, input.directory, input.fileName);
        await this.checkRemovable(source);
        const dest = await this.resolveEntry(input.user, input.directory, input.newName);
        if(!await pathExists(source)){
            throw new Err(404, undefined, "File not found");
        }

        if(await pathExists(dest) && !await this.isSameEntry(source, dest)){
            throw new Err(409, undefined, `${input.newName} already exists`);
        }

        await fsRename(source, dest);
        await input.report?.({ message: `${input.user.username} renamed file: ${input.fileName} to ${input.newName}`, ntype: "important" });
    }

    // On Windows "photo.jpg" and "Photo.jpg" are the same file, so changing only the case is not a clash
    private isSameEntry = async (first: string, second: string): Promise<boolean> =>{
        if(first.toLowerCase() !== second.toLowerCase()){
            return false;
        }
        const [a, b] = await Promise.all([lstat(first, { bigint: true }), lstat(second, { bigint: true })]);
        return a.ino === b.ino && a.dev === b.dev;
    }

    createDir = async(user: User, directory: string, name: string) =>{
        checkName(name);
        this.checkHidden(user, name);
        const parent = await this.directory(user, directory);
        this.checkWritable(parent);

        const dest = join(parent, name);
        if(await pathExists(dest)){
            throw new Err(409, undefined, `folder ${name} already exists`);
        }
        return await mkdir(dest);
    }

    delete = async (input: { user: User, path: string, fileName: string, onProcess?: (event: DeletePregressEvent) => void, report?: Report }) =>{
        const path = await this.resolveEntry(input.user, input.path, input.fileName);
        await this.checkRemovable(path);
        if(!await pathExists(path)){
            throw new Err(404, undefined, "File not found");
        }

        await deleteFile(path, input.onProcess);
        await input.report?.({ message: `${input.user.username} deleted file: ${input.fileName}`, ntype: "important" });
    }

    static Libraries = [  "Desktop", "Documents", "Downloads", "Music", "Pictures", "Videos"]
}

export default FilesRepository;
