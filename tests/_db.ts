import { apriPglite, applicaMigrazioni, getDb } from "@/db";
/** In memoria per default; con TEST_DATABASE_URL (database vuoto e usa e getta) prova la concorrenza su PostgreSQL vero. */
export async function dbDiProva() {
  if (!process.env.TEST_DATABASE_URL) return apriPglite();
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  await applicaMigrazioni();
  return getDb();
}
