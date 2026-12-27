import { Database } from "bun:sqlite";
import { createHash, randomUUID } from "crypto";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

// The table in which Prisma keeps track of migrations, so that its own commands still work on this database
const HISTORY = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "checksum" TEXT NOT NULL,
    "finished_at" DATETIME,
    "migration_name" TEXT NOT NULL,
    "logs" TEXT,
    "rolled_back_at" DATETIME,
    "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0
)`;

// Creates or updates the tables without the Prisma command, which isn't part of the packaged program.
export const applyMigrations = (databaseURL: string, folder: string): string[] =>{
    const database = new Database(databaseURL.replace(/^file:/, "").split("?")[0]!, { create: true, readwrite: true });
    try{
        // Some migrations rebuild a table, which would otherwise delete the rows that refer to it
        database.exec("PRAGMA foreign_keys=OFF");
        database.exec(HISTORY);

        const applied = new Set(database.query<{ migration_name: string }, []>(
            `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
        ).all().map(({ migration_name }) => migration_name));

        const pending = readdirSync(folder, { withFileTypes: true })
            .filter(entry => entry.isDirectory() && !applied.has(entry.name)).map(entry => entry.name).sort();

        for(const name of pending){
            const sql = readFileSync(join(folder, name, "migration.sql"), "utf8");
            // All or nothing: a migration that fails leaves the database as it was
            database.transaction(()=>{
                database.exec(sql);
                database.query(`INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES (?, ?, ?, ?, ?, 1)`)
                    .run(randomUUID(), createHash("sha256").update(sql).digest("hex"), Date.now(), name, Date.now());
            })();
        }
        return pending;
    }finally{
        database.close();
    }
}
