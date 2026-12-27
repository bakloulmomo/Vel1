import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
const MIGRAZIONI = path.join(process.cwd(), "drizzle");
const globale = globalThis as unknown as { __velDb?: Promise<Db> };

/**
 * DATABASE_URL:
 *  - postgres://…            PostgreSQL (produzione, docker compose)
 *  - pglite:<cartella>       Postgres embedded per lo sviluppo (stesse migrazioni)
 */
export function getDb(): Promise<Db> {
  globale.__velDb ??= apri().catch((e) => {
    globale.__velDb = undefined;
    throw e;
  });
  return globale.__velDb;
}

function urlDatabase() {
  const url = process.env.DATABASE_URL;
  if (url) return url;
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL è obbligatoria in produzione");
  return "pglite:.data/pglite";
}

async function apri(): Promise<Db> {
  const url = urlDatabase();
  if (url.startsWith("pglite:")) return apriPglite(url.slice("pglite:".length));
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { Pool } = await import("pg");
  return drizzle(new Pool({ connectionString: url, max: 10 }), { schema }) as unknown as Db;
}

/** `cartella` vuota = database in memoria (test). Le migrazioni vengono applicate da sole. */
export async function apriPglite(cartella = ""): Promise<Db> {
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"), import("drizzle-orm/pglite"), import("drizzle-orm/pglite/migrator"),
  ]);
  if (cartella) blocca(cartella);
  const db = drizzle(cartella ? new PGlite(cartella) : new PGlite(), { schema });
  await migrate(db, { migrationsFolder: MIGRAZIONI });
  return db as unknown as Db;
}

/** PGlite ammette un solo processo: meglio un errore chiaro che un database corrotto. */
function blocca(cartella: string) {
  mkdirSync(cartella, { recursive: true });
  const file = `${path.resolve(cartella)}.lock`;
  if (existsSync(file)) {
    const pid = Number(readFileSync(file, "utf8"));
    if (pid !== process.pid && vivo(pid)) {
      throw new Error(`Database locale già in uso dal processo ${pid}. Ferma "npm run dev" prima di lanciare gli script.`);
    }
  }
  writeFileSync(file, String(process.pid));
  process.once("exit", () => rmSync(file, { force: true }));
}

function vivo(pid: number) {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

export async function applicaMigrazioni() {
  const url = urlDatabase();
  const db = await getDb();
  if (url.startsWith("pglite:")) return;
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  await migrate(db as never, { migrationsFolder: MIGRAZIONI });
}
