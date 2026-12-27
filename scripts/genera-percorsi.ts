/** Scarica una volta i percorsi OSRM dello scenario seed, così la simulazione ha distanze reali anche offline. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { trovaLuogo } from "../src/lib/luoghi";
import { chiediOsrm } from "../src/lib/routing";
import { CARICHI, MEZZI, VIAGGI } from "../src/lib/seed-dati";

const FILE = new URL("../src/data/percorsi-seed.json", import.meta.url);
const fatti: Record<string, [number, number, string]> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const p = ([cap, loc]: [string, string]) => trovaLuogo(cap, loc)!;
const k = (l: { lat: number; lon: number }) => `${l.lat.toFixed(5)},${l.lon.toFixed(5)}`;
const coppie = new Map<string, [ReturnType<typeof p>, ReturnType<typeof p>]>();
const aggiungi = (a: ReturnType<typeof p>, b: ReturnType<typeof p>) => { if (k(a) !== k(b)) coppie.set(`${k(a)}>${k(b)}`, [a, b]); };
for (const v of VIAGGI) {
  aggiungi(p(v.da), p(v.a));
  for (const c of CARICHI.filter((c) => c.tipo === MEZZI[v.mezzo]![1] && (c.giorno ?? 0) === (v.giorno ?? 0))) { aggiungi(p(v.da), p(c.da)); aggiungi(p(c.da), p(c.a)); aggiungi(p(c.a), p(v.a)); }
}
const mancanti = [...coppie].filter(([c]) => !fatti[c]);
console.log(`${coppie.size} percorsi, ${mancanti.length} da scaricare`);
for (const [c, [a, b]] of mancanti) {
  const r = await chiediOsrm(process.env.OSRM_URL ?? "https://router.project-osrm.org", a, b);
  fatti[c] = [Math.round(r.km * 100) / 100, Math.round(r.minuti * 100) / 100, r.geometria];
  writeFileSync(FILE, JSON.stringify(fatti));
}
console.log("fatto");
