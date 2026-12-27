/** Due aziende dimostrative (per vedere l'isolamento) con utenti per ogni ruolo e lo scenario simulato. */
import "./_env";
import { and, eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { aziende, utenti, viaggiAttivi } from "../src/db/schema";
import { cifraPassword } from "../src/lib/auth/password";
import { COSTO_KM_ARTICOLATO } from "../src/lib/costi-mit";
import { creaUtente } from "../src/lib/repo/admin";
import { caricaSimulazione } from "../src/lib/repo/dati";
import { approvaIncastro, calcolaIncastri } from "../src/lib/repo/incastri";

const db = await getDb();
// "password" va bene solo per la demo sul proprio computer: fuori da lì bisogna sceglierne una.
if (process.env.NODE_ENV === "production" && !process.env.SEED_PASSWORD) throw new Error("In produzione imposta SEED_PASSWORD prima del seed");
const password = process.env.SEED_PASSWORD || "password";

for (const [nome, dominio] of [["Demo Trasporti Poggio Rusco", "demo-a.test"], ["Demo Autotrasporti Ostiglia", "demo-b.test"]] as const) {
  const [esistente] = await db.select().from(utenti).where(eq(utenti.email, `admin@${dominio}`));
  let tenantId = esistente?.tenantId;
  if (tenantId) {
    await db.update(utenti).set({ passwordHash: await cifraPassword(password) }).where(eq(utenti.tenantId, tenantId));
  } else {
    const [a] = await db.insert(aziende).values({ nome, costoKmMit: COSTO_KM_ARTICOLATO }).returning();
    tenantId = a!.id;
    for (const [ruolo, chi] of [["ADMIN", "Admin Demo"], ["TRAFFICO", "Traffico Demo"], ["AUTISTA", "Autista Demo"]] as const) {
      await creaUtente(db, { tenantId }, { nome: chi, email: `${ruolo.toLowerCase()}@${dominio}`, ruolo, password });
    }
  }
  const [autista] = await db.select({ id: utenti.id }).from(utenti).where(eq(utenti.email, `autista@${dominio}`));
  await caricaSimulazione(db, { tenantId }, autista?.id);
  // Un carico già assegnato, così l'autista demo vede subito un viaggio completo.
  const [traffico] = await db.select({ id: utenti.id }).from(utenti).where(eq(utenti.email, `traffico@${dominio}`));
  const [viaggio] = await db.select({ id: viaggiAttivi.id }).from(viaggiAttivi).where(and(eq(viaggiAttivi.tenantId, tenantId), eq(viaggiAttivi.riferimento, "SIM-V09")));
  if (traffico && viaggio) {
    const ctx = { tenantId, utenteId: traffico.id, ruolo: "TRAFFICO" as const, nome: "", azienda: nome };
    const migliore = (await calcolaIncastri(db, ctx, viaggio.id)).incastri[0];
    if (migliore) await approvaIncastro(db, ctx, migliore.id);
  }
  console.log(`${nome}: admin@${dominio}, traffico@${dominio}, autista@${dominio}`);
}
console.log(`Password di tutti gli utenti demo: ${password}\nDati di SIMULAZIONE su parametri MIT, non reali.`);
process.exit(0);
