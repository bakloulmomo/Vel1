import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import type { Db } from "@/db";
import { aziende, sessioni, utenti } from "@/db/schema";
import { ErroreApp } from "@/lib/errori";
import type { Contesto, Ruolo } from "@/lib/tipi";
import { consumaTempo, verificaPassword } from "./password";

/** Gli autisti restano collegati più a lungo: meno password da riscrivere sul telefono. */
export const durataSessione = (r: Ruolo) => (r === "AUTISTA" ? 30 : 7) * 24 * 3600;
const impronta = (token: string) => createHash("sha256").update(token).digest("hex");

// Limite in memoria: sufficiente per un singolo processo (pilot). Con più istanze va spostato su DB.
const TENTATIVI_MAX = 10, FINESTRA_MS = 5 * 60_000;
const tentativi = new Map<string, { n: number; fino: number }>();

export async function accedi(db: Db, emailGrezza: string, password: string) {
  const email = emailGrezza.trim().toLowerCase();
  const adesso = Date.now();
  if (tentativi.size > 5_000) for (const [k, v] of tentativi) if (v.fino < adesso) tentativi.delete(k);
  const t = tentativi.get(email);
  if (t && t.fino > adesso && t.n >= TENTATIVI_MAX) throw new ErroreApp(429, "Troppi tentativi. Riprova fra qualche minuto.");

  const [u] = await db.select().from(utenti).where(eq(utenti.email, email));
  const valida = u ? await verificaPassword(u.passwordHash, password) : (await consumaTempo(password), false);
  if (!u || !valida || !u.attivo) {
    tentativi.set(email, t && t.fino > adesso ? { n: t.n + 1, fino: t.fino } : { n: 1, fino: adesso + FINESTRA_MS });
    throw new ErroreApp(401, "Email o password non corrette");
  }
  tentativi.delete(email);
  await db.delete(sessioni).where(lt(sessioni.scadeIl, new Date()));
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessioni).values({ tokenHash: impronta(token), utenteId: u.id, scadeIl: new Date(adesso + durataSessione(u.ruolo) * 1000) });
  return { token, ruolo: u.ruolo };
}

/** Ruolo e stato sono riletti dal DB a ogni richiesta: revoche e cambi ruolo valgono subito. */
export async function contestoDaToken(db: Db, token: string | undefined): Promise<Contesto | null> {
  if (!token) return null;
  const [r] = await db
    .select({ tenantId: utenti.tenantId, utenteId: utenti.id, ruolo: utenti.ruolo, nome: utenti.nome, azienda: aziende.nome })
    .from(sessioni)
    .innerJoin(utenti, eq(utenti.id, sessioni.utenteId))
    .innerJoin(aziende, eq(aziende.id, utenti.tenantId))
    .where(and(eq(sessioni.tokenHash, impronta(token)), gt(sessioni.scadeIl, new Date()), eq(utenti.attivo, true)));
  return r ?? null;
}

export const esci = (db: Db, token: string) => db.delete(sessioni).where(eq(sessioni.tokenHash, impronta(token)));
