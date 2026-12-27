import Elysia, { status, t } from "elysia";
import { authPlugin, sitePlugin } from "./auth";
import FilesRepository from "./repositories/files_repository";
import type {CopyProgressEvent, DeletePregressEvent} from "./utils/file-handle_bridge.ts";
import type {FileReport, Session, ThemePreference, User} from "./common.ts";
import type UserRepository from "./repositories/user_repository.ts";
import type ConfigRepository from "./repositories/config_repository.ts";
import { decodePath, fileName, isUnderMaintenance } from "./utils/util.ts";
import { Err, toFailure } from "./utils/error.ts";
import { NotificationsRepository } from "./repositories/notification_repository.ts";
import type { ElysiaWS } from "elysia/dist/ws/index";

const api = new Elysia({ prefix: "/api" }).decorate("repository", new FilesRepository()).decorate("notRepository", new NotificationsRepository()).use(authPlugin).use(sitePlugin).derive(async ({ userRepository })=>{
    let admin: User = await userRepository.admin();

    return { admin };
}).state<"adminWS", ElysiaWS|undefined>("adminWS", undefined).derive(({ store }) => ({
        setAdminWS(adminWS: ElysiaWS) {
            store.adminWS = adminWS;
        },
        removeAdminWS(){
            store.adminWS = undefined;
        },
        adminConnected: () => store.adminWS !== undefined
})).derive(({ session, admin, store, adminConnected, notRepository }) => ({
        // Tells the admin what another user did. The file operation is already done, so a failure here is only logged.
        notifyAdmin: async (fileReport: FileReport) => {
            if(!session || session.user.id === admin.id){
                return;
            }
            try{
                const notification = await notRepository.add(admin.id, fileReport.message, fileReport.ntype);
                if(adminConnected()){
                    store.adminWS?.send({ operation: "notification", status: 200, notification });
                }
            }catch(error){
                console.error("unable to notify admin:", error);
            }
        }
}));

const canWrite = (user: User) => user.role !== "guest" && user.accessLevel === "read-write";

// A socket stays open for a long time, so the account behind it is loaded again for every message
const currentUser = async ({ session, userRepository, configRepository }: { session?: Session, userRepository: UserRepository, configRepository: ConfigRepository }) =>{
    if(!session){
        return undefined;
    }
    try{
        const { user } = await userRepository.get(session.id);
        return isUnderMaintenance(user, await configRepository.get()) ? undefined : user;
    }catch{
        return undefined;
    }
}

api.onBeforeHandle(async ({ session, config, status }) => {
    if (!session) {
        return status(401, { message: "Unauthorized access" });
    }
    if (isUnderMaintenance(session.user, config)) {
        return status(503, { message: config?.maintenanceMessage });
    }
});

const roleType = t.Union([t.Literal("user"), t.Literal("guest")]);
const accessLevelType = t.Union([t.Literal("read-only"), t.Literal("read-write")]);

api.get("/*", async({ path, repository, status, session }) => {
    try{
        const directory = await repository.get(session!.user, decodePath(path, "/api"));

        return status(200, directory);
    }catch(error){
        const { message, code } = toFailure(error);
        return status(code, { message });
    }
});

api.get("/user", async({ status, session, notRepository }) => {
    try{
        const notifications = await notRepository.all(session?.user.id!);

        return status(200, { ...session, notifications });
    }catch(error){
        return status(503, { message: "internal server error", error });
    }
});

api.get("/users", async({ session, userRepository, status }) => {
    if(session?.user.role === "admin"){
        const users = await userRepository.users();
        
        return status(200, users);
    }else{
        return status(401, { message: "you are not allowed to view users" });
    }
});

api.post("/user", async({ userRepository, inviteJwt, session, body, status })=>{
    if(session?.user.role === "admin"){
        try{
            if(body.role === "guest" && body.accessLevel === "read-write"){
                return status(400, { message: "Access level for guest must be Read-Only" });
            }

            const result = await userRepository.create(body);

            if(result.isFirst){
                const user = result.first;
                return status(201, { user, invite: await inviteJwt.sign({ userID: user.id }) });
            }else{
                const error = result.second;

                return status(401, { message: "Form validation failed", error });
            }
        }catch(error){
            return status(400, { message: "User resgistration failed", error });
        }
    }
    return status(401, JSON.stringify({ message: "you are not allowed to create user" }));
}, { body: t.Object({ email: t.String(), username: t.String(), accessLevel: accessLevelType, role: roleType }) });

// Creates a new invite link for an account whose owner hasn't set a password yet
api.post("/user/invite", async({ userRepository, inviteJwt, session, body, status })=>{
    if(session?.user.role !== "admin"){
        return status(401, { message: "you are not allowed to invite users" });
    }

    try{
        if(!await userRepository.needsPassword(body.id)){
            return status(400, { message: "this account already has a password" });
        }
        return status(200, { invite: await inviteJwt.sign({ userID: body.id }) });
    }catch(error){
        console.error(error);
        return status(404, { message: "user not found" });
    }
}, { body: t.Object({ id: t.String() }) });

api.delete("/user", async({ session, body, userRepository, status })=>{
    if(session?.user.role === "admin"){
        try{
            const user = await userRepository.delete(body.id);

            return status(200, user);
        }catch(error){
            return status(400, { message: "user deletion failed", error });
        }
    }
    return status(401, { message: "you are not allowed to delete user" });
}, { body: t.Object({ id: t.String() }) });

api.patch("/user", async({ userRepository, body, session, status })=>{
    try{
        const result = await userRepository.update({ id: session!.user.id, email: body.email, username: body.username });

        return result.isFirst ? status(200, result.first) : status(400, result.second);
    }catch(error){
        return status(503, { message: "user update failed", error });
    }
}, { body: t.Object({ email: t.Optional(t.String()), username: t.Optional(t.String()) }) });

api.patch("/user/access", async({ session, userRepository, body, status })=>{
    if(session?.user.role === "admin"){
        try{
            const result = await userRepository.update({ ...body, 
                role: body.role ?? "guest", 
                accessLevel: body.accessLevel ?? "read-only" });

            if(result.isFirst){
                return status(200, result.first);
            }
            return status(400, result.second);
        }catch(error){
            return status(503, { message: "user update failed", error });
        }
    }else{
        return status(401, { message: "you are not allowed to update user" });
    }
}, { body: t.Object({ id: t.String(), accessLevel: t.Optional(accessLevelType), role: t.Optional(roleType) }) });

api.patch("/user/password", async({userRepository, body, status, session})=>{
    try{
        const result = await userRepository.changePassword({ ...body, id: session!.user.id, sessionID: session!.id });
        if(result.isFirst){
            return status(200, result.first);
        }
        return status(400, result.second);
    }catch(error){
        return status(503, { message: "user update failed", error });
    }
}, { body: t.Object({ oldPassword:t.String(), newPassword: t.String() }) });

api.patch("/user/theme", async({ userRepository, session, body, status })=>{
    try{
        const config = await userRepository.updateConfig({ id: session!.config.id, theme: body.theme as ThemePreference || "light" });
        return status(200, config);
    }catch(error){
        return status(503, JSON.stringify({ message: "user config update failed", error }));
    }
}, { body: t.Object({ theme: t.String() }) });

api.patch("/user/config", async({ userRepository, session, body, status })=>{
    try{
        const config = await userRepository.updateConfig({ id: session!.config.id, ...body });
        return status(200, config);
    }catch(error){
        return status(503, JSON.stringify({ message: "user config update failed", error }));
    }
}, { body: t.Object({ imagePreview: t.Optional(t.Boolean()), notifications: t.Optional(t.Boolean()) }) });

api.delete("/", async({ session, body, repository, notifyAdmin, status  }) => {
    if(!canWrite(session!.user)) {
        return status( 403, { message: "you are not allowed to delete files" });
    }

    const file = body.file;
    const directory = body.directory;

    const { message, code } = await repository.delete({ user: session?.user!, fileName: file, path: directory, report: notifyAdmin }).then(()=>{
        return {  message: `${file} deletion was successful`, code: 200 };
    }).catch(toFailure); 

    return status(code, {message});
}, { body: t.Object({ file: t.String(), directory: t.String() }) });

api.post("/", async({ session, body, repository, status }) => {
    if(!canWrite(session!.user)) {
        return status(403, { message: "you are not allowed to create files" });
    }

    const name = body.name;
    const directory = body.directory;

    const { message, code } = await repository.createDir(session!.user, directory, name).then(()=>{
        return {  message: `file:${name} creation in ${directory} was successful`, code: 200 };
    }).catch(toFailure); 

    return status(code, {message});
}, { body: t.Object({ name: t.String(), directory: t.String() }) });

api.patch("/move", async({ session, body, repository, notifyAdmin, status, request, server })=>{
    if(!canWrite(session!.user)) {
        return status(403, { message: "you are not allowed to move files" });
    }

    // to another drive the files have to be copied, which can take longer than a request normally may
    server?.timeout(request, 0);

    const { message, code } = await repository.move({ user: session?.user!, filePath: body.filePath, dest: body.dest, report: notifyAdmin }).then(()=>{
        return {  message: `${body.filePath.split("/").pop()} was moved to ${body.dest} successfully`, code: 200 };
    }).catch(toFailure); 

    return status(code, {message});
},{ body: t.Object({ filePath: t.String(), dest: t.String() }) });

api.patch("/copy", async({ session, status, body, repository, notifyAdmin })=>{
    if(!canWrite(session!.user)) {
        return status(403, { message: "you are not allowed to copy files" });
    }

    const { message, code } = await repository.copy({ user: session?.user!, filePath: body.filePath, dest: body.dest, report: notifyAdmin }).then(()=>{
        return {  message: `${body.filePath.split("/").pop()} was copied to ${body.dest} successfully`, code: 200 };
    }).catch(toFailure); 

    return status(code, {message});
}, { body: t.Object({ filePath: t.String(), dest: t.String() }) });

api.patch("/rename", async({ session, body, status, repository, notifyAdmin })=>{
    if(!canWrite(session!.user)) {
        return status(403, { message: "you are not allowed to rename files" });
    }

    const { message, code } = await repository.rename({ user: session?.user!, directory: body.directory,  fileName: body.fileName, newName: body.newName, report: notifyAdmin }).then(()=>{
        return {  message: `${body.fileName} was renamed to ${body.newName} successfully`, code: 200 };
    }).catch(toFailure); 

    return status(code, {message});
}, { body: t.Object({ directory: t.String(), fileName: t.String(), newName: t.String() }) });

api.post('/upload', async ({ request, repository, session, notifyAdmin, status }) => {
    if(!canWrite(session!.user)) {
        return status(403, { message: "you are not allowed to upload files" });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | undefined;
    const dest = formData.get("dest")?.toString();

    if (!file) {
        return status(400, { message: "no file was attached" });
    }

    if(!dest){
        return status(400, { message: "no destination was specified" });
    }else{
        console.log(`saving file: ${file.name} to path: ${dest}`);
    }

    try{
        await repository.save({ user: session!.user, path: dest, file, report: notifyAdmin });

        return status(201, { message: 'File uploaded successfully', dest, filename: file.name, size: file.size });
    }catch(error){
        const { message, code } = toFailure(error);
        return status(code, { message });
    }
});

api.get("/notification/:id?", async ({ session, params, notRepository })=>{
    try{
        if(params.id){
            const init = await notRepository.get(session?.user.id!, params.id);
            if(init.first){
                return status(200, init.first);
            }
            
             return status(init.second.status, { message: init.second.message });
        }

        const init = await notRepository.all(session?.user.id!); 
        return status(200, init);
    }catch(error){
        console.error(error);
        return status(500, { message: "internal server error" });
    }
});

api.delete("/notification/:id?", async ({ body, params, session, notRepository })=>{
    if(body.id || params.id){
        const id = body.id ?? params.id;
        try{
            const init = await notRepository.delete(session?.user.id!, id!);
            if(init.isFirst){
                return status(200, init.first);
            }

            return status(init.second.status, { message: init.second.message });
        }catch(error){
            console.error(error);
            return status(500, { message: "internal server error" });
        }
    }
    return status(400, { message: "invalid server request" });
}, { body: t.Object({ id: t.Optional(t.String()) }) });

api.patch("/notification/:id?", async ({ body, params, session, notRepository })=>{
    if(body.id || params.id){
        const id = body.id ?? params.id;
        try{
            const init = await notRepository.seen(session?.user.id!, id!);
            if(init.isFirst){
                return status(200, init.first);
            }
            return status(init.second.status, { message: init.second.message });
        }catch(error){
            console.error(error);
            return status(500, { message: "internal server error" });
        }
    }
    return status(400, { message: "invalid server request" });
}, { body: t.Object({ id: t.Optional(t.String()) }) });

api.ws("/process", {
    body: t.Object({ operation: t.String(), data: t.Object({
        path: t.Optional(t.String()), file: t.Optional(t.String()),
        filePath: t.Optional(t.String()), destination: t.Optional(t.String())
    }) }),
    open(ws) {
        console.log(`user: ${ws.id} has connected to websocket for processes`);
    },
    close(ws, code, reason) {
        console.log(`user: ${ws.id} has left for processes with code: ${code} and reason: ${reason}`);
    },
    message: async (ws, message) => {
        const { operation, data } = message;

        const user = await currentUser(ws.data);
        if(!user){
            ws.send({ message: "access denied, try signing in", operation, status: 401 });
            ws.close();
            return;
        }

        if(operation !== "copy" && operation !== "delete"){
            return;
        }
        if(!canWrite(user)){
            ws.send({ message: `you are not allowed to ${operation} files`, status: 401, operation });
            return;
        }

        const { repository, notifyAdmin: report } = ws.data;
        try{
            if(operation === "copy"){
                if(data.filePath === undefined || data.destination === undefined){
                    throw new Err(400, undefined, "bad socket message");
                }

                const onProcess = (progress: CopyProgressEvent) => ws.send({ message: "copying", operation, progress, status: 200 });
                await repository.copy({ user, filePath: data.filePath, dest: data.destination, onProcess, report });

                ws.send({ message: `${fileName(data.filePath)} was copied to ${data.destination} successfully`, operation, completed: true, status: 200 });
            }else{
                if(data.path === undefined || data.file === undefined){
                    throw new Err(400, undefined, "bad socket message");
                }

                const onProcess = (progress: DeletePregressEvent) => ws.send({ message: "deleting", operation, progress, status: 200 });
                await repository.delete({ user, path: data.path, fileName: data.file, onProcess, report });

                ws.send({ message: `${data.file} was deleted from ${fileName(data.path)} successfully`, operation, completed: true, status: 200 });
            }
        }catch(error){
            const { message, code } = toFailure(error);
            ws.send({ message, operation, status: code });
        }
    },
});

api.ws("/notifications", {
    body: t.Object({ operation: t.String(), data: t.Object({ id: t.Optional(t.String()), ids: t.Optional(t.ArrayString()) }) }),
    open(ws) {
        console.log(`user: ${ws.id} has connected to websocket for notifications`);
        if(ws.data.session?.user.id === ws.data.admin.id){
            ws.data.setAdminWS(ws);
        }
    },
    close(ws, code, reason) {
        console.log(`user: ${ws.id} has left for notifications with code: ${code} and reason: ${reason}`);
        if(ws.data.session?.user.id === ws.data.admin.id){
            ws.data.removeAdminWS();
        }
    },
    message: async (ws, message) => {
        const user = await currentUser(ws.data);
        if(!user){
            ws.send({ message: "access denied, try signing in", operation: message.operation, status: 401 });
            ws.close();
            return;
        }

        if(message.data.id || message.data.ids){
            const notification_repository = ws.data.notRepository;
            const ids = message.data.id ? [message.data.id] : message.data.ids ?? [];
            try{
                if(message.operation === "seen"){
                    for(let i = 0; i < ids.length; i++){
                        const result = await notification_repository.seen(user.id, ids[i]!);
                        if(result.isFirst){
                            const response = result.first;
                            ws.send({ message: "notification saved as seen", operation: message.operation, notification: response, status: 200});
                        }else{
                            const response = result.second;
                            ws.send({ message: response.message, operation: message.operation, status: response.status});
                            return;
                        }
                    }
                }else if(message.operation === "delete"){
                    for(let i = 0; i < ids.length; i++){
                        const result = await notification_repository.delete(user.id, ids[i]!);
                        if(result.isFirst){
                            const response = result.first;
                            ws.send({ message: "notification has been deleted", operation: message.operation, notification: response, status: 200});
                        }else{
                            const response = result.second;
                            ws.send({ message: response.message, operation: message.operation, status: response.status});
                            return;
                        }
                    }
                }
            }catch(error){
                console.error(error);
                ws.send({ message: "server error", error, operation: message.operation, status: 503 });
            }
        }else{
            ws.send({ message: "bad socket message", operation: message.operation, status: 400 });
        }
    },
});

export default  api;