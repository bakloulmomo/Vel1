import { z } from "zod";
import { api, idDa } from "@/lib/api";
import { LUNGHEZZA_MINIMA_PASSWORD } from "@/lib/auth/password";
import { Telefono } from "@/lib/campi";
import { aggiornaUtente } from "@/lib/repo/admin";
import { RUOLI } from "@/lib/tipi";
const Corpo = z.object({
  ruolo: z.enum(RUOLI).optional(), attivo: z.boolean().optional(), telefono: Telefono.optional(),
  password: z.string().min(LUNGHEZZA_MINIMA_PASSWORD, `La password deve avere almeno ${LUNGHEZZA_MINIMA_PASSWORD} caratteri`).max(200).optional(),
}).refine((d) => Object.values(d).some((x) => x !== undefined), "Nessuna modifica");
export const PATCH = api(["ADMIN"], async ({ req, db, ctx, params }) => aggiornaUtente(db, ctx, idDa(params), Corpo.parse(await req.json())));
