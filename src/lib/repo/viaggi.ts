import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { carichiDisponibili as c, incastriProposti as i, mezzi as m, utenti, viaggiAttivi as v } from "@/db/schema";
import { giornoOra, orario, ora } from "@/lib/date";
import { nonTrovato, ErroreApp } from "@/lib/errori";
import { linkMaps, type Tappa } from "@/lib/maps";
import type { Contesto, RientroDto, TappaDto, ViaggioAutistaDto } from "@/lib/tipi";

/** Un viaggio resta in elenco fino al rientro previsto, o 24 ore dopo lo scarico. */
const ancoraAttivo = sql`coalesce(${v.rientroEntro}, ${v.disponibileDal} + interval '24 hours') > now()`;

export async function elencaRientri(db: Db, ctx: Contesto): Promise<RientroDto[]> {
  const righe = await db.select({ v, m, approvatoId: i.id, avvisatoIl: i.avvisatoIl }).from(v)
    .innerJoin(m, and(eq(m.id, v.mezzoId), eq(m.tenantId, ctx.tenantId)))
    .leftJoin(i, and(eq(i.viaggioId, v.id), eq(i.tenantId, ctx.tenantId), eq(i.stato, "APPROVATO")))
    .where(and(eq(v.tenantId, ctx.tenantId), ne(v.copertura, "PIENO"), ancoraAttivo))
    .orderBy(asc(v.disponibileDal), asc(v.riferimento));
  return righe.map(({ v, m, approvatoId, avvisatoIl }) => ({
    id: v.id, riferimento: v.riferimento, targa: m.targa, tipoAllestimento: m.tipoAllestimento,
    portataTon: portataUtile(v, m), scarico: v.scaricoLocalita, rientro: v.rientroLocalita,
    disponibileDal: v.disponibileDal.toISOString(), rientroEntro: v.rientroEntro?.toISOString() ?? null,
    oreGuidaResidue: v.oreGuidaResidue, copertura: v.copertura as "VUOTO" | "PARZIALE", coperto: approvatoId !== null, avvisatoIl: avvisatoIl?.toISOString() ?? null,
    autistaId: v.autistaId, simulato: v.simulato,
  }));
}

export const portataUtile = (v: { copertura: string; portataResiduaTon: number | null }, m: { portataMaxTon: number }) =>
  v.copertura === "PARZIALE" ? Math.min(v.portataResiduaTon ?? 0, m.portataMaxTon) : m.portataMaxTon;

export const elencaAutisti = (db: Db, ctx: Contesto) =>
  db.select({ id: utenti.id, nome: utenti.nome, telefono: utenti.telefono }).from(utenti)
    .where(and(eq(utenti.tenantId, ctx.tenantId), eq(utenti.ruolo, "AUTISTA"), eq(utenti.attivo, true))).orderBy(asc(utenti.nome));

export async function assegnaAutista(db: Db, ctx: Contesto, viaggioId: string, autistaId: string | null) {
  if (autistaId && !(await elencaAutisti(db, ctx)).some((a) => a.id === autistaId)) throw new ErroreApp(400, "Autista non valido");
  const r = await db.update(v).set({ autistaId }).where(and(eq(v.id, viaggioId), eq(v.tenantId, ctx.tenantId))).returning({ id: v.id });
  if (!r.length) throw nonTrovato("Viaggio");
}

/** Solo numeri di AUTISTI della propria azienda: l'ufficio traffico non modifica altri utenti. */
export async function salvaTelefonoAutista(db: Db, ctx: Contesto, autistaId: string, telefono: string | null) {
  const r = await db.update(utenti).set({ telefono }).where(and(eq(utenti.id, autistaId), eq(utenti.tenantId, ctx.tenantId), eq(utenti.ruolo, "AUTISTA"))).returning({ id: utenti.id });
  if (!r.length) throw nonTrovato("Autista");
}

export async function eliminaViaggio(db: Db, ctx: Contesto, viaggioId: string) {
  await db.transaction(async (tx) => {
    const [r] = await tx.select({ id: v.id }).from(v).where(and(eq(v.id, viaggioId), eq(v.tenantId, ctx.tenantId))).for("update");
    if (!r) throw nonTrovato("Viaggio");
    const [a] = await tx.select({ id: i.id }).from(i).where(and(eq(i.viaggioId, viaggioId), eq(i.tenantId, ctx.tenantId), eq(i.stato, "APPROVATO")));
    if (a) throw new ErroreApp(409, "Questo camion ha già un carico assegnato: prima togli il carico");
    await tx.delete(v).where(and(eq(v.id, viaggioId), eq(v.tenantId, ctx.tenantId)));
  });
}

/** Tutti i viaggi dell'autista. Colonne elencate una a una: nessun dato economico lascia il database per un AUTISTA. */
export async function viaggiAutista(db: Db, ctx: Contesto, adesso = new Date()): Promise<ViaggioAutistaDto[]> {
  const righe = await db.select({
    id: v.id, riferimento: v.riferimento, targa: m.targa, copertura: v.copertura, simulato: v.simulato, disponibileDal: v.disponibileDal, rientroEntro: v.rientroEntro,
    scarico: { cap: v.scaricoCap, localita: v.scaricoLocalita }, rientro: { cap: v.rientroCap, localita: v.rientroLocalita },
    descrizione: c.descrizione, pesoTon: c.pesoTon, ritiroDal: c.ritiroDal, ritiroAl: c.ritiroAl, consegnaDal: c.consegnaDal, consegnaAl: c.consegnaAl,
    ritiroCap: c.ritiroCap, ritiroLocalita: c.ritiroLocalita, ritiroIndirizzo: c.ritiroIndirizzo,
    consegnaCap: c.consegnaCap, consegnaLocalita: c.consegnaLocalita, consegnaIndirizzo: c.consegnaIndirizzo, arrivoRientro: i.arrivoRientro,
  }).from(v)
    .innerJoin(m, and(eq(m.id, v.mezzoId), eq(m.tenantId, ctx.tenantId)))
    .leftJoin(i, and(eq(i.viaggioId, v.id), eq(i.tenantId, ctx.tenantId), eq(i.stato, "APPROVATO")))
    .leftJoin(c, and(eq(c.id, i.caricoId), eq(c.tenantId, ctx.tenantId)))
    .where(and(eq(v.tenantId, ctx.tenantId), eq(v.autistaId, ctx.utenteId)))
    .orderBy(desc(v.disponibileDal)).limit(200);
  const dove = (t: Tappa) => (t.indirizzo ? `${t.indirizzo}, ${t.localita}` : t.localita);
  return righe.map((r) => {
    const luoghi: Tappa[] = [];
    const tappe: TappaDto[] = [];
    const aggiungi = (tipo: TappaDto["tipo"], t: Tappa, quando: string, nota: string | null = null) => {
      luoghi.push(t);
      tappe.push({ tipo, dove: dove(t), quando, nota, linkMaps: linkMaps([t]) });
    };
    aggiungi("SCARICO", r.scarico, giornoOra(r.disponibileDal));
    if (r.descrizione !== null) {
      aggiungi("RITIRO", { cap: r.ritiroCap!, localita: r.ritiroLocalita!, indirizzo: r.ritiroIndirizzo }, orario(r.ritiroDal!, r.ritiroAl!), `${r.descrizione}, ${r.pesoTon!.toLocaleString("it-IT")} t`);
      aggiungi("CONSEGNA", { cap: r.consegnaCap!, localita: r.consegnaLocalita!, indirizzo: r.consegnaIndirizzo }, orario(r.consegnaDal!, r.consegnaAl!));
    }
    aggiungi("RIENTRO", r.rientro, r.arrivoRientro ? `verso le ${ora(r.arrivoRientro)}` : r.rientroEntro ? `entro ${giornoOra(r.rientroEntro)}` : "");
    const fine = r.rientroEntro ?? new Date(r.disponibileDal.getTime() + 24 * 3_600_000);
    return {
      id: r.id, riferimento: r.riferimento, targa: r.targa, inizio: r.disponibileDal.toISOString(), fatto: fine < adesso, simulato: r.simulato,
      situazione: r.descrizione !== null ? "CARICO_CONFERMATO" : r.copertura === "PIENO" ? "GIA_CARICO" : "IN_ATTESA",
      // Dopo l'ora di fine scarico la strada riparte dalla tappa successiva.
      tappe, linkMaps: linkMaps(r.disponibileDal > adesso ? luoghi : luoghi.slice(1)),
    };
  });
}
