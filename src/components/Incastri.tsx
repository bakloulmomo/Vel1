"use client";
import { useState, type FormEvent } from "react";
import { giorno, giornoOra, ora, orario } from "@/lib/date";
import { durata, euro, euroTondi, km } from "@/lib/formati";
import { linkWhatsapp, mostraTelefono } from "@/lib/telefono";
import type { AutistaDto, CalcoloDto, IncastroDto, Motivo } from "@/lib/tipi";

const MOTIVI: Record<Motivo, string> = {
  ALLESTIMENTO: "per un altro tipo di camion", PORTATA: "troppo pesanti", FINESTRA_RITIRO: "da caricare troppo presto", FINESTRA_CONSEGNA: "impossibili da consegnare in tempo",
  RIENTRO_TARDIVO: "farebbero rientrare troppo tardi", CRONOTACHIGRAFO: "oltre le ore di guida", MARGINE_NON_POSITIVO: "in perdita",
};
export function Esclusi({ c }: { c: CalcoloDto }) {
  const voci = Object.entries(c.esclusi) as [Motivo, number][];
  if (!voci.length && !c.nonCompetitivi) return null;
  return <details className="extra"><summary>Perché non vedo gli altri carichi?</summary><ul>{voci.map(([m, n]) => <li key={m}>{n} {MOTIVI[m]}</li>)}{c.nonCompetitivi > 0 && <li>{c.nonCompetitivi} con un guadagno più basso di questi</li>}</ul></details>;
}

/** Una frase sola al posto di due numeri tecnici. */
function stradaInPiu(i: IncastroDto) {
  if (i.deviazioneKm < 1) return "Quasi nessuna strada in più";
  return `${Math.round(i.deviazioneKm)} km in più${i.minutiExtra >= 1 ? `, ${durata(i.minutiExtra)} di guida in più` : ""}`;
}

export function Proposta({ i, migliore, attiva, occupato, mostra, assegna, scarta }: { i: IncastroDto; migliore: boolean; attiva: boolean; occupato: boolean; mostra: () => void; assegna: () => void; scarta: () => void }) {
  const c = i.carico;
  return (
    <li className={`proposta ${attiva ? "attiva" : ""}`} onClick={mostra}>
      <div className="proposta-testo">
        {migliore && <span className="etichetta verde">Consigliato</span>}
        <h3><button className="solo-testo" aria-pressed={attiva} onClick={mostra}>{c.ritiro.localita} → {c.consegna.localita}</button></h3>
        <p>{c.descrizione}, {c.pesoTon.toLocaleString("it-IT")} t</p>
        <p className="tenue">{stradaInPiu(i)}</p>
        {i.cronotachigrafo === "AL_LIMITE" && <p className="attenzione">Ore di guida al limite: resta meno di mezz’ora</p>}
        {i.fontePercorso === "STIMA" && <p className="attenzione">Distanza stimata: controllala su Google Maps</p>}
      </div>
      <div className="proposta-azione">
        <p className="guadagno"><strong>{euroTondi(i.margineNettoEur)}</strong> di guadagno stimato</p>
        <button className={`btn grande ${migliore ? "primario" : ""}`} disabled={occupato} onClick={(e) => { e.stopPropagation(); assegna(); }}>Assegna</button>
      </div>
      <details className="extra" onClick={(e) => e.stopPropagation()}><summary>Dettagli</summary>
        <dl className="riepilogo">
          <dt>Carico a {c.ritiro.localita}</dt><dd>{orario(c.ritiroDal, c.ritiroAl)}</dd><dt>Arrivo previsto</dt><dd>{giornoOra(i.arrivoRitiro)}</dd>
          <dt>Scarico a {c.consegna.localita}</dt><dd>{orario(c.consegnaDal, c.consegnaAl)}</dd><dt>Arrivo previsto</dt><dd>{giornoOra(i.arrivoConsegna)}</dd>
          <dt>Rientro previsto</dt><dd>{giornoOra(i.arrivoRientro)}</dd>
          {c.cliente && <><dt>Cliente</dt><dd>{c.cliente}</dd></>}
          <dt>Compenso</dt><dd>{euro(i.ricavoStimatoEur)}</dd><dt>Costo dei km in più ({i.costoKmMit.toLocaleString("it-IT")} €/km, base MIT)</dt><dd>−{euro(i.costoExtraEur)}</dd><dt>Guadagno stimato</dt><dd>{euro(i.margineNettoEur)}</dd>
          <dt>Km a vuoto evitati</dt><dd>{km(i.kmVuotoEvitati)}</dd>
        </dl>
        <div className="righe"><a className="btn" href={i.linkMaps} target="_blank" rel="noreferrer">Vedi su Google Maps</a><button className="btn testo" disabled={occupato} onClick={scarta}>Non proporlo più</button></div>
      </details>
    </li>
  );
}

export function Avviso({ i, autisti, autistaId, occupato, scegliAutista, salvaTelefono, aperto, copia, annulla, prossimo }: {
  i: IncastroDto; autisti: AutistaDto[]; autistaId: string | null; occupato: boolean; scegliAutista: (id: string | null) => void; salvaTelefono: (id: string, t: string) => void;
  aperto: () => void; copia: () => void; annulla: () => void; prossimo: (() => void) | null;
}) {
  const [modifica, setModifica] = useState(false);
  const autista = autisti.find((a) => a.id === autistaId), testo = i.messaggioWhatsapp ?? "";
  const numero = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); salvaTelefono(autista!.id, String(new FormData(e.currentTarget).get("telefono"))); setModifica(false); };
  return (
    <div className="pila">
      <div className="assegnato"><p><strong>Assegnato: {i.carico.ritiro.localita} → {i.carico.consegna.localita}</strong><br />{i.carico.descrizione}, {i.carico.pesoTon.toLocaleString("it-IT")} t. Guadagno stimato {euroTondi(i.margineNettoEur)}.</p><button className="btn testo" disabled={occupato} onClick={annulla}>Cambia carico</button></div>
      <h2>3. Avvisa l’autista</h2>
      <label className="campo stretto">Chi guida?<select disabled={occupato} value={autistaId ?? ""} onChange={(e) => scegliAutista(e.target.value || null)}><option value="">Scegli l’autista</option>{autisti.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
      {autista && (!autista.telefono || modifica) && (
        <form className="righe basso" onSubmit={numero}><label className="campo stretto">Cellulare di {autista.nome}<input name="telefono" type="tel" required autoComplete="off" placeholder="333 1234567" defaultValue={autista.telefono ? mostraTelefono(autista.telefono) : ""} /></label><button className="btn grande" disabled={occupato}>Salva numero</button></form>
      )}
      {autista?.telefono && !modifica && <p className="tenue">Il messaggio va al {mostraTelefono(autista.telefono)}. <button className="btn testo" onClick={() => setModifica(true)}>Cambia numero</button></p>}
      {autista?.telefono && !modifica
        ? <a className="btn whatsapp grande" href={linkWhatsapp(testo, autista.telefono)} target="_blank" rel="noreferrer" onClick={aperto}>Invia su WhatsApp a {autista.nome}</a>
        : <a className="btn grande" href={linkWhatsapp(testo)} target="_blank" rel="noreferrer" onClick={aperto}>Apri WhatsApp e scegli tu il contatto</a>}
      {i.avvisatoIl && <div className="avviso ok fila" role="status"><span>WhatsApp aperto {giorno(i.avvisatoIl)} alle {ora(i.avvisatoIl)}. Controlla di aver premuto Invia.</span>{prossimo && <button className="btn" onClick={prossimo}>Prossimo camion</button>}</div>}
      <details className="extra"><summary>Leggi il messaggio</summary><pre>{testo}</pre></details>
      <div className="righe"><button className="btn" onClick={copia}>Copia messaggio</button><a className="btn" href={i.linkMaps} target="_blank" rel="noreferrer">Vedi su Google Maps</a></div>
    </div>
  );
}
