import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { apriPglite, type Db } from "@/db";
import { cachePercorsi } from "@/db/schema";
import { codificaPolyline, decodificaPolyline } from "@/lib/geo";
import { calcolaPercorso } from "@/lib/routing";

let db: Db, server: Server, chiamate = 0, rotto = false;
beforeAll(async () => {
  db = await apriPglite();
  server = createServer((_, r) => {
    chiamate++;
    if (rotto) { r.statusCode = 500; r.end(); return; }
    r.setHeader("content-type", "application/json");
    r.end(JSON.stringify({ code: "Ok", routes: [{ distance: 20_000, duration: 1_200, geometry: "abc" }] }));
  }).listen(0);
  await new Promise((ok) => server.once("listening", ok));
  process.env.OSRM_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.FATTORE_TEMPO_CAMION = "1.25";
});
afterAll(() => { server.close(); delete process.env.OSRM_URL; });
const a = { lat: 45, lon: 11 }, b = { lat: 45.1, lon: 11.1 };

it("chiede a OSRM una volta sola, poi usa la cache su DB", async () => {
  const [x, y] = await Promise.all([calcolaPercorso(db, a, b), calcolaPercorso(db, a, b)]);
  expect(x).toEqual({ km: 20, minuti: 25, geometria: "abc", fonte: "OSRM" });
  expect(y).toEqual(x);
  expect(await calcolaPercorso(db, a, b)).toEqual(x);
  expect(chiamate).toBe(1);
  await calcolaPercorso(db, b, a); // il verso conta
  expect(chiamate).toBe(2);
});
it("se OSRM cade: stima dichiarata, fuori dalla cache, senza insistere", async () => {
  rotto = true;
  const prima = chiamate;
  expect((await calcolaPercorso(db, a, { lat: 45.5, lon: 11 })).fonte).toBe("STIMA");
  expect((await calcolaPercorso(db, a, { lat: 45.6, lon: 11 })).fonte).toBe("STIMA");
  expect(chiamate).toBe(prima + 1);
  expect(await db.select().from(cachePercorsi)).toHaveLength(2);
});
it("polyline andata e ritorno", () => {
  const punti = [{ lat: 44.9669, lon: 11.1042 }, { lat: 45.0698, lon: 11.135 }, { lat: -1.5, lon: -0.00001 }];
  expect(decodificaPolyline(codificaPolyline(punti))).toEqual(punti.map((p) => [p.lat, p.lon]));
});
