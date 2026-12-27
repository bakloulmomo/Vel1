import { describe, expect, it } from "vitest";
import type { Punto } from "@/lib/geo";
import { trovaIncastri, type CaricoMotore, type Percorso, type ViaggioMotore } from "@/lib/matching";
import { stima } from "@/lib/routing";

const h = (ore: number) => new Date(Date.UTC(2027, 0, 11, 0, Math.round(ore * 60)));
// Punti su un meridiano: 0.09° di latitudine ≈ 10 km in linea d'aria.
const p = (decineKm: number): Punto => ({ lat: 45 + decineKm * 0.09, lon: 11 });
/** Strada finta: 11 km ogni 10 in linea d'aria, 60 km/h. */
const strada = async (a: Punto, b: Punto): Promise<Percorso> => {
  const km = (Math.abs(a.lat - b.lat) / 0.09) * 11 + (Math.abs(a.lon - b.lon) / 0.09) * 11;
  return { km, minuti: km, geometria: "", fonte: "OSRM" };
};
const viaggio: ViaggioMotore = { scarico: p(10), rientro: p(0), tipoAllestimento: "CENTINATO", portataTon: 27, rientroVuoto: true, disponibileDal: h(8), rientroEntro: null, oreGuidaResidue: 9 };
const carico = (id: string, x: Partial<CaricoMotore> = {}): CaricoMotore => ({
  id, tipoAllestimento: "CENTINATO", pesoTon: 20, ritiro: p(8), consegna: p(2), ritiroDal: h(8), ritiroAl: h(20), consegnaDal: h(8), consegnaAl: h(23), ricavoStimatoEur: 200, ...x,
});
const cerca = (carichi: CaricoMotore[], v: Partial<ViaggioMotore> = {}, percorso = strada) =>
  trovaIncastri({ viaggio: { ...viaggio, ...v }, carichi, costoKmMit: 2, minutiSosta: 30, adesso: h(0), percorso });

describe("formule", () => {
  it("deviazione, costo, margine e km a vuoto evitati", async () => {
    // base 110 km; ritiro oltre lo scarico: 11 + 99 + 22 = 132
    const { incastri: [i] } = await cerca([carico("a", { ritiro: p(11), consegna: p(2) })]);
    expect(i).toMatchObject({ kmBase: 110, kmConDeviazione: 132, deviazioneKm: 22, minutiExtra: 22, costoExtraEur: 44, margineNettoEur: 156, kmVuotoEvitati: 77, minutiSoste: 60, cronotachigrafo: "OK" });
  });
  it("una deviazione negativa non gonfia il margine oltre il ricavo", async () => {
    const autostrada = async (a: Punto, b: Punto) => { const t = await strada(a, b); return a === viaggio.scarico && b === viaggio.rientro ? { ...t, km: t.km + 30 } : t; };
    expect((await cerca([carico("a")], {}, autostrada)).incastri[0]).toMatchObject({ deviazioneKm: -30, costoExtraEur: 0, margineNettoEur: 200 });
  });
  it("un rientro parziale non conta come km a vuoto evitati", async () => {
    expect((await cerca([carico("a")], { rientroVuoto: false })).incastri[0]!.kmVuotoEvitati).toBe(0);
  });
  it("una sola tratta stimata rende stimato tutto l'incastro", async () => {
    const misto = async (a: Punto, b: Punto) => (a.lat === p(8).lat ? stima(a, b) : strada(a, b));
    expect((await cerca([carico("a")], {}, misto)).incastri[0]!.fontePercorso).toBe("STIMA");
  });
});

describe("filtri duri", () => {
  it.each([
    ["ALLESTIMENTO", { tipoAllestimento: "FRIGO" }, {}], ["PORTATA", { pesoTon: 27.01 }, {}],
    ["FINESTRA_RITIRO", { ritiroDal: h(5), ritiroAl: h(7.9) }, {}], ["FINESTRA_RITIRO", { ritiroAl: h(8.2) }, {}],
    ["FINESTRA_CONSEGNA", { consegnaAl: h(9) }, {}], ["RIENTRO_TARDIVO", {}, { rientroEntro: h(10) }],
    ["CRONOTACHIGRAFO", {}, { oreGuidaResidue: 1.8 }], ["MARGINE_NON_POSITIVO", { ritiro: p(30), ricavoStimatoEur: 100 }, {}],
  ] as [string, Partial<CaricoMotore>, Partial<ViaggioMotore>][])("%s", async (motivo, c, v) => {
    const r = await cerca([carico("a", c)], v);
    expect(r.incastri).toHaveLength(0);
    expect(r.esclusi).toEqual({ [motivo]: 1 });
  });
  it("accetta peso e ore esattamente al limite, segnalando il cronotachigrafo", async () => {
    const { incastri: [i] } = await cerca([carico("a", { pesoTon: 27 })], { oreGuidaResidue: 2 });
    expect(i!.cronotachigrafo).toBe("AL_LIMITE");
  });
  it("senza orario di rientro non attende un carico dei giorni successivi", async () => {
    const lontano = carico("a", { ritiroDal: h(80), ritiroAl: h(84), consegnaDal: h(80), consegnaAl: h(90) });
    expect((await cerca([lontano])).esclusi).toEqual({ RIENTRO_TARDIVO: 1 });
  });
  it("aspetta l'apertura della finestra", async () => {
    const { incastri: [i] } = await cerca([carico("a", { ritiroDal: h(12) })]);
    expect(i!.arrivoRitiro).toEqual(h(8 + 22 / 60));
    expect(i!.arrivoConsegna).toEqual(h(12.5 + 66 / 60));
  });
  it("inserisce 45 minuti di pausa oltre 4 ore e mezza di guida", async () => {
    const { incastri: [i] } = await cerca([carico("a", { ricavoStimatoEur: 900, ritiro: p(20), consegna: p(2) })]);
    expect(i!.minutiGuida).toBe(330);
    expect(i!.minutiSoste).toBe(60 + 45);
  });
  it("non propone ritiri già passati anche se il viaggio era libero prima", async () => {
    const r = await trovaIncastri({ viaggio, carichi: [carico("a", { ritiroAl: h(9) })], costoKmMit: 2, minutiSosta: 30, adesso: h(10), percorso: strada });
    expect(r.esclusi).toEqual({ FINESTRA_RITIRO: 1 });
  });
});

describe("classifica", () => {
  it("al massimo tre, per margine netto, indipendentemente dall'ordine di arrivo", async () => {
    const carichi = [100, 400, 250, 300, 180].map((e, n) => carico(`c${n}`, { ricavoStimatoEur: e }));
    const attesi = ["c1", "c3", "c2"];
    expect((await cerca(carichi)).incastri.map((i) => i.caricoId)).toEqual(attesi);
    expect((await cerca([...carichi].reverse())).incastri.map((i) => i.caricoId)).toEqual(attesi);
  });
  it("saltare i non competitivi non cambia mai il risultato (400 carichi casuali, 40 scenari)", async () => {
    let seme = 7;
    const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
    let saltati = 0;
    for (let s = 0; s < 40; s++) {
      const carichi = Array.from({ length: 10 }, (_, n) => carico(`c${n}`, { ritiro: { lat: 44.8 + caso(), lon: 11 + caso() }, consegna: { lat: 44.8 + caso(), lon: 11 + caso() }, ricavoStimatoEur: Math.round(150 + caso() * 500) }));
      const r = await cerca(carichi);
      saltati += r.nonCompetitivi;
      const singoli = (await Promise.all(carichi.map((c) => cerca([c])))).flatMap((x) => x.incastri).sort((a, b) => b.margineNettoEur - a.margineNettoEur).slice(0, 3);
      expect(r.incastri.map((i) => i.margineNettoEur)).toEqual(singoli.map((i) => i.margineNettoEur));
    }
    expect(saltati).toBeGreaterThan(0);
  });
});
