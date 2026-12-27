import { z } from "zod";
import { api } from "@/lib/api";
import { LUNGHEZZA_MINIMA_PASSWORD } from "@/lib/auth/password";
import { Telefono } from "@/lib/campi";
import { creaUtente } from "@/lib/repo/admin";
import { RUOLI } from "@/lib/tipi";
const Corpo = z.object({
  nome: z.string().trim().min(1, "Inserisci il nome").max(100), email: z.email("Email non valida").max(200), ruolo: z.enum(RUOLI, "Ruolo non valido"),
  password: z.string().min(LUNGHEZZA_MINIMA_PASSWORD, `La password deve avere almeno ${LUNGHEZZA_MINIMA_PASSWORD} caratteri`).max(200),
  telefono: Telefono.optional(),
});
export const POST = api(["ADMIN"], async ({ req, db, ctx }) => { await creaUtente(db, ctx, Corpo.parse(await req.json())); });
