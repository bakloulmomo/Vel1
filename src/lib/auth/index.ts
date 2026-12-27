/**
 * Unico punto di contatto fra app e autenticazione. Per passare a Supabase o Clerk basta riscrivere
 * `utenteCorrente` (identità esterna -> riga di `utenti`) e le due route /api/auth/*.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import type { Contesto, Ruolo } from "@/lib/tipi";
import { contestoDaToken, durataSessione } from "./sessione";

export const COOKIE = "vel_sessione";
export const opzioniCookie = (r: Ruolo) => ({
  httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: durataSessione(r),
  secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
});

export async function utenteCorrente(): Promise<Contesto | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return contestoDaToken(await getDb(), token);
}

export const paginaIniziale = (r: Ruolo) => (r === "AUTISTA" ? "/autista" : "/traffico");

/** Per le pagine: senza sessione va al login, con ruolo sbagliato alla propria home. */
export async function richiediPagina(...ruoli: Ruolo[]): Promise<Contesto> {
  const ctx = await utenteCorrente();
  if (!ctx) redirect("/login");
  if (!ruoli.includes(ctx.ruolo)) redirect(paginaIniziale(ctx.ruolo));
  return ctx;
}
