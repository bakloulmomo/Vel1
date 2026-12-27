import Papa from "papaparse";
import { readSheet } from "read-excel-file/node";
import { leggiData } from "./date";
import { ErroreApp } from "./errori";
import { capDaLocalita, trovaLuogo, type Luogo } from "./luoghi";
import { ALLESTIMENTI, type Allestimento } from "./tipi";

export type TipoImport = "VIAGGI" | "CARICHI";
export type Riga = Record<string, unknown>;
export const MAX_BYTE = 5 * 1024 * 1024;
export const MAX_RIGHE = 2_000;

export const COLONNE = {
  VIAGGI: ["riferimento", "targa", "tipo_allestimento", "portata_max_ton", "cap_scarico", "localita_scarico", "cap_rientro", "localita_rientro", "disponibile_dal", "rientro_entro", "ore_guida_residue", "copertura", "portata_residua_ton", "email_autista"],
  CARICHI: ["riferimento", "descrizione", "cliente", "tipo_allestimento", "peso_ton", "cap_ritiro", "localita_ritiro", "indirizzo_ritiro", "ritiro_dal", "ritiro_al", "cap_consegna", "localita_consegna", "indirizzo_consegna", "consegna_dal", "consegna_al", "ricavo_stimato_eur", "visibilita"],
} as const;
const OBBLIGATORIE = {
  VIAGGI: ["riferimento", "targa", "cap_scarico", "cap_rientro", "disponibile_dal", "ore_guida_residue", "copertura"],
  CARICHI: ["riferimento", "descrizione", "tipo_allestimento", "peso_ton", "cap_ritiro", "ritiro_dal", "ritiro_al", "cap_consegna", "consegna_dal", "consegna_al", "ricavo_stimato_eur"],
} as const;
const ESEMPIO = {
  VIAGGI: ["V-001", "AB123CD", "CENTINATO", "27", "40121", "Bologna", "46025", "Poggio Rusco", "15/01/2027 10:00", "15/01/2027 19:00", "5,5", "VUOTO", "", ""],
  CARICHI: ["C-001", "Bancali laterizi", "Cliente Esempio", "CENTINATO", "18,5", "41037", "Mirandola", "Via Esempio 1", "15/01/2027 11:00", "15/01/2027 15:00", "46035", "Ostiglia", "Via Prova 2", "15/01/2027 13:00", "15/01/2027 18:00", "280,00", "PRIVATO"],
} as const;

/** CSV con separatore ";" e BOM: Excel italiano lo apre direttamente. */
export const modelloCsv = (t: TipoImport) => `\uFEFF${COLONNE[t].join(";")}\r\n${ESEMPIO[t].join(";")}\r\n`;

const intestazione = (s: unknown) =>
  String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/** Il file resta in memoria per la sola durata della richiesta. */
export async function leggiFile(tipo: TipoImport, nome: string, contenuto: Buffer): Promise<{ riga: number; valori: Riga }[]> {
  if (contenuto.length > MAX_BYTE) throw new ErroreApp(413, "File troppo grande (massimo 5 MB)");
  const estensione = nome.toLowerCase().split(".").pop();
  let tabella: unknown[][];
  if (estensione === "xlsx") {
    try { tabella = await readSheet(contenuto); } catch { throw new ErroreApp(400, "File Excel illeggibile o danneggiato"); }
  } else if (estensione === "csv") {
    let testo: string;
    try { testo = new TextDecoder("utf-8", { fatal: true }).decode(contenuto); } catch { testo = new TextDecoder("windows-1252").decode(contenuto); }
    tabella = Papa.parse<string[]>(testo.replace(/^\uFEFF/, ""), { delimitersToGuess: [";", ",", "\t"] }).data;
  } else throw new ErroreApp(400, "Formato non supportato: usa .csv o .xlsx (i vecchi .xls vanno salvati come .xlsx)");

  const testate = (tabella[0] ?? []).map(intestazione);
  const mancanti = OBBLIGATORIE[tipo].filter((c) => !testate.includes(c));
  if (mancanti.length) throw new ErroreApp(400, `Colonne mancanti: ${mancanti.join(", ")}. Scarica il modello per il formato corretto.`);
  const righe = tabella.slice(1)
    .map((celle, i) => ({ riga: i + 2, valori: Object.fromEntries(testate.map((t, j) => [t, celle[j]])) as Riga }))
    .filter((r) => Object.values(r.valori).some((v) => String(v ?? "").trim() !== ""));
  if (righe.length > MAX_RIGHE) throw new ErroreApp(400, `Troppe righe: massimo ${MAX_RIGHE} per file`);
  if (!righe.length) throw new ErroreApp(400, "Il file non contiene righe di dati");
  return righe;
}

export class RigaNonValida extends Error {}
const no = (m: string): never => { throw new RigaNonValida(m); };

const testo = (r: Riga, c: string, max = 200) => {
  const s = String(r[c] ?? "").trim();
  return s.length > max ? no(`${c}: massimo ${max} caratteri`) : s;
};
const richiesto = (r: Riga, c: string) => testo(r, c) || no(`${c} mancante`);

/** "1.234,50", "1234.5", "18,5". Un punto seguito da tre cifre è separatore delle migliaia. */
export function leggiNumero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v ?? "").trim().replace(/[€\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
function numero(r: Riga, c: string, min: number, max: number) {
  const n = leggiNumero(r[c]);
  if (n === null) return no(`${c} mancante o non numerico`);
  return n < min || n > max ? no(`${c} fuori intervallo (${min}–${max})`) : n;
}
const data = (r: Riga, c: string) => leggiData(r[c]) ?? no(`${c}: data non valida (usa gg/mm/aaaa hh:mm)`);
function scelta<T extends string>(r: Riga, c: string, valori: readonly T[], predefinito?: T): T {
  const s = testo(r, c).toUpperCase().replace(/\s+/g, "_");
  if (!s && predefinito) return predefinito;
  return valori.find((v) => v === s) ?? no(`${c}: valori ammessi ${valori.join(", ")}`);
}
function luogo(r: Riga, tipo: string): Luogo {
  const nome = testo(r, `localita_${tipo}`);
  const cap = testo(r, `cap_${tipo}`) || capDaLocalita(nome) || no(nome ? `località "${nome}" non trovata o presente in più province: indica il CAP` : `cap_${tipo} mancante`);
  return trovaLuogo(cap, nome) ?? no(`cap_${tipo} ${/^\d{1,5}$/.test(cap) ? cap : ""} non riconosciuto`);
}
/** `Luogo` -> colonne con prefisso, come nello schema. */
function colonneLuogo<P extends string>(p: P, l: Luogo) {
  return { [`${p}Cap`]: l.cap, [`${p}Localita`]: l.localita, [`${p}Lat`]: l.lat, [`${p}Lon`]: l.lon } as
    Record<`${P}Cap` | `${P}Localita`, string> & Record<`${P}Lat` | `${P}Lon`, number>;
}

/** Usata sia dall'import sia dal modulo manuale/AI: una sola validazione. */
export function leggiCarico(r: Riga) {
  const ritiroDal = data(r, "ritiro_dal"), ritiroAl = data(r, "ritiro_al");
  const consegnaDal = data(r, "consegna_dal"), consegnaAl = data(r, "consegna_al");
  if (ritiroDal > ritiroAl) no("ritiro_al precede ritiro_dal");
  if (consegnaDal > consegnaAl) no("consegna_al precede consegna_dal");
  if (consegnaAl < ritiroDal) no("la consegna termina prima del ritiro");
  return {
    riferimento: richiesto(r, "riferimento"), descrizione: richiesto(r, "descrizione"), cliente: testo(r, "cliente") || null,
    tipoAllestimento: scelta<Allestimento>(r, "tipo_allestimento", ALLESTIMENTI), pesoTon: numero(r, "peso_ton", 0.01, 60),
    ...colonneLuogo("ritiro", luogo(r, "ritiro")), ritiroIndirizzo: testo(r, "indirizzo_ritiro") || null, ritiroDal, ritiroAl,
    ...colonneLuogo("consegna", luogo(r, "consegna")), consegnaIndirizzo: testo(r, "indirizzo_consegna") || null, consegnaDal, consegnaAl,
    ricavoStimatoEur: Math.round(numero(r, "ricavo_stimato_eur", 0.01, 100_000) * 100) / 100,
    visibilita: scelta(r, "visibilita", ["PRIVATO", "POOL_LOCALE"] as const, "PRIVATO"),
  };
}

export function leggiViaggio(r: Riga) {
  const copertura = scelta(r, "copertura", ["VUOTO", "PARZIALE", "PIENO"] as const);
  const disponibileDal = data(r, "disponibile_dal");
  const rientroEntro = testo(r, "rientro_entro") ? data(r, "rientro_entro") : null;
  if (rientroEntro && rientroEntro < disponibileDal) no("rientro_entro precede disponibile_dal");
  return {
    targa: richiesto(r, "targa").toUpperCase().replace(/[\s-]/g, ""),
    emailAutista: testo(r, "email_autista").toLowerCase() || null,
    /** Letti solo se la targa è nuova. */
    nuovoMezzo: () => ({ tipoAllestimento: scelta<Allestimento>(r, "tipo_allestimento", ALLESTIMENTI), portataMaxTon: numero(r, "portata_max_ton", 0.1, 60) }),
    viaggio: {
      riferimento: richiesto(r, "riferimento"), ...colonneLuogo("scarico", luogo(r, "scarico")), ...colonneLuogo("rientro", luogo(r, "rientro")),
      disponibileDal, rientroEntro, oreGuidaResidue: numero(r, "ore_guida_residue", 0, 10), copertura,
      portataResiduaTon: copertura === "PARZIALE" ? numero(r, "portata_residua_ton", 0.1, 60) : null,
    },
  };
}
