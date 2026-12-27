import { readdirSync, readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import { aziende, carichiDisponibili, importLogs, incastriProposti, mezzi, sessioni, utenti, viaggiAttivi } from "@/db/schema";
import { accedi, contestoDaToken, esci } from "@/lib/auth/sessione";
import { modelloCsv } from "@/lib/import";
import { aggiornaAzienda, aggiornaMezzo, aggiornaUtente, configurazione, creaUtente, elencaUtenti, kpi } from "@/lib/repo/admin";
import { caricaSimulazione, creaAMano, elencaCarichi, eliminaCarico, importa, rimuoviSimulazione, ultimiImport } from "@/lib/repo/dati";
import { annullaApprovazione, approvaIncastro, calcolaIncastri, scartaIncastro, segnaAvvisato } from "@/lib/repo/incastri";
import { assegnaAutista, elencaAutisti, elencaRientri, eliminaViaggio, salvaTelefonoAutista, viaggiAutista } from "@/lib/repo/viaggi";
import type { Contesto, Ruolo } from "@/lib/tipi";
import { dbDiProva } from "./_db";

let db: Db;
const PASSWORD = "password-di-prova";
type Azienda = Record<Ruolo, Contesto>;
let A: Azienda, B: Azienda;

async function azienda(nome: string): Promise<Azienda> {
  const [a] = await db.insert(aziende).values({ nome, costoKmMit: 1.83 }).returning();
  const crea = async (ruolo: Ruolo): Promise<Contesto> => ({
    tenantId: a!.id, ruolo, nome: ruolo, azienda: nome, utenteId: await creaUtente(db, { tenantId: a!.id }, { nome: ruolo, email: `${ruolo}@${nome}.test`, ruolo, password: PASSWORD }),
  });
  const r = { ADMIN: await crea("ADMIN"), TRAFFICO: await crea("TRAFFICO"), AUTISTA: await crea("AUTISTA") };
  await caricaSimulazione(db, r.ADMIN, r.AUTISTA.utenteId);
  return r;
}
const rientro = async (c: Contesto, rif: string) => (await elencaRientri(db, c)).find((r) => r.riferimento === rif)!;

beforeAll(async () => { db = await dbDiProva(); A = await azienda("a"); B = await azienda("b"); });

describe("isolamento fra aziende", () => {
  it("ogni azienda vede solo i propri dati", async () => {
    const [ra, rb] = [await elencaRientri(db, A.TRAFFICO), await elencaRientri(db, B.TRAFFICO)];
    expect(ra).toHaveLength(10);
    expect(ra.filter((x) => rb.some((y) => y.id === x.id))).toEqual([]);
    expect((await elencaUtenti(db, A.ADMIN)).every((u) => u.email.endsWith("@a.test"))).toBe(true);
  });
  it("gli id di un'altra azienda risultano inesistenti in lettura e scrittura", async () => {
    const vb = await rientro(B.TRAFFICO, "SIM-V01");
    const ib = (await calcolaIncastri(db, B.TRAFFICO, vb.id)).incastri[0]!;
    const mezzoB = (await configurazione(db, B.ADMIN)).flotta[0]!;
    await expect(calcolaIncastri(db, A.TRAFFICO, vb.id)).rejects.toMatchObject({ stato: 404 });
    await expect(approvaIncastro(db, A.TRAFFICO, ib.id)).rejects.toMatchObject({ stato: 404 });
    await expect(scartaIncastro(db, A.TRAFFICO, ib.id)).rejects.toMatchObject({ stato: 409 });
    await expect(annullaApprovazione(db, A.TRAFFICO, ib.id)).rejects.toMatchObject({ stato: 409 });
    await expect(assegnaAutista(db, A.TRAFFICO, vb.id, null)).rejects.toMatchObject({ stato: 404 });
    await expect(eliminaViaggio(db, A.TRAFFICO, vb.id)).rejects.toMatchObject({ stato: 404 });
    await expect(segnaAvvisato(db, A.TRAFFICO, ib.id)).rejects.toMatchObject({ stato: 409 });
    await expect(eliminaCarico(db, A.TRAFFICO, (await elencaCarichi(db, B.TRAFFICO))[0]!.id)).rejects.toMatchObject({ stato: 409 });
    await expect(salvaTelefonoAutista(db, A.TRAFFICO, B.AUTISTA.utenteId, "393331234567")).rejects.toMatchObject({ stato: 404 });
    const idB = new Set((await elencaCarichi(db, B.TRAFFICO)).map((c) => c.id));
    expect((await elencaCarichi(db, A.TRAFFICO)).some((c) => idB.has(c.id))).toBe(false);
    await expect(aggiornaMezzo(db, A.ADMIN, mezzoB.id, 9)).rejects.toMatchObject({ stato: 404 });
    await expect(aggiornaUtente(db, A.ADMIN, B.TRAFFICO.utenteId, { attivo: false })).rejects.toMatchObject({ stato: 404 });
    const va = await rientro(A.TRAFFICO, "SIM-V01");
    await expect(assegnaAutista(db, A.TRAFFICO, va.id, B.AUTISTA.utenteId)).rejects.toMatchObject({ stato: 400 });
  });
  it("un carico POOL_LOCALE di un'altra azienda non entra nelle proposte", async () => {
    await db.update(carichiDisponibili).set({ visibilita: "POOL_LOCALE", ricavoStimatoEur: 5000 }).where(eq(carichiDisponibili.tenantId, B.ADMIN.tenantId));
    const r = await calcolaIncastri(db, A.TRAFFICO, (await rientro(A.TRAFFICO, "SIM-V01")).id);
    expect(r.incastri.every((i) => i.ricavoStimatoEur < 5000)).toBe(true);
  });
  it("il database stesso rifiuta riferimenti incrociati", async () => {
    const [mb] = await db.select().from(mezzi).where(eq(mezzi.tenantId, B.ADMIN.tenantId));
    await expect(db.update(viaggiAttivi).set({ mezzoId: mb!.id }).where(eq(viaggiAttivi.tenantId, A.ADMIN.tenantId))).rejects.toThrow();
  });
  it("azioni di massa limitate al tenant", async () => {
    await aggiornaAzienda(db, A.ADMIN, { costoKmMit: 2.5, minutiSosta: 45, telefono: null });
    expect((await configurazione(db, B.ADMIN)).azienda.costoKmMit).toBe(1.83);
    await aggiornaAzienda(db, A.ADMIN, { costoKmMit: 1.83, minutiSosta: 45, telefono: null });
    await rimuoviSimulazione(db, A.ADMIN);
    expect(await elencaRientri(db, A.TRAFFICO)).toHaveLength(0);
    expect(await elencaRientri(db, B.TRAFFICO)).toHaveLength(10);
    await caricaSimulazione(db, A.ADMIN, A.AUTISTA.utenteId);
  });
});

describe("dalla proposta all'autista", () => {
  it("la simulazione usa solo distanze OSRM reali e propone 2-3 incastri", async () => {
    const r = await calcolaIncastri(db, A.TRAFFICO, (await rientro(A.TRAFFICO, "SIM-V01")).id);
    expect(r.incastri.length).toBeGreaterThanOrEqual(2);
    for (const i of r.incastri) {
      expect(i.fontePercorso).toBe("OSRM");
      expect(i.margineNettoEur).toBeCloseTo(i.ricavoStimatoEur - Math.max(0, i.deviazioneKm) * i.costoKmMit, 1);
    }
  });
  it("approva, avvisa l'autista senza dati economici, aggiorna i KPI, annulla", async () => {
    const v = await rientro(A.TRAFFICO, "SIM-V01");
    const [i] = (await calcolaIncastri(db, A.TRAFFICO, v.id)).incastri;
    const { messaggio } = await approvaIncastro(db, A.TRAFFICO, i!.id);
    const visto = await viaggiAutista(db, A.AUTISTA);
    expect(visto).toHaveLength(5);
    expect(visto.filter((x) => x.fatto)).toHaveLength(2);
    const suo = visto.find((x) => x.id === v.id)!;
    expect(suo.tappe.map((t) => t.tipo)).toEqual(["SCARICO", "RITIRO", "CONSEGNA", "RIENTRO"]);
    expect(suo.tappe[1]!.dove).toContain(i!.carico.ritiro.localita);
    expect(new URL(suo.linkMaps).searchParams.get("waypoints")).toContain(i!.carico.ritiro.localita);
    expect(messaggio).toContain("https://www.google.com/maps/dir/?");
    for (const testo of [messaggio, JSON.stringify(visto)]) {
      expect(testo).not.toMatch(/€|eur|margine|ricavo|costo|cliente/i);
      expect(testo).not.toContain(i!.carico.cliente);
    }
    expect((await rientro(A.TRAFFICO, "SIM-V01")).coperto).toBe(true);
    const k = await kpi(db, A.ADMIN, true, 30);
    expect(k).toMatchObject({ scoperti: 10, coperti: 1, kmVuotoEvitati: i!.kmVuotoEvitati, margineEur: i!.margineNettoEur });
    expect((await kpi(db, A.ADMIN, false, 30)).coperti).toBe(0);
    expect((await calcolaIncastri(db, A.TRAFFICO, v.id)).approvato).toBe(true);
    await expect(eliminaViaggio(db, A.TRAFFICO, v.id)).rejects.toMatchObject({ stato: 409 });
    await segnaAvvisato(db, A.TRAFFICO, i!.id);
    expect((await rientro(A.TRAFFICO, "SIM-V01")).avvisatoIl).not.toBeNull();
    await annullaApprovazione(db, A.TRAFFICO, i!.id);
    expect((await rientro(A.TRAFFICO, "SIM-V01")).avvisatoIl).toBeNull();
    expect((await viaggiAutista(db, A.AUTISTA)).find((x) => x.id === v.id)).toMatchObject({ situazione: "IN_ATTESA", tappe: [{ tipo: "SCARICO" }, { tipo: "RIENTRO" }] });
    expect((await calcolaIncastri(db, A.TRAFFICO, v.id)).incastri[0]!.carico.riferimento).toBe(i!.carico.riferimento);
  });
  it("lo stesso carico non può essere approvato due volte, nemmeno in contemporanea", async () => {
    const carico = await db.select().from(carichiDisponibili).where(and(eq(carichiDisponibili.tenantId, B.ADMIN.tenantId), eq(carichiDisponibili.tipoAllestimento, "CENTINATO")));
    const viaggi = (await elencaRientri(db, B.TRAFFICO)).filter((r) => r.tipoAllestimento === "CENTINATO");
    const proposte = (await Promise.all(viaggi.map((v) => calcolaIncastri(db, B.TRAFFICO, v.id)))).flatMap((c) => c.incastri);
    const conteso = carico.map((c) => proposte.filter((p) => p.carico.riferimento === c.riferimento)).find((x) => x.length >= 2)!;
    expect(conteso).toBeDefined();
    const esiti = await Promise.allSettled(conteso.map((p) => approvaIncastro(db, B.TRAFFICO, p.id)));
    expect(esiti.filter((e) => e.status === "fulfilled")).toHaveLength(1);
    await expect(db.update(incastriProposti).set({ stato: "APPROVATO" }).where(eq(incastriProposti.id, conteso[1]!.id)).then(() => db.update(incastriProposti).set({ stato: "APPROVATO" }).where(eq(incastriProposti.id, conteso[0]!.id)))).rejects.toThrow();
  });
  it("uno scarto non viene riproposto", async () => {
    const v = await rientro(A.TRAFFICO, "SIM-V02");
    const [i] = (await calcolaIncastri(db, A.TRAFFICO, v.id)).incastri;
    await scartaIncastro(db, A.TRAFFICO, i!.id);
    expect((await calcolaIncastri(db, A.TRAFFICO, v.id)).incastri.map((x) => x.id)).not.toContain(i!.id);
    await expect(approvaIncastro(db, A.TRAFFICO, i!.id)).rejects.toMatchObject({ stato: 409 });
  });
});

describe("import", () => {
  it("importa le righe valide, spiega gli scarti e registra solo metadati", async () => {
    const riga = modelloCsv("CARICHI").trimEnd();
    const errata = riga.split("\r\n")[1]!.replace("C-001", "C-002").replace("41037", "99999").replace("Bancali laterizi", "SEGRETO");
    const file = Buffer.from([riga, errata, riga.split("\r\n")[1]].join("\r\n"));
    const r = await importa(db, A.TRAFFICO, "CARICHI", "carichi.csv", file);
    expect(r).toEqual({ importate: 1, scarti: [{ riga: 3, motivo: "cap_ritiro 99999 non riconosciuto" }, { riga: 4, motivo: "riferimento già presente" }] });
    const [log] = await db.select().from(importLogs).where(eq(importLogs.tenantId, A.ADMIN.tenantId));
    expect(log).toMatchObject({ utenteId: A.TRAFFICO.utenteId, righeImportate: 1, righeScartate: 2 });
    expect(JSON.stringify(log)).not.toContain("SEGRETO");
    expect(await ultimiImport(db, B.ADMIN)).toHaveLength(0);
  });
  it("viaggi: crea il mezzo se la targa è nuova e collega solo autisti propri", async () => {
    const [testate, esempio] = modelloCsv("VIAGGI").trimEnd().split("\r\n") as [string, string];
    const altrui = esempio.replace("V-001", "V-002").replace(/;$/, ";autista@b.test");
    const proprio = esempio.replace("V-001", "V-003").replace(/;$/, ";autista@a.test");
    const r = await importa(db, A.TRAFFICO, "VIAGGI", "v.csv", Buffer.from([testate, esempio, altrui, proprio].join("\n")));
    expect(r).toEqual({ importate: 2, scarti: [{ riga: 3, motivo: "email_autista non corrisponde a un autista attivo" }] });
    expect((await configurazione(db, A.ADMIN)).flotta.filter((m) => !m.simulato)).toHaveLength(1);
  });
  it("a mano: basta il nome del paese, il riferimento lo mette l'app, gli errori sono in parole semplici", async () => {
    const giorno = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const carico = {
      descrizione: "Bancali", tipo_allestimento: "CENTINATO", peso_ton: "10", ricavo_stimato_eur: "300", localita_ritiro: "Mirandola", localita_consegna: "Ostiglia",
      ritiro_dal: `${giorno}T08:00`, ritiro_al: `${giorno}T12:00`, consegna_dal: `${giorno}T10:00`, consegna_al: `${giorno}T18:00`,
    };
    await creaAMano(db, B.ADMIN, "CARICHI", carico);
    const nuovo = (await elencaCarichi(db, B.ADMIN)).find((c) => c.descrizione === "Bancali")!;
    expect(nuovo).toMatchObject({ ritiro: "Mirandola", consegna: "Ostiglia", simulato: true, assegnato: false }); // solo dati di prova -> anche questo
    await eliminaCarico(db, B.ADMIN, nuovo.id);
    await expect(creaAMano(db, B.ADMIN, "CARICHI", { ...carico, peso_ton: "" })).rejects.toMatchObject({ stato: 400, message: expect.stringMatching(/^Peso/) });
    const viaggio = {
      targa: "ZZ999ZZ", tipo_allestimento: "CENTINATO", portata_max_ton: "28", localita_scarico: "Bologna", localita_rientro: "Poggio Rusco",
      disponibile_dal: `${giorno}T09:00`, rientro_entro: "", ore_guida_residue: "5,5", copertura: "VUOTO", autista_id: B.AUTISTA.utenteId,
    };
    await expect(creaAMano(db, B.ADMIN, "VIAGGI", { ...viaggio, autista_id: A.AUTISTA.utenteId })).rejects.toMatchObject({ stato: 400 });
    await creaAMano(db, B.ADMIN, "VIAGGI", viaggio);
    const v = (await elencaRientri(db, B.ADMIN)).find((x) => x.targa === "ZZ999ZZ")!;
    expect(v).toMatchObject({ scarico: "Bologna", rientro: "Poggio Rusco", autistaId: B.AUTISTA.utenteId });
    await eliminaViaggio(db, B.ADMIN, v.id);
  });
  it("il traffico salva il numero di un autista, non quello di altri utenti", async () => {
    await salvaTelefonoAutista(db, A.TRAFFICO, A.AUTISTA.utenteId, "393331234567");
    expect((await elencaAutisti(db, A.TRAFFICO))[0]!.telefono).toBe("393331234567");
    await expect(salvaTelefonoAutista(db, A.TRAFFICO, A.ADMIN.utenteId, "393331234567")).rejects.toMatchObject({ stato: 404 });
  });
});

describe("accesso", () => {
  it("password cifrata con Argon2id e token mai salvato in chiaro", async () => {
    const [u] = await db.select().from(utenti).where(eq(utenti.id, A.ADMIN.utenteId));
    expect(u!.passwordHash).toMatch(/^\$argon2id\$/);
    const { token } = await accedi(db, " ADMIN@a.test ", PASSWORD);
    expect((await db.select().from(sessioni)).some((s) => s.tokenHash === token)).toBe(false);
    expect(await contestoDaToken(db, token)).toMatchObject({ tenantId: A.ADMIN.tenantId, ruolo: "ADMIN" });
    await esci(db, token);
    expect(await contestoDaToken(db, token)).toBeNull();
  });
  it("disattivare un utente chiude subito le sue sessioni", async () => {
    const { token } = await accedi(db, "traffico@b.test", PASSWORD);
    await aggiornaUtente(db, B.ADMIN, B.TRAFFICO.utenteId, { attivo: false });
    expect(await contestoDaToken(db, token)).toBeNull();
    await expect(accedi(db, "traffico@b.test", PASSWORD)).rejects.toMatchObject({ stato: 401 });
    await expect(aggiornaUtente(db, B.ADMIN, B.ADMIN.utenteId, { ruolo: "AUTISTA" })).rejects.toMatchObject({ stato: 400 });
  });
  it("blocca dopo troppi tentativi", async () => {
    for (let n = 0; n < 10; n++) await expect(accedi(db, "x@a.test", "no")).rejects.toMatchObject({ stato: 401 });
    await expect(accedi(db, "x@a.test", "no")).rejects.toMatchObject({ stato: 429 });
  });
  it("ogni API non pubblica dichiara i ruoli ammessi", () => {
    const pubbliche = ["auth/login/route.ts", "auth/logout/route.ts", "salute/route.ts"];
    const rotte = (readdirSync("src/app/api", { recursive: true }) as string[]).filter((f) => f.endsWith("route.ts") && !pubbliche.includes(f));
    expect(rotte.length).toBeGreaterThan(10);
    for (const f of rotte) {
      const s = readFileSync(`src/app/api/${f}`, "utf8");
      const metodi = s.match(/export const (GET|POST|PATCH|DELETE|PUT) = /g)!.length;
      expect(s.match(/ = api\(\[/g), f).toHaveLength(metodi);
      if (f.startsWith("admin/")) expect(s, f).not.toMatch(/TRAFFICO"|AUTISTA"\]/);
      if (!f.startsWith("autista/")) expect(s, f).not.toMatch(/api\(\[[^\]]*AUTISTA/);
    }
  });
});
