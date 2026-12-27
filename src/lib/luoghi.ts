import archivio from "@/data/cap-italia.json";

type Voce = [localita: string, provincia: string, lat: number, lon: number];
export type Luogo = { cap: string; localita: string; lat: number; lon: number };
const CAP = archivio as unknown as Record<string, Voce[]>;

const PROVINCE_CAPOLUOGO = new Map(Object.entries({ MN: "mantova", VR: "verona", MO: "modena", BO: "bologna", FE: "ferrara", RO: "rovigo", PD: "padova", RE: "reggio nell emilia" }));
const normale = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** CAP + località facoltativa -> coordinate del centro abitato (non dell'indirizzo). */
export function trovaLuogo(capGrezzo: string, localita?: string | null): Luogo | null {
  const cap = capGrezzo.trim().padStart(5, "0"); // Excel toglie gli zeri iniziali
  const voci = CAP[cap];
  if (!voci?.length) return null;
  const nome = localita?.trim();
  const esatta = nome ? voci.find((v) => normale(v[0]) === normale(nome)) : undefined;
  const scelta = esatta ?? voci.find((v) => normale(v[0]) === PROVINCE_CAPOLUOGO.get(v[1])) ?? (voci.length === 1 ? voci[0] : undefined);
  if (scelta) return { cap, localita: nome || scelta[0], lat: scelta[2], lon: scelta[3] };
  const media = (i: 2 | 3) => Math.round((voci.reduce((s, v) => s + v[i], 0) / voci.length) * 1e4) / 1e4;
  return { cap, localita: nome || voci[0]![0], lat: media(2), lon: media(3) };
}

type Trovato = { cap: string; localita: string; provincia: string; chiave: string };
let indice: Trovato[] | undefined;
/** Una voce per località e provincia: le città con molti CAP compaiono una volta sola, con il primo. */
function elenco() {
  if (indice) return indice;
  const visti = new Map<string, Trovato>();
  for (const cap of Object.keys(CAP).sort()) for (const [localita, provincia] of CAP[cap]!) {
    const chiave = normale(localita);
    if (!visti.has(`${chiave}|${provincia}`)) visti.set(`${chiave}|${provincia}`, { cap, localita, provincia, chiave });
  }
  return (indice = [...visti.values()]);
}

/** Dal solo nome al CAP; null se lo stesso nome esiste in più province. */
export function capDaLocalita(localita: string): string | null {
  const cercata = normale(localita);
  const trovati = cercata ? elenco().filter((v) => v.chiave === cercata) : [];
  return trovati.length === 1 ? trovati[0]!.cap : null;
}

/** Suggerimenti mentre si scrive: nome o CAP. */
export function cercaLuoghi(testo: string) {
  const q = normale(testo);
  if (q.length < 2) return [];
  if (/^\d+$/.test(q)) return elenco().filter((v) => v.cap.startsWith(q)).slice(0, 8).map(({ chiave: _, ...v }) => v);
  return elenco().filter((v) => v.chiave.startsWith(q))
    .sort((a, b) => a.chiave.length - b.chiave.length || a.chiave.localeCompare(b.chiave)).slice(0, 8).map(({ chiave: _, ...v }) => v);
}
