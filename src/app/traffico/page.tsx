import { Traffico } from "@/components/Traffico";
import { getDb } from "@/db";
import { aiAttiva } from "@/lib/ai";
import { richiediPagina } from "@/lib/auth";
import { elencaMezzi, inProva } from "@/lib/repo/dati";
import { elencaAutisti, elencaRientri } from "@/lib/repo/viaggi";

export default async function Pagina() {
  const ctx = await richiediPagina("ADMIN", "TRAFFICO");
  const db = await getDb();
  const [rientri, autisti, prova] = await Promise.all([elencaRientri(db, ctx), elencaAutisti(db, ctx), inProva(db, ctx)]);
  const targhe = (await elencaMezzi(db, ctx, prova)).map((m) => m.targa);
  return (
    <Traffico rientri={rientri} autisti={autisti} targhe={targhe} base={rientri[0]?.rientro ?? ""} prova={prova} ai={aiAttiva()}
      urlTile={process.env.TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png"} utente={{ nome: ctx.nome, ruolo: ctx.ruolo, azienda: ctx.azienda }} />
  );
}
