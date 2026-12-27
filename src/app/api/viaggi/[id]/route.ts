import { z } from "zod";
import { api, idDa } from "@/lib/api";
import { assegnaAutista, eliminaViaggio } from "@/lib/repo/viaggi";
const Corpo = z.object({ autistaId: z.uuid("Autista non valido").nullable() });
export const PATCH = api(["ADMIN", "TRAFFICO"], async ({ req, db, ctx, params }) => assegnaAutista(db, ctx, idDa(params), Corpo.parse(await req.json()).autistaId));
export const DELETE = api(["ADMIN", "TRAFFICO"], ({ db, ctx, params }) => eliminaViaggio(db, ctx, idDa(params)));
