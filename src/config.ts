import { PrismaClient } from "./generated/prisma/client";
import { open } from "ffi-rs";
import { isPackaged, libraryPath, migrationsPath } from "./utils/app";
import { applyMigrations } from "./utils/migrations";
import { admin_email, admin_username } from "./utils/util";

const connect = (): PrismaClient => {
    const client = new PrismaClient({ log: [{ level: 'query', emit: 'event' }], });
    client.$connect().catch((error)=>{
        if(error){
            console.error("Error connecting to database", error);
        }
    });
    return client;
}

class DBManager{
    private static __db?: PrismaClient;

    private constructor() {}

    static instance(): PrismaClient{
        if(!DBManager.__db){
            try{
                DBManager.__db = connect();
                return DBManager.__db!;
            }catch(error){
                throw error;
            }
        }else{
            return DBManager.__db!;
        }
    }

    static disponse = () =>{
        DBManager.__db?.$disconnect();
    }
}

const library_name = "file-handle";

const isHashed = (password: string) => password.startsWith("$argon2");

// Creates the admin account on the first run. Later runs leave it alone, so changes made in the app are kept.
const seedAdmin = async (database: PrismaClient) =>{
    const config = await database.siteConfig.findFirst({ include: { admin: true } });
    const existing = config?.admin ?? await database.user.findUnique({ where: { email: admin_email } });
    const credentials = existing && await database.credentials.findUnique({ where: { id: existing.id } });

    const resetPassword = process.env.ADMIN_PASSWORD_RESET === "true";
    if(existing && credentials && !resetPassword){
        return existing;
    }

    if(!process.env.ADMIN_PASSWORD){
        throw Error("no admin password provided, set ADMIN_PASSWORD in the .env file");
    }
    const password = await Bun.password.hash(process.env.ADMIN_PASSWORD);

    const admin = existing ?? await database.user.create({
        data: { email: admin_email, username: process.env.ADMIN_USERNAME || admin_username, role: "admin", accessLevel: "read-write", initialized: true }
    });
    await database.credentials.upsert({
        where: { id: admin.id },
        create: { id: admin.id, email: admin.email, password },
        update: { password }
    });
    await database.session.deleteMany({ where: { userId: admin.id } });

    if(resetPassword){
        console.warn("admin password was reset, remove ADMIN_PASSWORD_RESET from the environment");
    }
    return admin;
}

// Replaces passwords that older versions saved as plain text.
const hashStoredPasswords = async (database: PrismaClient) =>{
    const credentials = await database.credentials.findMany();
    for(const { id, password } of credentials){
        if(!isHashed(password)){
            await database.credentials.update({ where: { id }, data: { password: await Bun.password.hash(password) } });
        }
    }
}

export async function seed() {
    open({ library: library_name, path: libraryPath });

    if(isPackaged){
        applyMigrations(process.env.DATABASE_URL!, migrationsPath);
    }

    console.info("initializing seeding: connecting to database");
    const database = DBManager.instance();

    const admin = await seedAdmin(database);
    await hashStoredPasswords(database);
    await database.siteConfig.upsert({ 
        where: { adminID: admin.id },
        update: { },
        create: { adminID: admin.id }
    });

    console.log("seeding finished successfully");
}

export { DBManager };
