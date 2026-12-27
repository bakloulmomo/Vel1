import { redirect } from "next/navigation";
import { ModuloAccesso } from "@/components/ModuloAccesso";
import { paginaIniziale, utenteCorrente } from "@/lib/auth";
export default async function Login() {
  const ctx = await utenteCorrente();
  if (ctx) redirect(paginaIniziale(ctx.ruolo));
  return <main className="accesso"><ModuloAccesso /></main>;
}
