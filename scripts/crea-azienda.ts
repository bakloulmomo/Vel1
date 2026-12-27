/** npm run azienda:crea -- "Nome azienda" "Nome admin" admin@azienda.it */
import "./_env";
import { randomBytes } from "node:crypto";
import { getDb } from "../src/db";
import { aziende } from "../src/db/schema";
import { COSTO_KM_ARTICOLATO } from "../src/lib/costi-mit";
import { creaUtente } from "../src/lib/repo/admin";

const [azienda, nome, email] = process.argv.slice(2);
if (!azienda || !nome || !email?.includes("@")) {
  console.error('Uso: npm run azienda:crea -- "Nome azienda" "Nome admin" admin@azienda.it');
  process.exit(1);
}
const password = randomBytes(12).toString("base64url");
await (await getDb()).transaction(async (tx) => {
  const [a] = await tx.insert(aziende).values({ nome: azienda, costoKmMit: COSTO_KM_ARTICOLATO }).returning();
  await creaUtente(tx, { tenantId: a!.id }, { nome, email, ruolo: "ADMIN", password });
});
console.log(`Azienda creata.\n  Email:    ${email.toLowerCase()}\n  Password: ${password}\nConservala ora: non è recuperabile. L'admin può cambiarla da Amministrazione.`);
process.exit(0);
