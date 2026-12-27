"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { chiama, messaggioErrore } from "@/lib/chiama";
import { maiuscola, NOME_RUOLO } from "@/lib/formati";
import { mostraTelefono } from "@/lib/telefono";
import { RUOLI, type Allestimento, type Ruolo } from "@/lib/tipi";

function useAzione() {
  const router = useRouter();
  const [nota, setNota] = useState<{ testo: string; tipo: "ok" | "errore" } | null>(null), [occupato, setOccupato] = useState(false);
  async function esegui(f: () => Promise<unknown>, ok: string) {
    setOccupato(true); setNota(null);
    try { await f(); setNota({ testo: ok, tipo: "ok" }); router.refresh(); return true; }
    catch (e) { setNota({ testo: messaggioErrore(e), tipo: "errore" }); return false; } finally { setOccupato(false); }
  }
  return { occupato, esegui, avviso: nota && <p className={`avviso ${nota.tipo}`} role={nota.tipo === "errore" ? "alert" : "status"}>{nota.testo}</p> };
}
const numero = (v: FormDataEntryValue | null) => { const s = String(v ?? "").trim().replace(",", "."); return s === "" ? null : Number(s); };
const it = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

type Mezzo = { id: string; targa: string; tipo: Allestimento; portata: number; costoKmMit: number | null; simulato: boolean };
export function ConfigurazioneCosti({ azienda, mezzi, riferimento }: { azienda: { costoKmMit: number; minutiSosta: number; telefono: string | null }; mezzi: Mezzo[]; riferimento: string }) {
  const { occupato, esegui, avviso } = useAzione();
  function salva(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void esegui(() => chiama("/api/admin/azienda", "PATCH", { costoKmMit: numero(d.get("costo")), minutiSosta: numero(d.get("sosta")), telefono: String(d.get("telefono")) }), "Impostazioni salvate.");
  }
  function salvaMezzo(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const costoKmMit = numero(new FormData(e.currentTarget).get("costo"));
    void esegui(() => chiama(`/api/admin/mezzi/${id}`, "PATCH", { costoKmMit }), "Costo del mezzo aggiornato.");
  }
  return (
    <section>
      <h2>Impostazioni dell’azienda</h2>
      <p className="tenue" style={{ maxWidth: "75ch" }}>Il valore iniziale somma i minimi delle componenti pubblicate per un articolato oltre 26 t ({riferimento}). Il MIT pubblica intervalli, non un costo unico: inserisci il valore che rispecchia la tua azienda. Le approvazioni già fatte conservano il costo di allora.</p>
      {avviso}
      <form className="riquadro dentro righe" style={{ alignItems: "end" }} onSubmit={salva}>
        <label className="campo">Costo aziendale (€/km)<input name="costo" inputMode="decimal" required defaultValue={it(azienda.costoKmMit)} key={azienda.costoKmMit} /></label>
        <label className="campo">Sosta per carico o scarico (min)<input name="sosta" inputMode="numeric" required defaultValue={azienda.minutiSosta} key={`s${azienda.minutiSosta}`} /></label>
        <label className="campo">Telefono dell’ufficio<input name="telefono" type="tel" placeholder="0386 123456" defaultValue={azienda.telefono ? mostraTelefono(azienda.telefono) : ""} key={azienda.telefono} /></label>
        <button className="btn primario" disabled={occupato}>Salva</button>
      </form>
      <p className="tenue">Se inserisci il telefono, gli autisti vedono il pulsante “Chiama l’ufficio”.</p>
      {mezzi.length > 0 && (
        <div className="riquadro"><table>
          <thead><tr><th>Mezzo</th><th>Allestimento</th><th className="num">Portata</th><th>Costo specifico (€/km)</th></tr></thead>
          <tbody>{mezzi.map((m) => (
            <tr key={m.id}><td>{m.targa} {m.simulato && <span className="etichetta sim">Simulazione</span>}</td><td>{maiuscola(m.tipo)}</td><td className="num">{m.portata.toLocaleString("it-IT")} t</td>
              <td><form className="righe" onSubmit={(e) => salvaMezzo(e, m.id)}><input className="cella-input" name="costo" inputMode="decimal" aria-label={`Costo al km di ${m.targa}`} placeholder={it(azienda.costoKmMit)} defaultValue={it(m.costoKmMit)} key={m.costoKmMit} /><button className="btn" disabled={occupato}>Salva</button></form></td></tr>))}</tbody>
        </table></div>
      )}
      {mezzi.length > 0 && <p className="tenue">Se il costo specifico è vuoto vale quello aziendale.</p>}
    </section>
  );
}

type Utente = { id: string; nome: string; email: string; telefono: string | null; ruolo: Ruolo; attivo: boolean };
export function GestioneUtenti({ utenti, io }: { utenti: Utente[]; io: string }) {
  const { occupato, esegui, avviso } = useAzione();
  const [reimposta, setReimposta] = useState<string | null>(null);
  const modifica = (id: string, d: object, ok: string) => esegui(() => chiama(`/api/admin/utenti/${id}`, "PATCH", d), ok);
  async function crea(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const modulo = e.currentTarget;
    if (await esegui(() => chiama("/api/admin/utenti", "POST", Object.fromEntries(new FormData(modulo))), "Utente creato. Comunicagli la password di persona.")) modulo.reset();
  }
  return (
    <section>
      <h2>Utenti</h2>
      <p className="tenue">Un account per persona: ogni approvazione resta collegata a chi l’ha fatta.</p>
      {avviso}
      <div className="riquadro"><table>
        <thead><tr><th>Nome</th><th>Email</th><th>Cellulare</th><th>Ruolo</th><th>Accesso</th><th>Password</th></tr></thead>
        <tbody>{utenti.map((u) => (
          <tr key={u.id}><td>{u.nome}{u.id === io && <span className="tenue"> (tu)</span>}</td><td>{u.email}</td>
            <td><form className="righe" onSubmit={(e) => { e.preventDefault(); void modifica(u.id, { telefono: String(new FormData(e.currentTarget).get("telefono")) }, "Cellulare salvato."); }}><input className="cella-input" style={{ width: 130 }} name="telefono" type="tel" aria-label={`Cellulare di ${u.nome}`} defaultValue={u.telefono ? mostraTelefono(u.telefono) : ""} key={u.telefono} /><button className="btn" disabled={occupato}>Salva</button></form></td>
            <td><select className="cella-input" style={{ width: 160 }} aria-label={`Ruolo di ${u.nome}`} value={u.ruolo} disabled={occupato || u.id === io} onChange={(e) => modifica(u.id, { ruolo: e.target.value }, "Ruolo aggiornato.")}>{RUOLI.map((r) => <option key={r} value={r}>{NOME_RUOLO[r]}</option>)}</select></td>
            <td>{u.id === io ? "Attivo" : <button className="btn" disabled={occupato} onClick={() => modifica(u.id, { attivo: !u.attivo }, u.attivo ? "Utente disattivato e disconnesso." : "Utente riattivato.")}>{u.attivo ? "Disattiva" : "Riattiva"}</button>}</td>
            <td>{reimposta === u.id ? (
              <form className="righe" onSubmit={async (e) => { e.preventDefault(); if (await modifica(u.id, { password: String(new FormData(e.currentTarget).get("password")) }, "Password cambiata. Le sessioni aperte sono state chiuse.")) setReimposta(null); }}>
                <input className="cella-input" style={{ width: 170 }} name="password" type="password" minLength={8} required autoFocus autoComplete="new-password" aria-label={`Nuova password di ${u.nome}`} /><button className="btn" disabled={occupato}>Salva</button>
              </form>) : <button className="btn testo" onClick={() => setReimposta(u.id)}>Cambia password</button>}</td></tr>))}</tbody>
      </table></div>
      <form className="riquadro dentro" onSubmit={crea} style={{ display: "grid", gap: 12 }}>
        <h3>Nuovo utente</h3>
        <div className="griglia">
          <label className="campo">Nome<input name="nome" required /></label><label className="campo">Email<input name="email" type="email" required autoComplete="off" /></label>
          <label className="campo">Ruolo<select name="ruolo" defaultValue="TRAFFICO">{RUOLI.map((r) => <option key={r} value={r}>{NOME_RUOLO[r]}</option>)}</select></label>
          <label className="campo">Cellulare per WhatsApp<input name="telefono" type="tel" autoComplete="off" /></label>
          <label className="campo">Password iniziale<input name="password" type="password" minLength={8} required autoComplete="new-password" /><small>Almeno 8 caratteri</small></label>
        </div>
        <div><button className="btn primario" disabled={occupato}>Crea utente</button></div>
      </form>
    </section>
  );
}

export function DatiDiProva() {
  const { occupato, esegui, avviso } = useAzione();
  return (
    <section>
      <h2>Dati di prova</h2>
      <p className="tenue">Viaggi e carichi inventati del Basso Mantovano, su parametri MIT. NON sono dati reali e restano separati dai tuoi.</p>
      {avviso}
      <div className="righe">
        <button className="btn simula" disabled={occupato} onClick={() => { if (confirm("Ricaricare i dati di prova? Le prove già fatte si azzerano, i dati veri restano.")) void esegui(() => chiama("/api/simulazione", "POST"), "Dati di prova caricati."); }}>Carica seed Basso Mantovano (simulazione)</button>
        <button className="btn testo" disabled={occupato} onClick={() => esegui(() => chiama("/api/simulazione", "DELETE"), "Dati di prova tolti.")}>Togli i dati di prova</button>
      </div>
    </section>
  );
}
