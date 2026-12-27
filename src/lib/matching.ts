/**
 * Motore di matching DETERMINISTICO. Nessun I/O diretto, nessun LLM: a parità di input l'output è identico.
 * Il calcolo dei percorsi arriva dall'esterno (`percorso`), così il motore è testabile in isolamento.
 */
import { distanzaLineaAriaKm, type Punto } from "./geo";

export type Allestimento = "CENTINATO" | "SCARRABILE" | "AGRICOLO" | "FRIGO";
export type FontePercorso = "OSRM" | "STIMA";
export type Percorso = { km: number; minuti: number; geometria: string; fonte: FontePercorso };

export type ViaggioMotore = {
  scarico: Punto; rientro: Punto; tipoAllestimento: Allestimento;
  /** Portata massima, o residua se il rientro è parziale. */
  portataTon: number;
  rientroVuoto: boolean; disponibileDal: Date; rientroEntro: Date | null; oreGuidaResidue: number;
};
export type CaricoMotore = {
  id: string; tipoAllestimento: Allestimento; pesoTon: number; ritiro: Punto; consegna: Punto;
  ritiroDal: Date; ritiroAl: Date; consegnaDal: Date; consegnaAl: Date; ricavoStimatoEur: number;
};
export type Motivo =
  | "ALLESTIMENTO" | "PORTATA" | "FINESTRA_RITIRO" | "FINESTRA_CONSEGNA" | "RIENTRO_TARDIVO"
  | "CRONOTACHIGRAFO" | "MARGINE_NON_POSITIVO";
export type Incastro = {
  caricoId: string; kmBase: number; kmConDeviazione: number; deviazioneKm: number; minutiExtra: number;
  /** Carico/scarico, attese in finestra e pause obbligatorie: tempo in più oltre alla guida. */
  minutiSoste: number; minutiGuida: number; kmVuotoEvitati: number; costoKmMit: number; costoExtraEur: number;
  ricavoStimatoEur: number; margineNettoEur: number; cronotachigrafo: "OK" | "AL_LIMITE"; fontePercorso: FontePercorso;
  arrivoRitiro: Date; arrivoConsegna: Date; arrivoRientro: Date; geometrie: string[];
};
export type Risultato = {
  base: Percorso; incastri: Incastro[]; esclusi: Partial<Record<Motivo, number>>;
  /** Carichi non calcolati perché non potevano comunque battere i primi tre. */
  nonCompetitivi: number;
};

export const MAX_PROPOSTE = 3;
const MINUTI_GUIDA_CONTINUA = 270; // Reg. CE 561/2006, art. 7
const MINUTI_PAUSA = 45;
const SOGLIA_LIMITE_MIN = 30;
/** Senza un orario di rientro dichiarato: oltre questo limite non è più il rientro di quel viaggio. */
const ORE_MASSIME_RIENTRO = 24;
/** Tolleranza per l'aggancio dei punti alla rete stradale e gli arrotondamenti. */
const TOLLERANZA_KM = 1;

const tondo = (n: number, cifre: number) => Math.round((n + Number.EPSILON) * 10 ** cifre) / 10 ** cifre;

/** Compatibilità stretta: un carico viaggia solo sull'allestimento richiesto. */
export const allestimentoCompatibile = (mezzo: Allestimento, richiesto: Allestimento) => mezzo === richiesto;

export async function trovaIncastri(p: {
  viaggio: ViaggioMotore; carichi: CaricoMotore[]; costoKmMit: number; minutiSosta: number; adesso: Date;
  percorso: (da: Punto, a: Punto) => Promise<Percorso>;
}): Promise<Risultato> {
  const { viaggio, costoKmMit } = p;
  const base = await p.percorso(viaggio.scarico, viaggio.rientro);
  const partenza = Math.max(viaggio.disponibileDal.getTime(), p.adesso.getTime());
  const limiteRientro = viaggio.rientroEntro?.getTime() ?? partenza + ORE_MASSIME_RIENTRO * 3_600_000;
  const esclusi: Risultato["esclusi"] = {};
  const escludi = (m: Motivo) => { esclusi[m] = (esclusi[m] ?? 0) + 1; };

  // 1. Filtri duri che non richiedono il percorso.
  const candidati: { carico: CaricoMotore; margineMassimo: number }[] = [];
  for (const carico of p.carichi) {
    if (!allestimentoCompatibile(viaggio.tipoAllestimento, carico.tipoAllestimento)) { escludi("ALLESTIMENTO"); continue; }
    if (carico.pesoTon > viaggio.portataTon) { escludi("PORTATA"); continue; }
    if (carico.ritiroAl.getTime() < partenza) { escludi("FINESTRA_RITIRO"); continue; }
    if (Math.max(carico.ritiroDal.getTime(), carico.consegnaDal.getTime()) > limiteRientro) { escludi("RIENTRO_TARDIVO"); continue; }
    // La strada non è mai più corta della linea d'aria: da qui il margine massimo raggiungibile.
    const kmMinimi =
      distanzaLineaAriaKm(viaggio.scarico, carico.ritiro) + distanzaLineaAriaKm(carico.ritiro, carico.consegna) +
      distanzaLineaAriaKm(carico.consegna, viaggio.rientro) - TOLLERANZA_KM;
    const margineMassimo = carico.ricavoStimatoEur - Math.max(0, kmMinimi - base.km) * costoKmMit;
    if (margineMassimo <= 0) { escludi("MARGINE_NON_POSITIVO"); continue; }
    candidati.push({ carico, margineMassimo });
  }
  candidati.sort((a, b) => b.margineMassimo - a.margineMassimo || a.carico.id.localeCompare(b.carico.id));

  // 2. Percorsi reali solo finché un candidato può ancora entrare nei primi tre.
  const migliori: Incastro[] = [];
  let nonCompetitivi = 0;
  for (const [i, { carico, margineMassimo }] of candidati.entries()) {
    const terzo = migliori[MAX_PROPOSTE - 1];
    if (terzo && terzo.margineNettoEur > margineMassimo) { nonCompetitivi = candidati.length - i; break; }
    const tratte = await Promise.all([
      p.percorso(viaggio.scarico, carico.ritiro),
      p.percorso(carico.ritiro, carico.consegna),
      p.percorso(carico.consegna, viaggio.rientro),
    ]);
    const esito = valuta(viaggio, carico, base, tratte, { costoKmMit, minutiSosta: p.minutiSosta, partenza, limiteRientro });
    if (typeof esito === "string") { escludi(esito); continue; }
    migliori.push(esito);
    migliori.sort((a, b) => b.margineNettoEur - a.margineNettoEur || a.deviazioneKm - b.deviazioneKm || a.caricoId.localeCompare(b.caricoId));
    migliori.length = Math.min(migliori.length, MAX_PROPOSTE);
  }
  return { base, incastri: migliori, esclusi, nonCompetitivi };
}

function valuta(
  viaggio: ViaggioMotore, carico: CaricoMotore, base: Percorso, tratte: [Percorso, Percorso, Percorso],
  o: { costoKmMit: number; minutiSosta: number; partenza: number; limiteRientro: number },
): Incastro | Motivo {
  const [versoRitiro, aCarico, versoCasa] = tratte;
  const minutiGuida = versoRitiro.minuti + aCarico.minuti + versoCasa.minuti;
  const residuo = viaggio.oreGuidaResidue * 60 - minutiGuida;
  if (residuo < 0) return "CRONOTACHIGRAFO";

  let ora = o.partenza, guidaContinua = 0;
  const guida = (minuti: number) => {
    let resto = minuti;
    while (guidaContinua + resto > MINUTI_GUIDA_CONTINUA) {
      const tratto = MINUTI_GUIDA_CONTINUA - guidaContinua;
      ora += (tratto + MINUTI_PAUSA) * 60_000;
      resto -= tratto;
      guidaContinua = 0;
    }
    ora += resto * 60_000;
    guidaContinua += resto;
  };
  const sosta = (apertura: Date) => { ora = Math.max(ora, apertura.getTime()) + o.minutiSosta * 60_000; };

  guida(versoRitiro.minuti);
  const arrivoRitiro = ora;
  if (arrivoRitiro > carico.ritiroAl.getTime()) return "FINESTRA_RITIRO";
  sosta(carico.ritiroDal);
  guida(aCarico.minuti);
  const arrivoConsegna = ora;
  if (arrivoConsegna > carico.consegnaAl.getTime()) return "FINESTRA_CONSEGNA";
  sosta(carico.consegnaDal);
  guida(versoCasa.minuti);
  if (ora > o.limiteRientro) return "RIENTRO_TARDIVO";

  const kmBase = tondo(base.km, 1);
  const kmConDeviazione = tondo(versoRitiro.km + aCarico.km + versoCasa.km, 1);
  const deviazioneKm = tondo(kmConDeviazione - kmBase, 1);
  // Il percorso base è il più veloce, non il più corto: la deviazione può risultare negativa. Non è un guadagno,
  // quindi il costo extra non scende sotto zero e il margine non supera mai il ricavo.
  const costoExtraEur = tondo(Math.max(0, deviazioneKm) * o.costoKmMit, 2);
  const margineNettoEur = tondo(carico.ricavoStimatoEur - costoExtraEur, 2);
  if (margineNettoEur <= 0) return "MARGINE_NON_POSITIVO";

  return {
    caricoId: carico.id, kmBase, kmConDeviazione, deviazioneKm,
    minutiExtra: Math.round(minutiGuida - base.minuti),
    minutiSoste: Math.round((ora - o.partenza) / 60_000 - minutiGuida),
    minutiGuida: Math.round(minutiGuida),
    // Km a vuoto del rientro originale meno quelli che restano a vuoto (verso ritiro e dopo consegna).
    kmVuotoEvitati: viaggio.rientroVuoto ? tondo(Math.max(0, base.km - versoRitiro.km - versoCasa.km), 1) : 0,
    costoKmMit: o.costoKmMit, costoExtraEur, ricavoStimatoEur: carico.ricavoStimatoEur, margineNettoEur,
    cronotachigrafo: residuo < SOGLIA_LIMITE_MIN ? "AL_LIMITE" : "OK",
    fontePercorso: [base, ...tratte].every((t) => t.fonte === "OSRM") ? "OSRM" : "STIMA",
    arrivoRitiro: new Date(arrivoRitiro), arrivoConsegna: new Date(arrivoConsegna), arrivoRientro: new Date(ora),
    geometrie: tratte.map((t) => t.geometria),
  };
}
