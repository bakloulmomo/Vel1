import { z } from "zod";
import { api } from "@/lib/api";
import { Telefono } from "@/lib/campi";
import { aggiornaAzienda } from "@/lib/repo/admin";
const Corpo = z.object({
  costoKmMit: z.number("Costo non valido").min(0.1, "Costo minimo 0,10 €/km").max(20, "Costo massimo 20 €/km"),
  minutiSosta: z.number("Minuti non validi").int("Minuti interi").min(0, "Minuti non validi").max(480, "Massimo 480 minuti"),
  telefono: Telefono,
});
export const PATCH = api(["ADMIN"], async ({ req, db, ctx }) => aggiornaAzienda(db, ctx, Corpo.parse(await req.json())));
