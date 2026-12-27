/** Scenario di SIMULAZIONE: CAP e distanze reali, tutto il resto (targhe, carichi, clienti, ricavi) è inventato. */
import { COSTO_KM_MOTRICE } from "./costi-mit";
import type { Allestimento } from "./tipi";

type Mezzo = [targa: string, tipo: Allestimento, portata: number, costoKm: number | null];
export const MEZZI: Mezzo[] = [
  ["SIM001", "CENTINATO", 27, null], ["SIM002", "CENTINATO", 27, null], ["SIM003", "CENTINATO", 12, COSTO_KM_MOTRICE],
  ["SIM004", "SCARRABILE", 14, COSTO_KM_MOTRICE], ["SIM005", "SCARRABILE", 26, null], ["SIM006", "AGRICOLO", 28, null],
  ["SIM007", "AGRICOLO", 28, null], ["SIM008", "CENTINATO", 27, null],
];

type Posto = [cap: string, localita: string];
const POGGIO: Posto = ["46025", "Poggio Rusco"], OSTIGLIA: Posto = ["46035", "Ostiglia"], MIRANDOLA: Posto = ["41037", "Mirandola"];
const SERMIDE: Posto = ["46028", "Sermide"], MODENA: Posto = ["41121", "Modena"], BOLOGNA: Posto = ["40121", "Bologna"];
const VERONA: Posto = ["37135", "Verona"], MANTOVA: Posto = ["46100", "Mantova"], FERRARA: Posto = ["44121", "Ferrara"];
const ROVIGO: Posto = ["45100", "Rovigo"], LEGNAGO: Posto = ["37045", "Legnago"], CARPI: Posto = ["41012", "Carpi"];
const SUZZARA: Posto = ["46029", "Suzzara"], NOGARA: Posto = ["37054", "Nogara"], FINALE: Posto = ["41034", "Finale Emilia"];
const QUISTELLO: Posto = ["46026", "Quistello"], PADOVA: Posto = ["35121", "Padova"];

type Viaggio = { mezzo: number; da: Posto; a: Posto; ora: number; entro: number; guida: number; residua?: number; pieno?: true;
  /** Giorni feriali dal prossimo. */ giorno?: number; /** Guidato dall'autista dimostrativo. */ dimostrativo?: true };
export const VIAGGI: Viaggio[] = [
  { mezzo: 0, da: BOLOGNA, a: POGGIO, ora: 10, entro: 19, guida: 5.5, dimostrativo: true },
  { mezzo: 1, da: VERONA, a: OSTIGLIA, ora: 9, entro: 18, guida: 6 },
  { mezzo: 2, da: MODENA, a: MIRANDOLA, ora: 11, entro: 19, guida: 4, residua: 5 },
  { mezzo: 3, da: MANTOVA, a: POGGIO, ora: 8, entro: 17, guida: 6 },
  { mezzo: 4, da: FERRARA, a: SERMIDE, ora: 10, entro: 18, guida: 5 },
  { mezzo: 5, da: ROVIGO, a: POGGIO, ora: 9, entro: 18, guida: 5 },
  { mezzo: 6, da: LEGNAGO, a: OSTIGLIA, ora: 14, entro: 20, guida: 3, residua: 12 },
  { mezzo: 7, da: PADOVA, a: OSTIGLIA, ora: 13, entro: 21, guida: 2.2 },
  { mezzo: 0, da: VERONA, a: POGGIO, ora: 9, entro: 18, guida: 6, giorno: 1, dimostrativo: true },
  { mezzo: 0, da: MODENA, a: POGGIO, ora: 10, entro: 18, guida: 6, giorno: 2, dimostrativo: true },
  { mezzo: 0, da: FERRARA, a: POGGIO, ora: 11, entro: 16, guida: 5, giorno: -3, pieno: true, dimostrativo: true },
  { mezzo: 0, da: MANTOVA, a: POGGIO, ora: 9, entro: 14, guida: 5, giorno: -5, pieno: true, dimostrativo: true },
];

type Carico = { cosa: string; tipo: Allestimento; ton: number; da: Posto; r: [number, number]; a: Posto; c: [number, number]; eur: number; giorno?: number };
export const CARICHI: Carico[] = [
  { cosa: "Bancali ceramica", tipo: "CENTINATO", ton: 22, da: MODENA, r: [11, 15], a: MANTOVA, c: [13, 18], eur: 340 },
  { cosa: "Imballaggi in cartone", tipo: "CENTINATO", ton: 9, da: BOLOGNA, r: [10, 13], a: MIRANDOLA, c: [12, 17], eur: 260 },
  { cosa: "Componenti biomedicali", tipo: "CENTINATO", ton: 4.5, da: MODENA, r: [11, 14], a: FINALE, c: [13, 17], eur: 150 },
  { cosa: "Mangime in sacchi", tipo: "CENTINATO", ton: 24, da: VERONA, r: [8, 12], a: NOGARA, c: [10, 16], eur: 210 },
  { cosa: "Profilati in alluminio", tipo: "CENTINATO", ton: 14, da: VERONA, r: [9, 14], a: SUZZARA, c: [11, 18], eur: 330 },
  { cosa: "Arredi per ufficio", tipo: "CENTINATO", ton: 6, da: CARPI, r: [12, 16], a: QUISTELLO, c: [13, 18], eur: 185 },
  { cosa: "Bobine di carta", tipo: "CENTINATO", ton: 25, da: FERRARA, r: [12, 16], a: LEGNAGO, c: [14, 18], eur: 390 },
  { cosa: "Collettame misto", tipo: "CENTINATO", ton: 11, da: PADOVA, r: [13, 17], a: ROVIGO, c: [14, 19], eur: 175 },
  { cosa: "Macchinario fuori portata", tipo: "CENTINATO", ton: 29, da: BOLOGNA, r: [10, 15], a: POGGIO, c: [12, 18], eur: 520 },
  { cosa: "Cassone rottame ferroso", tipo: "SCARRABILE", ton: 12, da: MANTOVA, r: [8, 12], a: SUZZARA, c: [9, 15], eur: 190 },
  { cosa: "Cassone inerti", tipo: "SCARRABILE", ton: 13.5, da: SUZZARA, r: [9, 13], a: MIRANDOLA, c: [10, 16], eur: 240 },
  { cosa: "Cassone legno da recupero", tipo: "SCARRABILE", ton: 18, da: FERRARA, r: [10, 14], a: FINALE, c: [11, 17], eur: 230 },
  { cosa: "Cassone cartone pressato", tipo: "SCARRABILE", ton: 10, da: FINALE, r: [11, 15], a: OSTIGLIA, c: [12, 17], eur: 205 },
  { cosa: "Mais granella", tipo: "AGRICOLO", ton: 27, da: ROVIGO, r: [9, 13], a: MIRANDOLA, c: [11, 17], eur: 360 },
  { cosa: "Soia sfusa", tipo: "AGRICOLO", ton: 11, da: LEGNAGO, r: [14, 17], a: OSTIGLIA, c: [15, 19], eur: 170 },
  { cosa: "Frumento tenero", tipo: "AGRICOLO", ton: 26, da: LEGNAGO, r: [10, 15], a: SERMIDE, c: [12, 17], eur: 310 },
  { cosa: "Barbabietole", tipo: "AGRICOLO", ton: 28, da: SERMIDE, r: [11, 15], a: NOGARA, c: [12, 17], eur: 220 },
  { cosa: "Farina in sacchi", tipo: "CENTINATO", ton: 23, da: VERONA, r: [8, 12], a: MIRANDOLA, c: [10, 16], eur: 290, giorno: 1 },
  { cosa: "Vetro per edilizia", tipo: "CENTINATO", ton: 16, da: MANTOVA, r: [10, 14], a: MODENA, c: [12, 17], eur: 255, giorno: 1 },
  { cosa: "Piastrelle su bancali", tipo: "CENTINATO", ton: 25, da: MODENA, r: [9, 13], a: OSTIGLIA, c: [11, 16], eur: 240, giorno: 2 },
  { cosa: "Rotoli di carta", tipo: "CENTINATO", ton: 18, da: CARPI, r: [10, 14], a: MANTOVA, c: [12, 17], eur: 265, giorno: 2 },
];
