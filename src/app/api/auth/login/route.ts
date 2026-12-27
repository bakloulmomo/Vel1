import { cookies } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db";
import { rispondi, verificaOrigine } from "@/lib/api";
import { COOKIE, opzioniCookie, paginaIniziale } from "@/lib/auth";
import { accedi } from "@/lib/auth/sessione";

const Corpo = z.object({ email: z.string().min(1, "Inserisci l'email").max(200), password: z.string().min(1, "Inserisci la password").max(200) });
export const POST = (req: Request) => rispondi(async () => {
  verificaOrigine(req);
  const { email, password } = Corpo.parse(await req.json());
  const { token, ruolo } = await accedi(await getDb(), email, password);
  (await cookies()).set(COOKIE, token, opzioniCookie(ruolo));
  return { vai: paginaIniziale(ruolo) };
});
