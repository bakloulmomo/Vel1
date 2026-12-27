import { z } from "zod";
import { api, idDa } from "@/lib/api";
import { aggiornaMezzo } from "@/lib/repo/admin";
const Corpo = z.object({ costoKmMit: z.number("Costo non valido").min(0.1, "Costo minimo 0,10 €/km").max(20, "Costo massimo 20 €/km").nullable() });
export const PATCH = api(["ADMIN"], async ({ req, db, ctx, params }) => aggiornaMezzo(db, ctx, idDa(params), Corpo.parse(await req.json()).costoKmMit));
