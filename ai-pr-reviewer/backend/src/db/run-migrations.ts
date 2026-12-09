import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { getDb, closePool } from '../config/database.js';
import { logger } from '../config/logger.js';

// Load .env from the backend root (three levels up from src/db/) so migrations
// work regardless of the current working directory.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

/**
 * Directory containing the `.sql` migration files, resolved relative to this
 * source file so the script works regardless of the current working directory.
 */
const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

interface Migration {
    filename: string;
    sql: string;
}

/**
 * Loads all `.sql` migration files from the migrations directory, sorted by
 * their natural (filename) order so that `001-...` runs before `002-...`.
 */
async function loadMigrations(): Promise<Migration[]> {
    const entries = await readdir(MIGRATIONS_DIR);
    const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();

    const migrations: Migration[] = [];
    for (const filename of sqlFiles) {
        const sql = await readFile(path.join(MIGRATIONS_DIR, filename), 'utf8');
        migrations.push({ filename, sql });
    }
    return migrations;
}

/**
 * Ensures the `schema_migrations` bookkeeping table exists.
 */
function ensureMigrationsTable(db: ReturnType<typeof getDb>): void {
    db.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            filename TEXT PRIMARY KEY,
            applied_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
    `);
}

/**
 * Returns the set of migration filenames already recorded as applied.
 */
function getAppliedMigrations(db: ReturnType<typeof getDb>): Set<string> {
    const rows = db.prepare('SELECT filename FROM schema_migrations').all() as Array<{
        filename: string;
    }>;
    return new Set(rows.map((row) => row.filename));
}

/**
 * Runs all pending migrations in order, each inside its own transaction.
 * A migration is only recorded as applied after it commits successfully.
 */
export async function runMigrations(): Promise<void> {
    const db = getDb();
    try {
        ensureMigrationsTable(db);
        const applied = getAppliedMigrations(db);
        const migrations = await loadMigrations();

        const insertMigration = db.prepare(
            'INSERT INTO schema_migrations (filename) VALUES (?)'
        );

        let appliedCount = 0;
        for (const migration of migrations) {
            if (applied.has(migration.filename)) {
                continue;
            }

            // Run the migration body and the bookkeeping insert atomically.
            const applyMigration = db.transaction(() => {
                db.exec(migration.sql);
                insertMigration.run(migration.filename);
            });

            try {
                applyMigration();
                appliedCount++;
                logger.info('migration applied', { migration: migration.filename });
            } catch (error) {
                logger.error(
                    'migration failed',
                    { migration: migration.filename, error: String(error) }
                );
                throw error;
            }
        }

        logger.info(
            'migrations complete',
            { total: migrations.length, applied: appliedCount, skipped: migrations.length - appliedCount }
        );
    } finally {
        await closePool();
    }
}

// Allow running directly: `tsx src/db/run-migrations.ts`
const isDirectRun = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isDirectRun) {
    runMigrations().catch((error) => {
        logger.error('failed to run migrations', { error: String(error) });
        process.exit(1);
    });
}
