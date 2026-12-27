import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import type { Db } from "@/db";
import { cachePercorsi, carichiDisponibili, importLogs, incastriProposti, mezzi, utenti, viaggiAttivi } from "@/db/schema";
import percorsi from "@/data/percorsi-seed.json";
import { daOraItaliana } from "@/lib/date";
import { ErroreApp } from "@/lib/errori";
import { leggiCarico, leggiFile, leggiViaggio, RigaNonValida, type Riga, type TipoImport } from "@/lib/import";
import { trovaLuogo } from "@/lib/luoghi";
import { CARICHI, MEZZI, VIAGGI } from "@/lib/seed-dati";
import type { CaricoDto, Contesto, EsitoImport } from "@/lib/tipi";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Ciò che serve per convalidare le righe contro i dati già presenti nel tenant. */
async function preparaContesto(tx: Tx, ctx: Contesto, tipo: TipoImport, simulato: boolean) {
  const tabella = tipo === "VIAGGI" ? viaggiAttivi : carichiDisponibili;
  const flotta = await tx.select({ id: mezzi.id, targa: mezzi.targa, simulato: mezzi.simulato }).from(mezzi).where(eq(mezzi.tenantId, ctx.tenantId));
  return {
    simulato,
    usati: new Set((await tx.select({ r: tabella.riferimento }).from(tabella).where(eq(tabella.tenantId, ctx.tenantId))).map((x) => x.r)),
    targhe: new Map(flotta.filter((m) => m.simulato === simulato).map((x) => [x.targa, x.id])),
    targheAltrove: new Set(flotta.filter((m) => m.simulato !== simulato).map((x) => x.targa)),
    autisti: new Map((await tx.select({ id: utenti.id, email: utenti.email }).from(utenti)
      .where(and(eq(utenti.tenantId, ctx.tenantId), eq(utenti.ruolo, "AUTISTA"), eq(utenti.attivo, true)))).map((x) => [x.email, x.id])),
  };
}

/** Convalida e salva una riga; RigaNonValida se non è accettabile. Usata da import e moduli manuali. */
async function inserisci(tx: Tx, ctx: Contesto, tipo: TipoImport, valori: Riga, p: Awaited<ReturnType<typeof preparaContesto>>) {
  const base = { tenantId: ctx.tenantId, simulato: p.simulato };
  if (tipo === "CARICHI") {
    const c = leggiCarico(valori);
    if (p.usati.has(c.riferimento)) throw new RigaNonValida("riferimento già presente");
    await tx.insert(carichiDisponibili).values({ ...c, ...base });
    p.usati.add(c.riferimento);
    return;
  }
  const { viaggio, targa, emailAutista, nuovoMezzo } = leggiViaggio(valori);
  if (p.usati.has(viaggio.riferimento)) throw new RigaNonValida("riferimento già presente");
  const scelto = typeof valori.autista_id === "string" && valori.autista_id; // dal modulo manuale
  const autistaId = scelto ? [...p.autisti.values()].find((x) => x === scelto) : emailAutista ? p.autisti.get(emailAutista) : null;
  if (autistaId === undefined) throw new RigaNonValida(scelto ? "autista non valido" : "email_autista non corrisponde a un autista attivo");
  let mezzoId = p.targhe.get(targa);
  if (!mezzoId) {
    if (p.targheAltrove.has(targa)) throw new RigaNonValida("targa già usata dai dati di prova");
    const [n] = await tx.insert(mezzi).values({ ...nuovoMezzo(), ...base, targa }).returning({ id: mezzi.id });
    p.targhe.set(targa, (mezzoId = n!.id));
  }
  await tx.insert(viaggiAttivi).values({ ...viaggio, ...base, mezzoId, autistaId });
  p.usati.add(viaggio.riferimento);
}

export async function importa(db: Db, ctx: Contesto, tipo: TipoImport, nomeFile: string, contenuto: Buffer): Promise<EsitoImport> {
  const righe = await leggiFile(tipo, nomeFile, contenuto);
  return db.transaction(async (tx) => {
    const p = await preparaContesto(tx, ctx, tipo, false);
    const scarti: EsitoImport["scarti"] = [];
    for (const { riga, valori } of righe) {
      try { await inserisci(tx, ctx, tipo, valori, p); } catch (e) {
        if (!(e instanceof RigaNonValida)) throw e;
        scarti.push({ riga, motivo: e.message });
      }
    }
    const importate = righe.length - scarti.length;
    await tx.insert(importLogs).values({ tenantId: ctx.tenantId, utenteId: ctx.utenteId, tipo, nomeFile: nomeFile.slice(0, 200), righeImportate: importate, righeScartate: scarti.length, scarti });
    return { importate, scarti };
  });
}

/** Vero se l'azienda ha solo viaggi di prova: allora anche ciò che si aggiunge a mano è di prova, altrimenti non si abbinerebbe mai. */
export async function inProva(db: Db, ctx: Contesto) {
  const r = await db.selectDistinct({ s: viaggiAttivi.simulato }).from(viaggiAttivi).where(eq(viaggiAttivi.tenantId, ctx.tenantId));
  return r.length === 1 && r[0]!.s;
}

/** Inserimento a mano: il riferimento, se manca, lo assegna l'app. */
export async function creaAMano(db: Db, ctx: Contesto, tipo: TipoImport, riga: Riga) {
  const riferimento = String(riga.riferimento ?? "").trim() || `${tipo === "VIAGGI" ? "V" : "C"}-${Date.now().toString(36).toUpperCase()}`;
  await db.transaction(async (tx) => {
    try { await inserisci(tx, ctx, tipo, { ...riga, riferimento }, await preparaContesto(tx, ctx, tipo, await inProva(tx, ctx))); }
    catch (e) { throw e instanceof RigaNonValida ? new ErroreApp(400, inParole(e.message)) : e; }
  });
}
const CAMPI: Record<string, string> = {
  descrizione: "Merce", tipo_allestimento: "Tipo di camion", peso_ton: "Peso", ricavo_stimato_eur: "Compenso", ritiro_dal: "Orario di carico", ritiro_al: "Orario di carico",
  consegna_dal: "Orario di scarico", consegna_al: "Orario di scarico", cap_ritiro: "Luogo di carico", cap_consegna: "Luogo di scarico", cap_scarico: "Dove scarica", cap_rientro: "Dove torna",
  portata_max_ton: "Portata", portata_residua_ton: "Tonnellate libere", disponibile_dal: "Orario di fine scarico", rientro_entro: "Orario di rientro", ore_guida_residue: "Ore di guida", targa: "Targa",
};
const inParole = (m: string) => { const t = m.replace(/[a-z]+(?:_[a-z]+)+|\b(?:descrizione|targa)\b/g, (k) => CAMPI[k] ?? k); return t.charAt(0).toUpperCase() + t.slice(1); };

export async function elencaCarichi(db: Db, ctx: Contesto): Promise<CaricoDto[]> {
  const righe = await db.select().from(carichiDisponibili).where(eq(carichiDisponibili.tenantId, ctx.tenantId)).orderBy(desc(carichiDisponibili.ritiroDal), asc(carichiDisponibili.riferimento)).limit(500);
  return righe.map((c) => ({
    id: c.id, riferimento: c.riferimento, descrizione: c.descrizione, cliente: c.cliente, tipoAllestimento: c.tipoAllestimento, pesoTon: c.pesoTon,
    ritiro: c.ritiroLocalita, consegna: c.consegnaLocalita, ritiroDal: c.ritiroDal.toISOString(), ritiroAl: c.ritiroAl.toISOString(),
    ricavoStimatoEur: c.ricavoStimatoEur, assegnato: c.stato === "ASSEGNATO", scaduto: c.stato === "DISPONIBILE" && c.ritiroAl < new Date(), simulato: c.simulato,
  }));
}

export async function eliminaCarico(db: Db, ctx: Contesto, id: string) {
  const r = await db.delete(carichiDisponibili).where(and(eq(carichiDisponibili.id, id), eq(carichiDisponibili.tenantId, ctx.tenantId), eq(carichiDisponibili.stato, "DISPONIBILE"))).returning({ id: carichiDisponibili.id });
  if (!r.length) throw new ErroreApp(409, "Il carico è già assegnato a un camion oppure non esiste più");
}

export const elencaMezzi = (db: Db, ctx: Contesto, simulato: boolean) =>
  db.select({ targa: mezzi.targa }).from(mezzi).where(and(eq(mezzi.tenantId, ctx.tenantId), eq(mezzi.simulato, simulato))).orderBy(asc(mezzi.targa));

export const ultimiImport = (db: Db, ctx: Contesto) =>
  db.select({ id: importLogs.id, tipo: importLogs.tipo, nomeFile: importLogs.nomeFile, righeImportate: importLogs.righeImportate, righeScartate: importLogs.righeScartate, creatoIl: importLogs.creatoIl, chi: utenti.nome })
    .from(importLogs).innerJoin(utenti, and(eq(utenti.id, importLogs.utenteId), eq(utenti.tenantId, ctx.tenantId)))
    .where(eq(importLogs.tenantId, ctx.tenantId)).orderBy(desc(importLogs.creatoIl)).limit(20);

async function togli(tx: Tx, tenantId: string) {
  const simulati = tx.select({ id: viaggiAttivi.id }).from(viaggiAttivi).where(and(eq(viaggiAttivi.tenantId, tenantId), eq(viaggiAttivi.simulato, true)));
  await tx.delete(incastriProposti).where(and(eq(incastriProposti.tenantId, tenantId), inArray(incastriProposti.viaggioId, simulati)));
  await tx.delete(viaggiAttivi).where(and(eq(viaggiAttivi.tenantId, tenantId), eq(viaggiAttivi.simulato, true)));
  await tx.delete(carichiDisponibili).where(and(eq(carichiDisponibili.tenantId, tenantId), eq(carichiDisponibili.simulato, true)));
  await tx.delete(mezzi).where(and(eq(mezzi.tenantId, tenantId), eq(mezzi.simulato, true)));
}
export const rimuoviSimulazione = (db: Db, ctx: Pick<Contesto, "tenantId">) => db.transaction((tx) => togli(tx, ctx.tenantId));

/** Giorno feriale a distanza `n` dal prossimo (0 = il prossimo, negativi = passati). */
function feriale(adesso: Date, n: number) {
  const g = new Date(adesso.getTime());
  const passo = n < 0 ? -1 : 1;
  for (let restano = n < 0 ? -n : n + 1; restano > 0;) {
    g.setUTCDate(g.getUTCDate() + passo);
    if (g.getUTCDay() !== 0 && g.getUTCDay() !== 6) restano--;
  }
  return g;
}

/**
 * Sostituisce la simulazione del tenant con una nuova. Non tocca i dati reali.
 * `autistaId`: chi guida i viaggi dimostrativi; se manca resta quello della simulazione precedente, mai un autista scelto a caso.
 */
export async function caricaSimulazione(db: Db, ctx: Pick<Contesto, "tenantId">, autistaId?: string, adesso = new Date()) {
  const alle = (n: number, h: number) => { const g = feriale(adesso, n); return daOraItaliana(g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate(), h)!; };
  const base = { tenantId: ctx.tenantId, simulato: true };
  const colonne = <P extends string>(p: P, [cap, loc]: [string, string]) => {
    const l = trovaLuogo(cap, loc)!;
    return { [`${p}Cap`]: l.cap, [`${p}Localita`]: l.localita, [`${p}Lat`]: l.lat, [`${p}Lon`]: l.lon } as Record<`${P}Cap` | `${P}Localita`, string> & Record<`${P}Lat` | `${P}Lon`, number>;
  };
  const sigla = (t: string, n: number) => `SIM-${t}${String(n + 1).padStart(2, "0")}`;
  await db.transaction(async (tx) => {
    const [prima] = await tx.select({ id: viaggiAttivi.autistaId }).from(viaggiAttivi).where(and(eq(viaggiAttivi.tenantId, ctx.tenantId), eq(viaggiAttivi.simulato, true), isNotNull(viaggiAttivi.autistaId))).limit(1);
    const autista = autistaId ?? prima?.id ?? null;
    await togli(tx, ctx.tenantId);
    const inseriti = await tx.insert(mezzi).values(MEZZI.map(([targa, tipoAllestimento, portataMaxTon, costoKmMit]) => ({ ...base, targa, tipoAllestimento, portataMaxTon, costoKmMit }))).returning({ id: mezzi.id, targa: mezzi.targa });
    const idMezzo = (n: number) => inseriti.find((m) => m.targa === MEZZI[n]![0])!.id;
    await tx.insert(viaggiAttivi).values(VIAGGI.map((v, n) => ({
      ...base, riferimento: sigla("V", n), mezzoId: idMezzo(v.mezzo), autistaId: v.dimostrativo ? autista : null, ...colonne("scarico", v.da), ...colonne("rientro", v.a),
      disponibileDal: alle(v.giorno ?? 0, v.ora), rientroEntro: alle(v.giorno ?? 0, v.entro), oreGuidaResidue: v.guida,
      copertura: v.pieno ? "PIENO" as const : v.residua ? "PARZIALE" as const : "VUOTO" as const, portataResiduaTon: v.residua ?? null,
    })));
    await tx.insert(carichiDisponibili).values(CARICHI.map((c, n) => ({
      ...base, riferimento: sigla("C", n), descrizione: c.cosa, cliente: `Cliente simulato ${n + 1}`, tipoAllestimento: c.tipo, pesoTon: c.ton,
      ...colonne("ritiro", c.da), ritiroDal: alle(c.giorno ?? 0, c.r[0]), ritiroAl: alle(c.giorno ?? 0, c.r[1]), ...colonne("consegna", c.a), consegnaDal: alle(c.giorno ?? 0, c.c[0]), consegnaAl: alle(c.giorno ?? 0, c.c[1]), ricavoStimatoEur: c.eur,
    })));
    const righe = Object.entries(percorsi as unknown as Record<string, [number, number, string]>).map(([k, [km, minuti, geometria]]) => {
      const [da, a] = k.split(">") as [string, string];
      return { da, a, km, minuti, geometria };
    });
    if (righe.length) await tx.insert(cachePercorsi).values(righe).onConflictDoNothing();
  });
}
