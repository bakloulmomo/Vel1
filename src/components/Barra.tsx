"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { chiama } from "@/lib/chiama";
import type { Ruolo } from "@/lib/tipi";

const VOCI = [["traffico", "/traffico", "Camion"], ["carichi", "/carichi", "Carichi"], ["admin", "/admin", "Amministrazione"]] as const;

export function Barra({ utente, attiva, children }: { utente: { nome: string; ruolo: Ruolo; azienda: string }; attiva: "traffico" | "carichi" | "admin" | "autista"; children?: ReactNode }) {
  const esci = () => chiama("/api/auth/logout", "POST").finally(() => window.location.assign("/login"));
  const voci = VOCI.filter(([k]) => utente.ruolo === "ADMIN" || (utente.ruolo === "TRAFFICO" && k !== "admin"));
  return (
    <header className="barra">
      <Link className="marchio" href="/">Vel1</Link>
      {voci.length > 0 && <nav aria-label="Sezioni">{voci.map(([k, href, nome]) => <Link key={k} href={href} aria-current={attiva === k ? "page" : undefined}>{nome}</Link>)}</nav>}
      <div className="azioni">{children}</div>
      <span className="chi">{utente.nome}<br /><span className="tenue">{utente.azienda}</span></span>
      <button className="btn testo" onClick={esci}>Esci</button>
    </header>
  );
}
