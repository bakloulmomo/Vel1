import { redirect } from "next/navigation";
import { paginaIniziale, utenteCorrente } from "@/lib/auth";
export default async function Inizio() {
  const ctx = await utenteCorrente();
  redirect(ctx ? paginaIniziale(ctx.ruolo) : "/login");
}
