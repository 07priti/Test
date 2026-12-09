import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnv } from './env.js';

/**
 * A minimal, Postgres-compatible result shape so that existing service code
 * (which reads `result.rows`) keeps working unchanged on top of SQLite.
 */
export interface QueryResult<T = Record<string, unknown>> {
    rows: T[];
}

// The backend root is two levels up from src/config/. Relative DATABASE_PATH
// values are resolved against this so the app works regardless of the current
// working directory it is launched from.
const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

let db: Database.Database | null = null;

/**
 * Resolves the SQLite file location. Supports an absolute path, a relative
 * path (resolved against the backend root), or the special value `:memory:`
 * for an in-memory database (used by tests). Parent directories are created
 * automatically.
 */
function resolveDbPath(): string {
    const env = getEnv();
    if (env.DATABASE_PATH === ':memory:') {
        return ':memory:';
    }
    const file = path.isAbsolute(env.DATABASE_PATH)
        ? env.DATABASE_PATH
        : path.resolve(BACKEND_ROOT, env.DATABASE_PATH);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    return file;
}

/**
 * Returns the shared SQLite connection, creating it on first use. WAL mode is
 * enabled for better concurrent read performance and foreign keys are enforced.
 */
export function getDb(): Database.Database {
    if (!db) {
        const file = resolveDbPath();
        db = new Database(file);
        db.pragma('journal_mode = WAL');
        db.pragma('foreign_keys = ON');
    }
    return db;
}

/**
 * Converts Postgres-style positional parameters (`$1`, `$2`, ...) into the
 * anonymous `?` placeholders expected by better-sqlite3. Parameters are bound
 * in order, so the mapping is purely positional.
 */
function translateSql(sql: string): string {
    return sql.replace(/\$\d+/g, '?');
}

/**
 * Returns true when the statement is an `INSERT ... RETURNING` — the only
 * write statement in this codebase that produces result rows.
 */
function hasReturning(sql: string): boolean {
    return /\bRETURNING\b/i.test(sql);
}

/**
 * Runs a single SQL statement with the given parameters and returns its rows.
 * Accepts Postgres-style `$N` placeholders for source compatibility.
 *
 * better-sqlite3 requires `.all()` for statements that return rows and `.run()`
 * for those that do not, so we dispatch based on the statement kind:
 * - `SELECT` / `INSERT ... RETURNING` → `.all()` (returns rows)
 * - `UPDATE` / `DELETE` / plain `INSERT` → `.run()` (no rows)
 */
export async function query<T = Record<string, unknown>>(
    text: string,
    params?: unknown[]
): Promise<QueryResult<T>> {
    const sql = translateSql(text);
    const stmt = getDb().prepare(sql);
    const args = params ?? [];

    if (/^\s*(SELECT|WITH)\b/i.test(sql) || hasReturning(sql)) {
        const rows = (args.length > 0 ? stmt.all(...args) : stmt.all()) as T[];
        return { rows };
    }

    // Write statement that does not return data.
    if (args.length > 0) {
        stmt.run(...args);
    } else {
        stmt.run();
    }
    return { rows: [] };
}

/**
 * Closes the shared connection. Safe to call multiple times.
 */
export async function closePool(): Promise<void> {
    if (db) {
        db.close();
        db = null;
    }
}

/**
 * Verifies the database is reachable and usable.
 */
export async function checkConnection(): Promise<boolean> {
    try {
        const result = await query<{ ok: number }>('SELECT 1 as ok');
        return result.rows[0]?.ok === 1;
    } catch {
        return false;
    }
}
