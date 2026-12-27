import { z } from "zod";
import { api, idDa } from "@/lib/api";
import { Telefono } from "@/lib/campi";
import { salvaTelefonoAutista } from "@/lib/repo/viaggi";
const Corpo = z.object({ telefono: Telefono });
export const PATCH = api(["ADMIN", "TRAFFICO"], async ({ req, db, ctx, params }) => salvaTelefonoAutista(db, ctx, idDa(params), Corpo.parse(await req.json()).telefono));
