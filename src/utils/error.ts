// An error whose message is safe to show to the user, with the HTTP status to answer with.
export class Err extends Error{
    code : number;
    error: any; 

    constructor(code : number, error: any, message: string){
        super(message);

        this.code = code;
        this.error = error;

        Object.setPrototypeOf(this, new.target.prototype);
    }
}

// Refusals by the computer itself, which are common outside of the home folder
const systemFailures: Record<string, { message: string, code: number }> = {
    EPERM: { message: "this computer doesn't allow access to this file or folder", code: 403 },
    EACCES: { message: "this computer doesn't allow access to this file or folder", code: 403 },
    EBUSY: { message: "this file or folder is in use by another program", code: 409 },
    EROFS: { message: "this drive can't be written to", code: 403 },
    ENOSPC: { message: "there isn't enough free space on the drive", code: 507 }
};

export const toFailure = (error: unknown): { message: string, code: number } =>{
    if(error instanceof Err){
        return { message: error.message, code: error.code };
    }
    console.error(error);

    const known = systemFailures[(error as { code?: string } | undefined)?.code ?? ""];
    if(known){
        return known;
    }
    return { message: "server error", code: 503 };
}
