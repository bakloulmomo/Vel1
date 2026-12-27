"use client";
import { useState, type FormEvent } from "react";
import { chiama, messaggioErrore } from "@/lib/chiama";

export function ModuloAccesso() {
  const [errore, setErrore] = useState(""), [attesa, setAttesa] = useState(false);
  async function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAttesa(true); setErrore("");
    try {
      const { vai } = await chiama<{ vai: string }>("/api/auth/login", "POST", Object.fromEntries(new FormData(e.currentTarget)));
      window.location.assign(vai);
    } catch (x) { setErrore(messaggioErrore(x)); setAttesa(false); }
  }
  return (
    <form method="post" onSubmit={invia}>
      <h1 className="marchio" style={{ fontSize: 30 }}>Vel1</h1>
      <p>Rientri a vuoto, incastri e deviazioni per l’ufficio traffico.</p>
      <label className="campo">Email<input name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label className="campo">Password<input name="password" type="password" autoComplete="current-password" required /></label>
      {errore && <p className="avviso errore" role="alert">{errore}</p>}
      <button className="btn primario" disabled={attesa}>{attesa ? "Accesso in corso…" : "Accedi"}</button>
    </form>
  );
}
