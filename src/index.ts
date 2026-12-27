import { isPackaged } from "./utils/app";
import { Elysia, status, t } from "elysia";
import { staticPlugin } from "@elysiajs/static";
import api from "./api";
import { decodePath, htmlBuilder, isUnderMaintenance, isVideoOrAudio } from "./utils/util";
import { toFailure } from "./utils/error";
import { drivesFor, listDrives } from "./utils/drives";
import { seed } from "./config";
import auth, { sitePlugin } from "./auth";


const app = new Elysia().use(auth).use(api);
app.use(staticPlugin({ assets: "public", prefix: "/assets" }));

const contentType = (name: string): string =>{
    const ext = name.split('.').pop()?.toLowerCase() ?? "unknown";

    if(["mp4", "mkv", "avi"].includes(ext)) {
        return 'video/mp4';
    }else if (["mp3", "wav"].includes(ext)) {
        return 'audio/mpeg';
    }else if (["pdf", "docx", "xlsx"].includes(ext)) {
        return 'application/pdf';
    }else if (ext === 'txt') {
        return 'text/plain';
    }else if (["zip", "rar", "gz"].includes(ext)) {
        return 'application/zip';
    }else if (["jpg", "png", "gif", "webp"].includes(ext)) {
        return `image/${ext}`;
    }
    return 'application/octet-stream';
}

const fileHeaders = (type: string, disposition: "inline" | "attachment", name: string) => ({
    'Content-Type': type,
    'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(name)}`,
    'Accept-Ranges': 'bytes'
});

app.use(sitePlugin).get('/files/*',  async ({ session, repository, path, config, status }) => {
    if(!session){
        return status(401, { message: 'Unauthorized access' });
    }
    if(isUnderMaintenance(session.user, config)){
        return status(503, { message: config?.maintenanceMessage });
    }

    try{
        const { file, name } = await repository.open(session.user, decodePath(path, "/files"));
        if(session.user.role === "guest" && config?.allowGuestDownload !== true && !isVideoOrAudio(name)){
            return new Response('you are not allowed to preview files', { status: 403 });
        }
        return new Response(file, { headers: fileHeaders(contentType(name), "inline", name) });
    }catch(error){
        const { message, code } = toFailure(error);
        return status(code, { message });
    }
});

app.use(sitePlugin).get('/download/*',  async ({ session, config, repository, path, status }) => {
    if(!session || (session.user.role === "guest" && config?.allowGuestDownload !== true)){
        return status(401, { message: 'Unauthorized access' });
    }
    if(isUnderMaintenance(session.user, config)){
        return status(503, { message: config?.maintenanceMessage });
    }

    try{
        const { file, name } = await repository.open(session.user, decodePath(path, "/download"));

        return new Response(file, { headers: fileHeaders('application/octet-stream', "attachment", name) });
    }catch(error){
        const { message, code } = toFailure(error);
        return status(code, { message });
    }
});

const pageHeaders: HeadersInit = {
    'Content-Type': 'text/html',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache'
};

app.use(sitePlugin).get("/*", async ({ session, config, query }) => {
    // an invite link always opens the sign-in page, even when someone else is signed in on this browser
    let html = (session && !query.invite) ?
        htmlBuilder({ title: `${config?.siteName} | Files`, jsFile: "index.js", cssFiles: ["app.css", "streaming.css", "account.css"] }) :
        htmlBuilder({ title: `${config?.siteName} | Sign in`, jsFile: "signin.js", cssFiles: ["app.css", "login.css"]});

    return new Response(html, { headers: pageHeaders });
});

app.get('/favicon.ico', async ({ status }) => {
    const filePath = `./public/favicon.ico`;

    try {
        const file = Bun.file(filePath)
        if (await file.exists()) {
            return new Response(file)
        }
        return status(404, { message: 'Not found' });
    } catch (error) {
        return status(400, { message: 'Bad request' });
    }
});

app.use(sitePlugin).get("/config", async({ config, status }) =>{
    if(config){
        return status(200, config);
    }else{
        return status(503, { message: "Configuration not found" });
    }
}).patch("/config", async ({ status, body, config, session,configRepository  })=>{
    if(session?.user.role === "admin"){
        try{
            const result = await configRepository.update(config?.id!, body);
            return status(200, result);
        }catch(error){
            console.error("updating site config exception: ", error);
            return status(503, { message: "internal server error" });
        }
    }
    return status(401, { message: "only admins is allowed to update site settings" });
}, { body: t.Object({ maintenanceMode: t.Optional(t.Boolean()), allowGuestSignup: t.Optional(t.Boolean()), allowGuestDownload: t.Optional(t.Boolean()) }) });

app.use(sitePlugin).get("/drives", async ({ session, config, status }) =>{
    if(!session){
        return status(401, { message: 'Unauthorized access' });
    }
    if(isUnderMaintenance(session.user, config)){
        return status(503, { message: config?.maintenanceMessage });
    }
    try{
        return status(200, drivesFor(session.user.role, await listDrives()));
    }catch(error){
        console.error("reading drives exception: ", error);
        return status(503, { message: "the drives can't be read" });
    }
});

seed().then(()=>{
    const { TLS_CERT, TLS_KEY } = process.env;
    const tls = TLS_CERT && TLS_KEY ? { cert: Bun.file(TLS_CERT), key: Bun.file(TLS_KEY) } : undefined;

    app.listen({ port: Number(process.env.PORT) || 3000, tls }, (details)=>{
        console.log(details);
        console.log(`🦊 Elysia is running at ${details?.hostname}:${details?.port}`);
    });
}).catch((error)=>{
    if(isPackaged){
        console.error(`Connect couldn't start: ${error?.message ?? error}`);
        // Started with a double click, the window would close before the message can be read
        if(process.stdin.isTTY){
            prompt("Press Enter to close");
        }
    }else{
        console.error("seeding error: ", error);
    }
    process.exit(1);
});