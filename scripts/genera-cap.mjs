// Rigenera src/data/cap-italia.json dal dataset GeoNames (CC BY 4.0).
// Uso: node scripts/genera-cap.mjs /percorso/IT.txt
import { readFileSync, writeFileSync } from "node:fs";

const righe = readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean);
const perCap = {};
for (const r of righe) {
  const [, cap, localita, , , , prov, , , lat, lon] = r.split("\t");
  if (!/^\d{5}$/.test(cap) || !Number.isFinite(+lat) || !Number.isFinite(+lon)) continue;
  const voci = (perCap[cap] ??= []);
  if (!voci.some((v) => v[0] === localita)) voci.push([localita, prov, +lat, +lon]);
}
writeFileSync(new URL("../src/data/cap-italia.json", import.meta.url), JSON.stringify(perCap));
console.log(`${Object.keys(perCap).length} CAP, ${righe.length} righe`);
