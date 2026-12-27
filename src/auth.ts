import jwt from "@elysiajs/jwt";
import Elysia, { t } from "elysia";
import type { Session } from "./common";
import UserRepository, { SESSION_DAYS } from "./repositories/user_repository";
import ConfigRepository from "./repositories/config_repository";
import { signingSecret } from "./utils/secret";
import { LoginLimiter } from "./utils/login-limiter";
import { toFailure } from "./utils/error";

export const authPlugin = new Elysia()
    .use(jwt({ name: 'jwt', secret: signingSecret }))
    // a separate secret, so that an invite can never be used as a session or the other way round
    .use(jwt({ name: 'inviteJwt', secret: `${signingSecret}:invite`, exp: '3d' }))
    .decorate({ "userRepository": new UserRepository() }).derive({ as: "global" }, async ({ jwt, userRepository, cookie: { auth } })=>{
    let session: Session | undefined = undefined;

    try {
        const payload: any = auth?.value && await jwt.verify(auth.value);
        if (payload){
            try {
                const sessionID = payload.sessionID;
                session = await userRepository.get(sessionID);
                //console.log("auth cookie found, user:", user);
            } catch (error) {
                console.error("Error fetching user details:", error);
            }
        }
    } catch (error) {
        console.log(error);
    }
    return { session };
});

export const sitePlugin = new Elysia().decorate("configRepository", new ConfigRepository()).derive({ as: "global" }, async ({ configRepository }) => {
    let config;
    try {
        config = await configRepository.get();
    } catch (error) {
        console.error("Error fetching site configuration:", error);
    }
    return { config };
});

const isSecure = process.env.COOKIE_SECURE === "true" || Boolean(process.env.TLS_CERT && process.env.TLS_KEY);
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: isSecure, path: "/" } as const;
const sessionCookie = (value: string) => ({ ...cookieOptions, value, maxAge: SESSION_DAYS * 86400 });

const LOGIN_WINDOW = 15 * 60 * 1000;
const accountLimiter = new LoginLimiter(5, LOGIN_WINDOW); // per account and address
const addressLimiter = new LoginLimiter(30, LOGIN_WINDOW); // per address, for guesses spread over many accounts

const auth = new Elysia({ prefix: "/auth"}).use(authPlugin);

auth.post('/login', async ({ jwt, userRepository, status, request, server, body: { email, password }, cookie: { auth } }) => {
    const address = server?.requestIP(request)?.address ?? "unknown";
    const account = `${address} ${email.toLowerCase()}`;
    if(!addressLimiter.tryAttempt(address) || !accountLimiter.tryAttempt(account)){
        return status(429, { message: "Too many login attempts, please try again in 15 minutes" });
    }

    try {
        const session = await userRepository.login(email, password ?? "");
        if(!session){
            return status(401, { message: "Invalid email or password", error: {} });
        }
        accountLimiter.clear(account);
        addressLimiter.forgive(address);

        auth?.set(sessionCookie(await jwt.sign({ sessionID: session.id })));
        return status(200, { message: "Login successful", user: session.user, config: session.config });
    } catch (error) {
        console.error("Login error:", error);
        return status(503, { message: "Login failed, please try again" });
    }
}, { body: t.Object({ email: t.String(), password: t.Optional(t.String()) }) });

auth.get('/logout', async ({ cookie: { auth }, status, session, userRepository }) => {
    if(session){
        await userRepository.deleteSesssion(session.id).then(() =>{
            console.log(`Logging out user: ${session?.user.username}`);

            auth?.set({ ...cookieOptions, value: '', maxAge: 0 });
        });
    }
    return status(200, { message: "Logout successful" });
});

auth.post('/invite', async ({ jwt, inviteJwt, userRepository, status, body: { token, password }, cookie: { auth } }) => {
    try {
        const invite = await inviteJwt.verify(token);
        if(!invite || typeof invite.userID !== "string"){
            return status(400, { message: "this invite link is no longer valid" });
        }

        const session = await userRepository.createPassword({ id: invite.userID, password });
        auth?.set(sessionCookie(await jwt.sign({ sessionID: session.id })));

        return status(201, { message: "Account is ready", user: session.user, config: session.config });
    } catch (error) {
        const { message, code } = toFailure(error);
        return status(code, { message });
    }
}, { body: t.Object({ token: t.String(), password: t.String() }) });

auth.use(sitePlugin).post('/register', async ({ userRepository, config, jwt, cookie: { auth }, status, body: { email, username, password } }) => {
    if(config?.allowGuestSignup){
        try {
            const result = await userRepository.register({ email, username, password });
            if(result.isFirst){
                const session = result.first;
                auth?.set(sessionCookie(await jwt.sign({ sessionID: session.id })));

                return status(201, { message: "Registration successful", user: session.user, config: session.config });
            }else{
                const error = result.second;

                return status(401, { message: "form validation failed", error });
            }
        } catch (error) {
            console.error("Registration error:", error);
            return status(400, { message: "User registration failed" });
        }
    }else{
        return status(403, { message: "Guest user registration is disabled" });
    }
}, { body: t.Object({ email: t.String(), username: t.String(), password: t.String() }) });

export default auth;