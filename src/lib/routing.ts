import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { cachePercorsi } from "@/db/schema";
import { codificaPolyline, distanzaLineaAriaKm, type Punto } from "./geo";
import type { Percorso } from "./matching";

const TIMEOUT_MS = 8_000;
const PAUSA_DOPO_ERRORE_MS = 60_000;
const FATTORE_STRADA = 1.3; // strada / linea d'aria, usato solo nella stima di riserva
const KMH_STIMA = 60;
const HOST_DEMO = "router.project-osrm.org"; // policy: massimo 1 richiesta al secondo

let sospesoFino = 0;
let codaDemo: Promise<unknown> = Promise.resolve();
const inCorso = new Map<string, Promise<Percorso>>();

const chiave = (p: Punto) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
/** OSRM usa il profilo auto: i tempi vanno allungati per un mezzo pesante. */
function fattoreCamion() {
  const f = Number(process.env.FATTORE_TEMPO_CAMION ?? 1.25);
  return Number.isFinite(f) && f >= 1 ? f : 1.25;
}
const correggi = (p: Percorso): Percorso => ({ ...p, minuti: p.minuti * fattoreCamion() });

/** Cache su DB, poi OSRM, poi stima dichiarata. La stima non entra mai in cache. */
export function calcolaPercorso(db: Db, da: Punto, a: Punto): Promise<Percorso> {
  const k = `${chiave(da)}>${chiave(a)}`;
  let attesa = inCorso.get(k);
  if (!attesa) {
    attesa = risolvi(db, da, a).finally(() => inCorso.delete(k));
    inCorso.set(k, attesa);
  }
  return attesa;
}

async function risolvi(db: Db, da: Punto, a: Punto): Promise<Percorso> {
  const kDa = chiave(da), kA = chiave(a);
  if (kDa === kA) return { km: 0, minuti: 0, geometria: codificaPolyline([da]), fonte: "OSRM" };
  const [riga] = await db.select().from(cachePercorsi).where(and(eq(cachePercorsi.da, kDa), eq(cachePercorsi.a, kA)));
  if (riga) return correggi({ km: riga.km, minuti: riga.minuti, geometria: riga.geometria, fonte: "OSRM" });

  const url = process.env.OSRM_URL;
  if (url && Date.now() >= sospesoFino) {
    try {
      const p = await chiediOsrm(url, da, a);
      await db.insert(cachePercorsi).values({ da: kDa, a: kA, km: p.km, minuti: p.minuti, geometria: p.geometria }).onConflictDoNothing();
      return correggi(p);
    } catch (e) {
      sospesoFino = Date.now() + PAUSA_DOPO_ERRORE_MS;
      console.warn("OSRM non disponibile, uso la stima per 60s:", e instanceof Error ? e.message : e);
    }
  }
  return stima(da, a);
}

export function stima(da: Punto, a: Punto): Percorso {
  const km = distanzaLineaAriaKm(da, a) * FATTORE_STRADA;
  return { km, minuti: (km / KMH_STIMA) * 60, geometria: codificaPolyline([da, a]), fonte: "STIMA" };
}

export async function chiediOsrm(base: string, da: Punto, a: Punto): Promise<Percorso> {
  const url = new URL(`/route/v1/driving/${da.lon},${da.lat};${a.lon},${a.lat}`, base);
  url.search = "overview=simplified&geometries=polyline";
  const chiama = async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "rientri-app/0.1" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const dati = (await r.json()) as { code: string; routes?: { distance: number; duration: number; geometry: string }[] };
    const via = dati.routes?.[0];
    if (dati.code !== "Ok" || !via) throw new Error(`risposta ${dati.code}`);
    return { km: via.distance / 1000, minuti: via.duration / 60, geometria: via.geometry, fonte: "OSRM" } satisfies Percorso;
  };
  if (url.host !== HOST_DEMO) return chiama();
  const turno = codaDemo.then(chiama);
  codaDemo = turno.catch(() => {}).then(() => new Promise((ok) => setTimeout(ok, 1_000)));
  return turno;
}
