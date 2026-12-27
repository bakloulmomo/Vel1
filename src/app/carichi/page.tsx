import { Barra } from "@/components/Barra";
import { ElencoCarichi } from "@/components/ElencoCarichi";
import { getDb } from "@/db";
import { aiAttiva } from "@/lib/ai";
import { richiediPagina } from "@/lib/auth";
import { elencaCarichi, inProva } from "@/lib/repo/dati";

export default async function Pagina() {
  const ctx = await richiediPagina("ADMIN", "TRAFFICO");
  const db = await getDb();
  const [carichi, prova] = await Promise.all([elencaCarichi(db, ctx), inProva(db, ctx)]);
  return <><Barra utente={{ nome: ctx.nome, ruolo: ctx.ruolo, azienda: ctx.azienda }} attiva="carichi" /><ElencoCarichi carichi={carichi} ai={aiAttiva()} prova={prova} /></>;
}
