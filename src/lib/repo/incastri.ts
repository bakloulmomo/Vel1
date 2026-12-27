import { and, eq, inArray, ne, notInArray } from "drizzle-orm";
import type { Db } from "@/db";
import { aziende, carichiDisponibili, incastriProposti as inc, mezzi, viaggiAttivi } from "@/db/schema";
import { ErroreApp, nonTrovato } from "@/lib/errori";
import type { Punto } from "@/lib/geo";
import { trovaIncastri, type Percorso } from "@/lib/matching";
import { linkMaps } from "@/lib/maps";
import { calcolaPercorso } from "@/lib/routing";
import type { CalcoloDto, Contesto, IncastroDto } from "@/lib/tipi";
import { messaggioWhatsapp } from "@/lib/whatsapp";
import { portataUtile } from "./viaggi";

type Viaggio = typeof viaggiAttivi.$inferSelect;
type Carico = typeof carichiDisponibili.$inferSelect;
type Riga = typeof inc.$inferSelect;
type Router = (da: Punto, a: Punto) => Promise<Percorso>;

const scarico = (v: Viaggio): Punto => ({ lat: v.scaricoLat, lon: v.scaricoLon });
const rientro = (v: Viaggio): Punto => ({ lat: v.rientroLat, lon: v.rientroLon });
const ritiro = (c: Carico): Punto => ({ lat: c.ritiroLat, lon: c.ritiroLon });
const consegna = (c: Carico): Punto => ({ lat: c.consegnaLat, lon: c.consegnaLon });

const tappaRitiro = (c: Carico) => ({ cap: c.ritiroCap, localita: c.ritiroLocalita, indirizzo: c.ritiroIndirizzo });
const tappaConsegna = (c: Carico) => ({ cap: c.consegnaCap, localita: c.consegnaLocalita, indirizzo: c.consegnaIndirizzo });
const tappaScarico = (v: Viaggio) => ({ cap: v.scaricoCap, localita: v.scaricoLocalita });
const tappaRientro = (v: Viaggio) => ({ cap: v.rientroCap, localita: v.rientroLocalita });

function dto(r: Riga, c: Carico, v: Viaggio, geometrie: string[]): IncastroDto {
  return {
    id: r.id, stato: r.stato as "PROPOSTO" | "APPROVATO",
    carico: {
      riferimento: c.riferimento, descrizione: c.descrizione, cliente: c.cliente, pesoTon: c.pesoTon,
      ritiro: { localita: c.ritiroLocalita, cap: c.ritiroCap, ...ritiro(c) }, consegna: { localita: c.consegnaLocalita, cap: c.consegnaCap, ...consegna(c) },
      ritiroDal: c.ritiroDal.toISOString(), ritiroAl: c.ritiroAl.toISOString(), consegnaDal: c.consegnaDal.toISOString(), consegnaAl: c.consegnaAl.toISOString(),
    },
    kmBase: r.kmBase, kmConDeviazione: r.kmConDeviazione, deviazioneKm: r.deviazioneKm, minutiExtra: r.minutiExtra, minutiSoste: r.minutiSoste,
    kmVuotoEvitati: r.kmVuotoEvitati, costoKmMit: r.costoKmMit, costoExtraEur: r.costoExtraEur, ricavoStimatoEur: r.ricavoStimatoEur,
    margineNettoEur: r.margineNettoEur, cronotachigrafo: r.cronotachigrafo, fontePercorso: r.fontePercorso,
    arrivoRitiro: r.arrivoRitiro.toISOString(), arrivoConsegna: r.arrivoConsegna.toISOString(), arrivoRientro: r.arrivoRientro.toISOString(),
    messaggioWhatsapp: r.messaggioWhatsapp, avvisatoIl: r.avvisatoIl?.toISOString() ?? null,
    linkMaps: linkMaps([tappaRitiro(c), tappaConsegna(c), tappaRientro(v)], tappaScarico(v)), geometrie,
  };
}

export async function calcolaIncastri(
  db: Db, ctx: Contesto, viaggioId: string, adesso = new Date(), router: Router = (a, b) => calcolaPercorso(db, a, b),
): Promise<CalcoloDto> {
  const [r] = await db.select({ v: viaggiAttivi, m: mezzi, az: aziende }).from(viaggiAttivi)
    .innerJoin(mezzi, and(eq(mezzi.id, viaggiAttivi.mezzoId), eq(mezzi.tenantId, ctx.tenantId)))
    .innerJoin(aziende, eq(aziende.id, viaggiAttivi.tenantId))
    .where(and(eq(viaggiAttivi.id, viaggioId), eq(viaggiAttivi.tenantId, ctx.tenantId)));
  if (!r) throw nonTrovato("Viaggio");
  const { v, m, az } = r;
  const comune = {
    viaggioId, scarico: { localita: v.scaricoLocalita, cap: v.scaricoCap, ...scarico(v) }, rientro: { localita: v.rientroLocalita, cap: v.rientroCap, ...rientro(v) },
  };

  const [gia] = await db.select({ i: inc, c: carichiDisponibili }).from(inc)
    .innerJoin(carichiDisponibili, and(eq(carichiDisponibili.id, inc.caricoId), eq(carichiDisponibili.tenantId, ctx.tenantId)))
    .where(and(eq(inc.tenantId, ctx.tenantId), eq(inc.viaggioId, viaggioId), eq(inc.stato, "APPROVATO")));
  if (gia) {
    const [base, ...tratte] = await Promise.all([
      router(scarico(v), rientro(v)), router(scarico(v), ritiro(gia.c)), router(ritiro(gia.c), consegna(gia.c)), router(consegna(gia.c), rientro(v)),
    ]);
    return { ...comune, kmBase: gia.i.kmBase, geometriaBase: base.geometria, fonteBase: base.fonte, approvato: true, incastri: [dto(gia.i, gia.c, v, tratte.map((t) => t.geometria))], esclusi: {}, nonCompetitivi: 0 };
  }
  if (v.copertura === "PIENO") throw new ErroreApp(409, "Il rientro è già a pieno carico");

  const scartati = db.select({ id: inc.caricoId }).from(inc)
    .where(and(eq(inc.tenantId, ctx.tenantId), eq(inc.viaggioId, viaggioId), eq(inc.stato, "SCARTATO")));
  // Dati reali e simulazione non si mescolano mai.
  const carichi = await db.select().from(carichiDisponibili).where(and(
    eq(carichiDisponibili.tenantId, ctx.tenantId), eq(carichiDisponibili.stato, "DISPONIBILE"),
    eq(carichiDisponibili.simulato, v.simulato), notInArray(carichiDisponibili.id, scartati),
  ));
  const esito = await trovaIncastri({
    viaggio: {
      scarico: scarico(v), rientro: rientro(v), tipoAllestimento: m.tipoAllestimento, portataTon: portataUtile(v, m), rientroVuoto: v.copertura === "VUOTO",
      disponibileDal: v.disponibileDal, rientroEntro: v.rientroEntro, oreGuidaResidue: v.oreGuidaResidue,
    },
    carichi: carichi.map((c) => ({ ...c, ritiro: ritiro(c), consegna: consegna(c) })),
    costoKmMit: m.costoKmMit ?? az.costoKmMit, minutiSosta: az.minutiSosta, adesso, percorso: router,
  });

  const righe = await db.transaction(async (tx) => {
    await tx.select({ id: viaggiAttivi.id }).from(viaggiAttivi).where(and(eq(viaggiAttivi.id, viaggioId), eq(viaggiAttivi.tenantId, ctx.tenantId))).for("update");
    const [approvato] = await tx.select({ id: inc.id }).from(inc).where(and(eq(inc.tenantId, ctx.tenantId), eq(inc.viaggioId, viaggioId), eq(inc.stato, "APPROVATO")));
    if (approvato) throw new ErroreApp(409, "Un collega ha appena approvato un incastro per questo viaggio: ricarica");
    await tx.update(inc).set({ stato: "SUPERATO" }).where(and(eq(inc.tenantId, ctx.tenantId), eq(inc.viaggioId, viaggioId), eq(inc.stato, "PROPOSTO")));
    const salvate: Riga[] = [];
    for (const { geometrie: _, ...x } of esito.incastri) {
      const valori = { ...x, stato: "PROPOSTO" as const, creatoIl: new Date() };
      const [s] = await tx.insert(inc).values({ ...valori, tenantId: ctx.tenantId, viaggioId })
        .onConflictDoUpdate({ target: [inc.viaggioId, inc.caricoId], set: valori, setWhere: and(eq(inc.tenantId, ctx.tenantId), eq(inc.stato, "SUPERATO")) }).returning();
      if (s) salvate.push(s);
    }
    return salvate;
  });
  return {
    ...comune, kmBase: Math.round(esito.base.km * 10) / 10, geometriaBase: esito.base.geometria, fonteBase: esito.base.fonte, approvato: false,
    incastri: righe.map((s) => dto(s, carichi.find((c) => c.id === s.caricoId)!, v, esito.incastri.find((x) => x.caricoId === s.caricoId)!.geometrie)),
    esclusi: esito.esclusi, nonCompetitivi: esito.nonCompetitivi,
  };
}

/** Unico punto in cui un incastro diventa operativo: richiede sempre l'azione di un operatore. */
export async function approvaIncastro(db: Db, ctx: Contesto, id: string): Promise<{ messaggio: string }> {
  return db.transaction(async (tx) => {
    const [r] = await tx.select({ v: viaggiAttivi, c: carichiDisponibili, m: mezzi }).from(inc)
      .innerJoin(viaggiAttivi, and(eq(viaggiAttivi.id, inc.viaggioId), eq(viaggiAttivi.tenantId, ctx.tenantId)))
      .innerJoin(carichiDisponibili, and(eq(carichiDisponibili.id, inc.caricoId), eq(carichiDisponibili.tenantId, ctx.tenantId)))
      .innerJoin(mezzi, and(eq(mezzi.id, viaggiAttivi.mezzoId), eq(mezzi.tenantId, ctx.tenantId)))
      .where(and(eq(inc.id, id), eq(inc.tenantId, ctx.tenantId)))
      // Il blocco su viaggio e carico mette in fila le approvazioni concorrenti.
      .for("update", { of: [viaggiAttivi, carichiDisponibili] });
    if (!r) throw nonTrovato("Incastro");
    const { v, c, m } = r;
    const [attuale] = await tx.select({ stato: inc.stato }).from(inc).where(and(eq(inc.id, id), eq(inc.tenantId, ctx.tenantId)));
    if (attuale?.stato !== "PROPOSTO" || c.stato !== "DISPONIBILE") throw new ErroreApp(409, "La proposta non è più valida: ricalcola gli incastri");
    if (c.ritiroAl < new Date()) throw new ErroreApp(409, "La finestra di ritiro è chiusa: ricalcola gli incastri");

    const messaggio = messaggioWhatsapp({
      viaggio: { targa: m.targa, scarico: v.scaricoLocalita, rientro: tappaRientro(v), disponibileDal: v.disponibileDal },
      carico: { ...c, ritiro: tappaRitiro(c), consegna: tappaConsegna(c) },
    });
    await tx.update(inc).set({ stato: "APPROVATO", decisoDa: ctx.utenteId, decisoIl: new Date(), messaggioWhatsapp: messaggio, avvisatoIl: null }).where(and(eq(inc.id, id), eq(inc.tenantId, ctx.tenantId)));
    await tx.update(carichiDisponibili).set({ stato: "ASSEGNATO" }).where(and(eq(carichiDisponibili.id, c.id), eq(carichiDisponibili.tenantId, ctx.tenantId)));
    for (const altra of [eq(inc.viaggioId, v.id), eq(inc.caricoId, c.id)]) {
      await tx.update(inc).set({ stato: "SUPERATO" }).where(and(eq(inc.tenantId, ctx.tenantId), altra, eq(inc.stato, "PROPOSTO"), ne(inc.id, id)));
    }
    return { messaggio };
  });
}

export async function scartaIncastro(db: Db, ctx: Contesto, id: string) {
  const r = await db.update(inc).set({ stato: "SCARTATO", decisoDa: ctx.utenteId, decisoIl: new Date() })
    .where(and(eq(inc.id, id), eq(inc.tenantId, ctx.tenantId), inArray(inc.stato, ["PROPOSTO", "SUPERATO"]))).returning({ id: inc.id });
  if (!r.length) throw new ErroreApp(409, "La proposta non è più valida: ricalcola gli incastri");
}

/** Rimedia a un'approvazione sbagliata: il carico torna disponibile e il rientro scoperto. */
export async function annullaApprovazione(db: Db, ctx: Contesto, id: string) {
  await db.transaction(async (tx) => {
    const [r] = await tx.update(inc).set({ stato: "SUPERATO", decisoDa: ctx.utenteId, decisoIl: new Date(), messaggioWhatsapp: null, avvisatoIl: null })
      .where(and(eq(inc.id, id), eq(inc.tenantId, ctx.tenantId), eq(inc.stato, "APPROVATO"))).returning({ caricoId: inc.caricoId });
    if (!r) throw new ErroreApp(409, "L'incastro non risulta approvato");
    await tx.update(carichiDisponibili).set({ stato: "DISPONIBILE" }).where(and(eq(carichiDisponibili.id, r.caricoId), eq(carichiDisponibili.tenantId, ctx.tenantId)));
  });
}

export async function segnaAvvisato(db: Db, ctx: Contesto, id: string) {
  const r = await db.update(inc).set({ avvisatoIl: new Date() }).where(and(eq(inc.id, id), eq(inc.tenantId, ctx.tenantId), eq(inc.stato, "APPROVATO"))).returning({ id: inc.id });
  if (!r.length) throw new ErroreApp(409, "L'incastro non risulta approvato");
}
