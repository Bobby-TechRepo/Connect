import type { AccessLevel, ChangePasswordForm, EditUserFailed, Role, Session, ThemePreference, UserConfig } from "../common";
import type { User, CreateUserData, SignUpData } from "../common";
import { DBManager } from "../config";
import { Err } from "../utils/error";
import { Dual, isPassowrdValid } from "../utils/util";

// session valid for 5 days
export const SESSION_DAYS = 5;

const passwordTooShort = "password should be at least 6 characters";

// checked when there is no account to compare with, so that the answer takes as long as for a real one
const unusedHash = Bun.password.hash(crypto.randomUUID());

interface UserCreateError{
    email?: string
    username?: string
    password?: string
}

class UserRepository{
    database = DBManager.instance();

    private createSession = async(user: User, sessionID?: string ): Promise<Session> =>{
        if(!sessionID){
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + SESSION_DAYS);
            
            const session = await this.database.session.create({ data: { userId: user.id, expiresAt } });
            sessionID = session.id;
        }
        
        const config = await this.database.userConfig.upsert({ 
            where: { userId: user.id },
            update: { },
            create: { userId: user.id }
        });

        return { id: sessionID, 
            user,
            config: { ...config, theme: config.theme as ThemePreference } };
    }

    private findUserById = async(id: string): Promise<User> =>{
        const user =  await this.database.user.findUnique({ where: { id } });
        if (user) {
            return { ...user, role: user.role as Role, accessLevel: user.accessLevel as AccessLevel }
        } else {
            throw new Error(`User with id ${id} not found`);
        }
    }

    admin = async(): Promise<User> =>{
        const config = await this.database.siteConfig.findFirst({ include: { admin: true } });
        const init = config?.admin;
        if(init){
            return { ...init, role: "admin", accessLevel: "read-write" };
        }
        throw Error("unable to go get admin details");
    } 
    
    get = async(sessionID: string): Promise<Session> => {
        const session = await this.database.session.findUnique({ where: { id: sessionID } });
        if(!session){
            throw new Error("Invalid session");
        }

        // check if session is expired and delete it
        if(session.expiresAt < new Date()){
            await this.database.session.delete({ where: { id: sessionID } });
            throw new Error("Session expired");
        }

        const id = session.userId;
        const user =  await this.findUserById(id);
        if(!user.initialized){
            throw new Error("Account has no password yet");
        }

        return this.createSession(user, sessionID);
    }

    login = async (email: string, password: string): Promise<Session | undefined> => {
        const credentials = await this.database.credentials.findUnique({ where: { email }, include: { user: true } });

        const matches = await Bun.password.verify(password, credentials?.password ?? await unusedHash);
        if(!credentials || !matches || !credentials.user.initialized){
            return undefined;
        }

        const user = credentials.user;
        return await this.createSession({ ...user, role: user.role as Role, accessLevel: user.accessLevel as AccessLevel });
    }

    create = async (input: CreateUserData): Promise<Dual<User, UserCreateError>> =>{
        const emailResults = await this.database.user.findMany({ where: { email: input.email } });
        const usernameResults = await this.database.user.findMany({ where: { username: input.username } });
        if(emailResults.length > 0 || usernameResults.length > 0){
            return Dual.second({
                email: emailResults.length > 0 ? `Email: ${input.email} already exists` : undefined,
                username: usernameResults.length > 0 ? `Username: ${input.username} already exists` : undefined
            });
        }

        const user =  await this.database.user.create({ data: {
            email: input.email, username: input.username, role: input.role, accessLevel: input.accessLevel
        } });
        if(user){
            return Dual.first({ ...user, role: user.role as Role, accessLevel: user.accessLevel as AccessLevel });
        }
        throw Error(`User creation fialed. user with email: ${input.email} already exists`);
    }

    register = async (input: { email: string, username: string, password: string }): Promise<Dual<Session, UserCreateError>> =>{
        if(!isPassowrdValid(input.password)){
            return Dual.second({ password: passwordTooShort });
        }

        const emailResults = await this.database.user.findMany({ where: { email: input.email } });
        const usernameResults = await this.database.user.findMany({ where: { username: input.username } });
        if(emailResults.length > 0 || usernameResults.length > 0){
            return Dual.second({
                email: emailResults.length > 0 ? `Email: ${input.email} already exists` : undefined,
                username: usernameResults.length > 0 ? `Username: ${input.username} already exists` : undefined
            });
        }
        const user =  await this.database.user.create({ data: {
            email: input.email, username: input.username, initialized: true
        } });
        if(user){
            const credentials = await this.database.credentials.create({ data: { id: user.id, email: input.email, password: await Bun.password.hash(input.password) } });
            if (credentials) {
                return Dual.first(await this.createSession({ ...user, role: user.role as Role, accessLevel: user.accessLevel as AccessLevel }));
            }else{
                await this.database.user.delete({ where: { id: user.id } });
            }
        }
        throw Error(`User registration fialed. user with email: ${input.email} already exists`);
    }

    update = async (input: { id: string, email?: string, username?: string, accessLevel?: AccessLevel, role?: Role }): Promise<Dual<User, EditUserFailed>> =>{
        if(input.accessLevel === "read-write" && input.role === "guest"){
            return Dual.second({ 
                message: "Invalid user update request",
                error: { accessLevel: "Access level for guest must be Read-Only" }
            });  
        }

        if(input.email){
            await this.database.credentials.update({ 
                where: { id: input.id },
                data: { email: input.email }
            });
        }
        
        const user = await this.database.user.update({
            where: {id: input.id},
            data: {...input}
        });

        return Dual.first({ ...user, role: user.role as Role, accessLevel: user.accessLevel as AccessLevel });
    }

    updateConfig = async (input: { id: string} & Partial<UserConfig>): Promise<UserConfig> =>{
        const config = await this.database.userConfig.update({
            where: { id: input.id },
            data: { ...input }
        });
        return { ...config, theme: config.theme as ThemePreference || "light" };
    }

    delete = async (id: string): Promise<User> =>{
        const init = await this.database.user.delete({ where: { id } });
        if(!init){
            throw new Error("User not found");
        }
        return { ...init, role: init.role as Role, accessLevel: init.accessLevel as AccessLevel };
    }

    deleteSesssion = async (sessionID: string): Promise<boolean> =>{
        const session = await this.database.session.deleteMany({ where: { id: sessionID } });
        return session.count > 0;
    }

    // Also ends the user's other sessions, so that a stolen one stops working
    changePassword = async (input: { id: string, sessionID: string, newPassword: string, oldPassword: string }): Promise<Dual<User, { error: Partial<ChangePasswordForm> }>> =>{
        if(!isPassowrdValid(input.newPassword)){
            return Dual.second({ error: { newPassword: passwordTooShort } });
        }

        const credentials = await this.database.credentials.findUnique({ where: { id: input.id } });
        if(!credentials || !await Bun.password.verify(input.oldPassword, credentials.password)){
            return Dual.second({ error: { oldPassword: "Incorrect password, check and try again" } });
        }

        const init = await this.database.credentials.update({ 
            where: { id: input.id }, data: { password: await Bun.password.hash(input.newPassword) }, include: { user: true }
        });
        await this.database.session.deleteMany({ where: { userId: input.id, NOT: { id: input.sessionID } } });

        return Dual.first({ ...init.user, role: init.user.role as Role, accessLevel: init.user.accessLevel as AccessLevel });
    }

    needsPassword = async (id: string): Promise<boolean> => !(await this.findUserById(id)).initialized;

    // Sets the first password of an account created by the admin, then signs its owner in
    createPassword = async (input: { id: string, password: string }): Promise<Session> =>{
        if(!isPassowrdValid(input.password)){
            throw new Err(400, undefined, passwordTooShort);
        }

        const user = await this.database.user.findUnique({ where: { id: input.id } });
        if(!user || user.initialized){
            throw new Err(400, undefined, "this invite link is no longer valid");
        }

        const password = await Bun.password.hash(input.password);
        await this.database.$transaction([
            this.database.credentials.create({ data: { id: user.id, password, email: user.email } }),
            this.database.user.update({ where: { id: user.id }, data: { initialized: true } }),
            this.database.session.deleteMany({ where: { userId: user.id } })
        ]);

        return await this.createSession({ ...user, initialized: true, role: user.role as Role, accessLevel: user.accessLevel as AccessLevel });
    }

    users = async (): Promise<User[]> =>{
        const users =  await this.database.user.findMany({ where: { NOT: [ { role: "admin" } ] } });
        if (users) {
            return users.map(user => ({ ...user, role: user.role as Role, accessLevel: user.accessLevel as AccessLevel }));
        } else {
            throw new Error(`error fetching users`);
        }
    }
}

export default UserRepository;