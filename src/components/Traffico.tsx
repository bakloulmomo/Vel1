"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { chiama, messaggioErrore } from "@/lib/chiama";
import { giornoParlato, ora } from "@/lib/date";
import { maiuscola } from "@/lib/formati";
import { ALLESTIMENTI, type AutistaDto, type CalcoloDto, type RientroDto, type Ruolo } from "@/lib/tipi";
import { Barra } from "./Barra";
import { Avviso, Esclusi, Proposta } from "./Incastri";
import { Mappa } from "./Mappa";
import { FinestraCarico, FinestraImport, FinestraViaggio } from "./Moduli";

type Props = { rientri: RientroDto[]; autisti: AutistaDto[]; targhe: string[]; base: string; prova: boolean; ai: boolean; urlTile: string; utente: { nome: string; ruolo: Ruolo; azienda: string } };

const STATO = {
  VUOTO: ["rosso", "Vuoto"], PARZIALE: ["ambra", "Con spazio libero"], AVVISARE: ["ambra", "Autista da avvisare"], FATTO: ["verde", "Fatto"],
} as const;
const statoDi = (r: RientroDto) => STATO[!r.coperto ? r.copertura : r.avvisatoIl ? "FATTO" : "AVVISARE"];

export function Traffico({ rientri, autisti, targhe, base, prova, ai, urlTile, utente }: Props) {
  const router = useRouter();
  const [vista, setVista] = useState<"aperti" | "sistemati">("aperti"), [tipo, setTipo] = useState("");
  const [scelto, setScelto] = useState<string | null>(null), [calcolo, setCalcolo] = useState<CalcoloDto | null>(null), [incastroId, setIncastroId] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false), [occupato, setOccupato] = useState(false), [errore, setErrore] = useState(""), [nota, setNota] = useState("");
  const [finestra, setFinestra] = useState<"import" | "carico" | "viaggio" | null>(null);
  const richiesta = useRef(0), dettaglio = useRef<HTMLElement>(null);

  const aperti = rientri.filter((r) => !r.coperto), sistemati = rientri.filter((r) => r.coperto);
  const elenco = rientri.filter((r) => (r.coperto === (vista === "sistemati") || r.id === scelto) && (!tipo || r.tipoAllestimento === tipo));
  const viaggio = rientri.find((r) => r.id === scelto), simulati = rientri.some((r) => r.simulato);
  const assegnato = calcolo?.approvato ? calcolo.incastri[0] : undefined;

  const calcola = useCallback(async (id: string) => {
    const n = ++richiesta.current; // vale solo la risposta dell'ultimo camion scelto
    setScelto(id); setCalcolo(null); setIncastroId(null); setAttesa(true); setErrore("");
    try {
      const c = await chiama<CalcoloDto>(`/api/viaggi/${id}/incastri`, "POST");
      if (n === richiesta.current) { setCalcolo(c); setIncastroId(c.incastri[0]?.id ?? null); }
    } catch (e) { if (n === richiesta.current) setErrore(messaggioErrore(e)); }
    finally { if (n === richiesta.current) setAttesa(false); }
  }, []);
  function apri(id: string) {
    setNota(""); void calcola(id);
    if (window.matchMedia("(max-width: 1000px)").matches) dettaglio.current?.scrollIntoView({ behavior: "smooth" });
  }
  const primo = aperti[0]?.id;
  useEffect(() => { if (!scelto && primo) void calcola(primo); }, [scelto, primo, calcola]);

  async function esegui(f: () => Promise<unknown>, ricalcola = true) {
    setOccupato(true); setErrore(""); setNota("");
    let problema = "";
    try { await f(); } catch (e) { problema = messaggioErrore(e); }
    router.refresh();
    if (ricalcola && scelto) await calcola(scelto);
    if (problema) setErrore(problema);
    setOccupato(false);
  }
  const decidi = (id: string, azione: string) => esegui(() => chiama(`/api/incastri/${id}`, "PATCH", { azione }));
  const simulazione = (metodo: "POST" | "DELETE") => esegui(async () => { await chiama("/api/simulazione", metodo); richiesta.current++; setScelto(null); setCalcolo(null); setIncastroId(null); }, false);
  const prossimo = aperti.find((r) => r.id !== scelto);

  return (
    <div className="traffico">
      <Barra utente={utente} attiva="traffico">
        <button className="btn" onClick={() => setFinestra("viaggio")}>Aggiungi viaggio</button>
        <button className="btn" onClick={() => setFinestra("carico")}>Aggiungi carico</button>
        <button className="btn" onClick={() => setFinestra("import")}>Importa da Excel</button>
      </Barra>
      {simulati && <p className="striscia"><strong>Simulazione su parametri MIT, NON dati reali.</strong> <button className="btn testo" disabled={occupato} onClick={() => { if (confirm("Togliere tutti i dati di prova? I dati veri restano.")) void simulazione("DELETE"); }}>Togli i dati di prova</button></p>}
      {!rientri.length ? (
        <main className="benvenuto">
          <h1>Nessun camion in elenco</h1>
          <p>Aggiungi i viaggi dei camion e i carichi da trasportare. L’app ti dice quale carico conviene a ogni camion che torna vuoto.</p>
          <button className="btn primario grande" onClick={() => setFinestra("import")}>Importa da Excel</button>
          <button className="btn grande" onClick={() => setFinestra("viaggio")}>Aggiungi un viaggio a mano</button>
          <button className="btn testo" disabled={occupato} onClick={() => simulazione("POST")}>Prova con dati di esempio: seed Basso Mantovano (simulazione)</button>
          {errore && <p className="avviso errore" role="alert">{errore}</p>}
        </main>
      ) : (
        <main>
          <section className="camion" aria-label="Scegli il camion">
            <h2>1. Scegli il camion</h2>
            <div className="schede-vista" role="group" aria-label="Quali camion mostrare">
              <button aria-pressed={vista === "aperti"} onClick={() => setVista("aperti")}>Da sistemare ({aperti.length})</button>
              <button aria-pressed={vista === "sistemati"} onClick={() => setVista("sistemati")}>Sistemati ({sistemati.length})</button>
            </div>
            <select className="cella-input" aria-label="Tipo di camion" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Tutti i tipi di camion</option>{ALLESTIMENTI.map((a) => <option key={a} value={a}>{maiuscola(a)}</option>)}</select>
            <ul className="elenco">
              {elenco.map((r, n) => {
                const g = giornoParlato(r.disponibileDal), [colore, nome] = statoDi(r);
                return (
                  <li key={r.id}>
                    {(n === 0 || giornoParlato(elenco[n - 1]!.disponibileDal) !== g) && <h3 className="giorno">{g}</h3>}
                    <button className={`riga ${colore}`} aria-current={r.id === scelto || undefined} onClick={() => apri(r.id)}>
                      <strong>{r.scarico} → {r.rientro}</strong><span>ore {ora(r.disponibileDal)}, {r.targa}</span><span className={`etichetta ${colore}`}>{nome}</span>
                    </button>
                  </li>
                );
              })}
              {!elenco.length && <li className="tenue">{vista === "aperti" ? "Nessun camion da sistemare." : "Ancora nessun camion sistemato."}</li>}
            </ul>
          </section>
          <section className="lavoro" ref={dettaglio} aria-label="Carico per il ritorno" aria-busy={attesa}>
            {errore && <p className="avviso errore" role="alert">{errore}</p>}
            {nota && <p className="avviso ok" role="status">{nota}</p>}
            {!viaggio ? <p>Scegli un camion dall’elenco.</p> : <>
              <header><h1>{viaggio.scarico} → {viaggio.rientro}</h1><p>Il camion {viaggio.targa} è libero {giornoParlato(viaggio.disponibileDal).toLowerCase()} alle {ora(viaggio.disponibileDal)}{viaggio.copertura === "PARZIALE" ? ` e ha ancora posto per ${viaggio.portataTon.toLocaleString("it-IT")} t` : " e torna vuoto"}.</p></header>
              {attesa && !calcolo && <p role="status">Cerco i carichi migliori…</p>}
              {assegnato && <Avviso key={assegnato.id} i={assegnato} autisti={autisti} autistaId={viaggio.autistaId} occupato={occupato}
                scegliAutista={(autistaId) => esegui(() => chiama(`/api/viaggi/${viaggio.id}`, "PATCH", { autistaId }), false)}
                salvaTelefono={(id, telefono) => esegui(() => chiama(`/api/autisti/${id}`, "PATCH", { telefono }), false)}
                aperto={() => decidi(assegnato.id, "avvisato")}
                copia={() => navigator.clipboard.writeText(assegnato.messaggioWhatsapp ?? "").then(() => setNota("Messaggio copiato."), () => setErrore("Copia non riuscita: apri “Leggi il messaggio” e selezionalo a mano."))}
                annulla={() => { if (!assegnato.avvisatoIl || confirm("L'autista potrebbe aver già ricevuto il messaggio: ricordati di avvisarlo. Cambiare carico?")) void decidi(assegnato.id, "annulla"); }}
                prossimo={prossimo ? () => { setVista("aperti"); apri(prossimo.id); } : null} />}
              {calcolo && !calcolo.approvato && <>
                <h2>2. Scegli il carico per il ritorno</h2>
                {calcolo.incastri.length ? (
                  <ul className="proposte">{calcolo.incastri.map((i, n) => <Proposta key={i.id} i={i} migliore={n === 0} attiva={i.id === incastroId} occupato={occupato} mostra={() => setIncastroId(i.id)} assegna={() => decidi(i.id, "approva")} scarta={() => decidi(i.id, "scarta")} />)}</ul>
                ) : <div className="avviso"><p><strong>Nessun carico adatto a questo camion.</strong></p><button className="btn" onClick={() => setFinestra("carico")}>Aggiungi un carico</button></div>}
                <Esclusi c={calcolo} />
                <button className="btn testo elimina" disabled={occupato} onClick={() => { if (confirm(`Eliminare il viaggio ${viaggio.scarico} → ${viaggio.rientro}?`)) void esegui(async () => { await chiama(`/api/viaggi/${viaggio.id}`, "DELETE"); richiesta.current++; setScelto(null); setCalcolo(null); }, false); }}>Elimina questo viaggio</button>
              </>}
            </>}
          </section>
          <Mappa calcolo={calcolo} incastroId={incastroId} urlTile={urlTile} />
        </main>
      )}
      {finestra === "import" && <FinestraImport chiudi={() => setFinestra(null)} fatto={() => { router.refresh(); if (scelto) void calcola(scelto); }} />}
      {finestra === "carico" && <FinestraCarico ai={ai} prova={prova} chiudi={() => setFinestra(null)} fatto={() => { router.refresh(); if (scelto) void calcola(scelto); setNota("Carico salvato. Se è adatto a questo camion lo trovi qui sotto."); }} />}
      {finestra === "viaggio" && <FinestraViaggio targhe={targhe} autisti={autisti} base={base} prova={prova} chiudi={() => setFinestra(null)} fatto={() => { router.refresh(); setVista("aperti"); setNota("Viaggio salvato: lo trovi nell’elenco a sinistra."); }} />}
    </div>
  );
}
