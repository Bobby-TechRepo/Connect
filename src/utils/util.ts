import type { Drive, DriveType, Role, SignUpData, SiteConfig, User} from "../common";
import { Err } from "./error";

export const admin_email = "admin@connect.com";
export const admin_username = "admin";

export class Dual<T,S>{
    private readonly __first?: T;
    get first(){ return this.__first!; }

    private readonly __second?: S;
    get second(){ return this.__second!; }

    private constructor(first?: T, second?: S){
        this.__first = first;
        this.__second = second;
    }

    get isFirst(){ return  this.__first !== undefined; }

    static first = <T, S>(value: T): Dual<T, S> => new Dual<T, S>(value, undefined);
    static second = <T, S>(value: S): Dual<T, S> => new Dual<T, S>(undefined, value);
}

export class Trial<R, S, T>{
    private readonly __first?: R;
    get first(){ return this.__first!; }

    private readonly __second?: S;
    get second(){ return this.__second!; }

    private readonly __third?: T;
    get third(){ return this.__third!; }

    private constructor(first?: R, second?: S, third?: T){
        this.__first = first;
        this.__second = second;
        this.__third = third;
    }

    get isFirst(){ return  this.__first !== undefined; }
    get isSecond(){ return this.__second !== undefined; }
    get isThird(){ return this.__third !== undefined; }

    static first = <R, S, T>(value: R): Trial<R, S, T> => new Trial<R, S, T>(value, undefined, undefined);
    static second = <R, S, T>(value: S): Trial<R, S, T> => new Trial<R, S, T>(undefined, value, undefined);
    static third = <R, S, T>(value: T): Trial<R, S, T> => new Trial<R, S, T>(undefined, undefined, value);
}

export const isVideoOrAudio = (fileName: string): boolean => {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? "unknown";
    return ["mp4", "mkv", "avi", "mp3", "wav"].includes(ext);
}

export const isAudio = (fileName: string): boolean => {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? "unknown";
    return ["mp3", "wav"].includes(ext);
}

export const isVideo = (fileName: string): boolean => {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? "unknown";
    return ["mp4", "mkv", "avi"].includes(ext);
}

export const isImage = (fileName: string): boolean => {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? "unknown";
    return ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"].includes(ext);
}

// funtion to convert bytes to human-readable format
export const formatBytes = (bytes: number, decimals = 1) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export const htmlBuilder = (config: { title: string, jsFile: string, cssFiles?: string[]}): string => {
    return `<!DOCTYPE html>
        <html lang="en">
            <head>
                <title>${config.title}</title>
                <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
                <link rel="icon" href="/favicon.ico" />
                ${config.cssFiles?.map(css => `<link rel="stylesheet" href="/assets/css/${css}" />`).join('') ?? ''}
            </head>
            <body>
                <div id="root"></div>
                <script src="/assets/js/${config.jsFile}"></script>
            </body>
        </html>`;
}

export const formatAccessLevel = (user?: User) =>{
    if(user?.accessLevel === "read-write"){
        return "View and edit";
    }
    return "View only";
}

const roleNames: Record<Role, string> = { admin: "Administrator", user: "User", guest: "Guest" };

const driveTypeNames: Record<DriveType, string> = { local: "Local disk", removable: "Removable drive", network: "Network drive", disc: "Disc" };

export const formatDriveType = (type: DriveType) => driveTypeNames[type];

export const formatDrive = (drive: Drive) => `${drive.label || formatDriveType(drive.type)} (${drive.letter})`;

// The drive at the start of a path such as "/D:/Photos", if there is one
export const driveOf = (path?: string) => /^\/([A-Z]:)(?=\/|$)/.exec(path ?? "")?.[1];

// The home folder or a whole drive, which can't be deleted
export const isRootPath = (path?: string) => path === "/" || (driveOf(path) !== undefined && path!.lastIndexOf("/") === 0);

export const formatRole = (role?: Role) => role ? roleNames[role] : "";

export interface RequestSuccess{ status: number, data: any }
export interface RequestFailed{ status: number, error: any }

export const request = <T>(data: { url:string, input?: T, method?: string }) =>{
    return new Promise<Dual<RequestSuccess, RequestFailed>>((reslove, reject) =>{
        const request = new Request(data.url, {
            method: data.method || "GET",
            headers: { 'Content-type': 'application/json'},
            body: JSON.stringify(data.input)
        });

        fetch(request).then(async (response)=>{
            if (response.ok) {
                reslove(Dual.first({ status: response.status, data: await response.json() }));
            }else{
                reslove(Dual.second({ status: response.status, error: await response.json() }));
            }
        }).catch((error)=> reject(error));
    });
}

export const isUsernameValid = (username: string) => username.trim().length > 3;
export const isEmailValid = (email: string) => /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email);
export const isPassowrdValid = (password: string) => password.length >= 6;

export const isFormValid = (data: Partial<SignUpData> & { confirmPassword?: string }, includePassword: boolean = true) =>{
    const errors: Partial<SignUpData> & { confirmPassword?: string } = {};

    if(!data.username || !isUsernameValid(data.username)){
        errors.username = "Use at least 4 characters.";
    }

    if(!data.email || !isEmailValid(data.email)){
        errors.email = "Enter a valid email address.";
    }

    if(includePassword){
        if(!data.password || !isPassowrdValid(data.password)){
            errors.password = "Use at least 6 characters.";
        }
        if(data.password !== data.confirmPassword){
            errors.confirmPassword = "The passwords don't match.";
        }
    }
    return errors;
}

// Takes the path of a request, without the route it was sent to, back to the file path it stands for
export const decodePath = (path: string, route: string): string =>{
    try{
        return decodeURIComponent(path.slice(route.length));
    }catch{
        throw new Err(400, undefined, "invalid path");
    }
}

// The admin keeps access during maintenance, to be able to turn it off again
export const isUnderMaintenance = (user: User, config?: SiteConfig) => Boolean(config?.maintenanceMode) && user.role !== "admin";

// Encodes each name in a path so that characters such as "#" and "%" survive in a URL
export const encodePath = (path: string) => path.replaceAll("\\", "/").split("/").map(encodeURIComponent).join("/");

export const fileName = (path: string) => path.split( path.includes("\\") ? "\\" : "/").pop()!;