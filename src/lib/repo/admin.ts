import { and, asc, count, desc, eq, gte, ne, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { aziende, carichiDisponibili as c, incastriProposti as i, mezzi, sessioni, utenti, viaggiAttivi as v } from "@/db/schema";
import { cifraPassword } from "@/lib/auth/password";
import { ErroreApp, nonTrovato } from "@/lib/errori";
import type { Contesto, Ruolo } from "@/lib/tipi";

/** Reale e simulato restano separati: i numeri della demo non entrano mai nei risultati aziendali. */
export async function kpi(db: Db, ctx: Contesto, simulato: boolean, giorni: number | null) {
  const dal = giorni ? new Date(Date.now() - giorni * 86_400_000) : null;
  const [tot] = await db.select({
    scoperti: count(v.id), coperti: count(i.id),
    km: sql<number>`coalesce(sum(${i.kmVuotoEvitati}), 0)`.mapWith(Number), margine: sql<number>`coalesce(sum(${i.margineNettoEur}), 0)`.mapWith(Number),
  }).from(v).leftJoin(i, and(eq(i.viaggioId, v.id), eq(i.tenantId, ctx.tenantId), eq(i.stato, "APPROVATO")))
    .where(and(eq(v.tenantId, ctx.tenantId), eq(v.simulato, simulato), ne(v.copertura, "PIENO"), dal ? gte(v.disponibileDal, dal) : undefined));
  const approvati = await db.select({
    id: i.id, viaggio: v.riferimento, carico: c.riferimento, da: c.ritiroLocalita, a: c.consegnaLocalita, km: i.kmVuotoEvitati, deviazione: i.deviazioneKm,
    margine: i.margineNettoEur, chi: utenti.nome, quando: i.decisoIl,
  }).from(i)
    .innerJoin(v, and(eq(v.id, i.viaggioId), eq(v.tenantId, ctx.tenantId)))
    .innerJoin(c, and(eq(c.id, i.caricoId), eq(c.tenantId, ctx.tenantId)))
    .leftJoin(utenti, and(eq(utenti.id, i.decisoDa), eq(utenti.tenantId, ctx.tenantId)))
    .where(and(eq(i.tenantId, ctx.tenantId), eq(i.stato, "APPROVATO"), eq(v.simulato, simulato), dal ? gte(v.disponibileDal, dal) : undefined))
    .orderBy(desc(i.decisoIl)).limit(100);
  return { scoperti: tot!.scoperti, coperti: tot!.coperti, kmVuotoEvitati: tot!.km, margineEur: tot!.margine, approvati };
}

export async function haDatiReali(db: Db, ctx: Contesto) {
  return (await db.select({ id: v.id }).from(v).where(and(eq(v.tenantId, ctx.tenantId), eq(v.simulato, false))).limit(1)).length > 0;
}

export async function configurazione(db: Db, ctx: Contesto) {
  const [azienda] = await db.select().from(aziende).where(eq(aziende.id, ctx.tenantId));
  const flotta = await db.select().from(mezzi).where(eq(mezzi.tenantId, ctx.tenantId)).orderBy(asc(mezzi.simulato), asc(mezzi.targa));
  return { azienda: azienda!, flotta };
}

/** Le proposte aperte usano il vecchio costo: vanno ricalcolate. Le approvate conservano il costo del momento. */
const invalidaProposte = (db: Db, ctx: Contesto) =>
  db.update(i).set({ stato: "SUPERATO" }).where(and(eq(i.tenantId, ctx.tenantId), eq(i.stato, "PROPOSTO")));

export async function aggiornaAzienda(db: Db, ctx: Contesto, d: { costoKmMit: number; minutiSosta: number; telefono: string | null }) {
  await db.update(aziende).set(d).where(eq(aziende.id, ctx.tenantId));
  await invalidaProposte(db, ctx);
}
export async function aggiornaMezzo(db: Db, ctx: Contesto, id: string, costoKmMit: number | null) {
  const r = await db.update(mezzi).set({ costoKmMit }).where(and(eq(mezzi.id, id), eq(mezzi.tenantId, ctx.tenantId))).returning({ id: mezzi.id });
  if (!r.length) throw nonTrovato("Mezzo");
  await invalidaProposte(db, ctx);
}

export const elencaUtenti = (db: Db, ctx: Contesto) =>
  db.select({ id: utenti.id, nome: utenti.nome, email: utenti.email, telefono: utenti.telefono, ruolo: utenti.ruolo, attivo: utenti.attivo }).from(utenti)
    .where(eq(utenti.tenantId, ctx.tenantId)).orderBy(asc(utenti.nome));

export async function creaUtente(db: Db, ctx: Pick<Contesto, "tenantId">, d: { nome: string; email: string; ruolo: Ruolo; password: string; telefono?: string | null }) {
  const r = await db.insert(utenti).values({ tenantId: ctx.tenantId, nome: d.nome, email: d.email.toLowerCase(), ruolo: d.ruolo, telefono: d.telefono ?? null, passwordHash: await cifraPassword(d.password) })
    .onConflictDoNothing().returning({ id: utenti.id });
  if (!r[0]) throw new ErroreApp(409, "Email non utilizzabile: è già registrata");
  return r[0].id;
}

export async function aggiornaUtente(db: Db, ctx: Contesto, id: string, d: { ruolo?: Ruolo; attivo?: boolean; password?: string; telefono?: string | null }) {
  // Vietato togliere a se stessi ruolo o accesso: così resta sempre almeno un ADMIN attivo.
  if (id === ctx.utenteId && (d.ruolo !== undefined || d.attivo !== undefined)) throw new ErroreApp(400, "Non puoi cambiare il tuo ruolo o disattivarti");
  const passwordHash = d.password ? await cifraPassword(d.password) : undefined;
  await db.transaction(async (tx) => {
    const r = await tx.update(utenti).set({ ruolo: d.ruolo, attivo: d.attivo, telefono: d.telefono, passwordHash }).where(and(eq(utenti.id, id), eq(utenti.tenantId, ctx.tenantId))).returning({ id: utenti.id });
    if (!r.length) throw nonTrovato("Utente");
    if (d.password || d.attivo === false) await tx.delete(sessioni).where(eq(sessioni.utenteId, id));
  });
}

export async function telefonoUfficio(db: Db, ctx: Contesto) {
  return (await db.select({ t: aziende.telefono }).from(aziende).where(eq(aziende.id, ctx.tenantId)))[0]?.t ?? null;
}
