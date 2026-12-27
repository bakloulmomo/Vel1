import { z } from "zod";
import { api } from "@/lib/api";
import { ErroreApp } from "@/lib/errori";
import { MAX_BYTE, modelloCsv } from "@/lib/import";
import { importa } from "@/lib/repo/dati";
const Tipo = z.enum(["VIAGGI", "CARICHI"], "Tipo di import non valido");
const tipoDa = (req: Request) => Tipo.parse(new URL(req.url).searchParams.get("tipo"));

/** Modello scaricabile. */
export const GET = api(["ADMIN", "TRAFFICO"], async ({ req }) => {
  const tipo = tipoDa(req);
  return new Response(modelloCsv(tipo), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="modello-${tipo.toLowerCase()}.csv"` } });
});
export const POST = api(["ADMIN", "TRAFFICO"], async ({ req, db, ctx }) => {
  const tipo = tipoDa(req);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTE + 10_000) throw new ErroreApp(413, "File troppo grande (massimo 5 MB)");
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw new ErroreApp(400, "Scegli un file");
  return importa(db, ctx, tipo, file.name, Buffer.from(await file.arrayBuffer()));
});
