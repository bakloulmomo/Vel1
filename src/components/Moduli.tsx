"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { chiama, messaggioErrore } from "@/lib/chiama";
import { maiuscola } from "@/lib/formati";
import { ALLESTIMENTI, type AutistaDto, type EsitoImport } from "@/lib/tipi";
import { CampoLuogo, leggiLuogo } from "./CampoLuogo";
import { Finestra } from "./Finestra";

export function FinestraImport({ chiudi, fatto }: { chiudi: () => void; fatto: () => void }) {
  const [tipo, setTipo] = useState<"VIAGGI" | "CARICHI">("VIAGGI");
  const [esito, setEsito] = useState<EsitoImport | null>(null), [errore, setErrore] = useState(""), [attesa, setAttesa] = useState(false);
  async function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAttesa(true); setErrore(""); setEsito(null);
    try { setEsito(await chiama<EsitoImport>(`/api/import?tipo=${tipo}`, "POST", new FormData(e.currentTarget))); fatto(); }
    catch (x) { setErrore(messaggioErrore(x)); } finally { setAttesa(false); }
  }
  return (
    <Finestra titolo="Importa da Excel" chiudi={chiudi}>
      <form onSubmit={invia} className="pila">
        <fieldset className="scelta"><legend>Cosa contiene il file?</legend>
          {(["VIAGGI", "CARICHI"] as const).map((t) => <label key={t}><input type="radio" name="tipo" checked={tipo === t} onChange={() => { setTipo(t); setEsito(null); }} />{t === "VIAGGI" ? "I viaggi dei camion" : "I carichi da trasportare"}</label>)}
        </fieldset>
        <p>Prima volta? <a href={`/api/import?tipo=${tipo}`} download>Scarica il modello da compilare</a> con Excel.</p>
        <label className="campo">File Excel (.xlsx) o CSV<input name="file" type="file" accept=".csv,.xlsx" required /></label>
        {errore && <p className="avviso errore" role="alert">{errore}</p>}
        {esito && (
          <div className={`avviso ${esito.scarti.length ? "" : "ok"}`} role="status">
            <p><strong>Righe importate: {esito.importate}{esito.scarti.length > 0 && `, scartate: ${esito.scarti.length}`}.</strong></p>
            {esito.scarti.length > 0 && <ul className="scarti">{esito.scarti.map((s) => <li key={s.riga}>Riga {s.riga}: {s.motivo}</li>)}</ul>}
          </div>
        )}
        <button className="btn primario grande" disabled={attesa}>{attesa ? "Importazione…" : "Importa"}</button>
      </form>
    </Finestra>
  );
}

type Valori = Record<string, string>;
function useModulo(iniziali: Valori) {
  const [v, setV] = useState(iniziali), [errore, setErrore] = useState(""), [attesa, setAttesa] = useState(false);
  const metti = (d: Valori) => setV((x) => ({ ...x, ...d }));
  const campo = (nome: string) => ({ value: v[nome] ?? "", onChange: (e: { target: { value: string } }) => metti({ [nome]: e.target.value }) });
  async function esegui(f: () => Promise<void>) {
    setAttesa(true); setErrore("");
    try { await f(); } catch (x) { setErrore(messaggioErrore(x)); } finally { setAttesa(false); }
  }
  return { v, metti, campo, errore, attesa, esegui };
}
const momento = (giorno = "", ora = "") => (giorno && ora ? `${giorno}T${ora}` : "");
const Allestimento = (p: { value: string; onChange: (e: { target: { value: string } }) => void }) => (
  <label className="campo">Tipo di camion<select {...p} required><option value="">Scegli</option>{ALLESTIMENTI.map((a) => <option key={a} value={a}>{maiuscola(a)}</option>)}</select></label>
);
const Prova = () => <p className="avviso">Stai usando i dati di prova: anche questo sarà un dato di prova.</p>;

export function FinestraCarico({ ai, prova, chiudi, fatto }: { ai: boolean; prova: boolean; chiudi: () => void; fatto: () => void }) {
  const { v, metti, campo, errore, attesa, esegui } = useModulo({});
  const [testo, setTesto] = useState(""), [bozza, setBozza] = useState(false);

  const estrai = () => esegui(async () => {
    const b = await chiama<Record<string, string | number | null>>("/api/ai/estrai-carico", "POST", { testo });
    const d: Valori = {};
    for (const k of ["descrizione", "cliente", "tipo_allestimento", "peso_ton", "ricavo_stimato_eur", "indirizzo_ritiro", "indirizzo_consegna"]) if (b[k] != null) d[k] = String(b[k]).replace(/^(\d+)\.(\d+)$/, "$1,$2");
    for (const t of ["ritiro", "consegna"]) {
      const luogo = [b[`localita_${t}`], b[`cap_${t}`]].filter(Boolean).join(" ");
      if (luogo) d[`luogo_${t}`] = luogo;
      const [dal, al] = [b[`${t}_dal`], b[`${t}_al`]].map((x) => String(x ?? "").split("T"));
      if (dal?.[0]) { d[`giorno_${t}`] = dal[0]; d[`dalle_${t}`] = dal[1]?.slice(0, 5) ?? ""; }
      if (al?.[1]) d[`alle_${t}`] = al[1].slice(0, 5);
    }
    metti(d); setBozza(true); // ciò che il testo non dice resta vuoto
  });
  const salva = (e: FormEvent) => {
    e.preventDefault();
    void esegui(async () => {
      const corpo: Valori = { ...v };
      for (const t of ["ritiro", "consegna"]) {
        const { cap, localita } = leggiLuogo(v[`luogo_${t}`] ?? "");
        const g = v[`giorno_${t}`] || v.giorno_ritiro;
        Object.assign(corpo, { [`cap_${t}`]: cap, [`localita_${t}`]: localita, [`${t}_dal`]: momento(g, v[`dalle_${t}`]), [`${t}_al`]: momento(g, v[`alle_${t}`]) });
      }
      await chiama("/api/carichi", "POST", corpo);
      fatto(); chiudi();
    });
  };
  const blocco = (t: "ritiro" | "consegna", titolo: string, giorno: ReactNode) => (
    <fieldset><legend>{titolo}</legend><div className="griglia">
      <CampoLuogo etichetta="Località" valore={v[`luogo_${t}`] ?? ""} cambia={(x) => metti({ [`luogo_${t}`]: x })} />
      <label className="campo">Via e numero (facoltativo)<input {...campo(`indirizzo_${t}`)} /></label>
      {giorno}
      <div className="coppia"><label className="campo">Dalle<input type="time" required {...campo(`dalle_${t}`)} /></label><label className="campo">Alle<input type="time" required {...campo(`alle_${t}`)} /></label></div>
    </div></fieldset>
  );
  return (
    <Finestra titolo="Aggiungi un carico" chiudi={chiudi}>
      {prova && <Prova />}
      {ai && (
        <details className="extra"><summary>Compila da un’email o un messaggio</summary><div className="pila">
          <label className="campo">Incolla qui il testo<textarea rows={4} value={testo} maxLength={8000} onChange={(e) => setTesto(e.target.value)} /><small>Il testo viene inviato ad Anthropic per leggere i dati. Nulla viene salvato finché non confermi.</small></label>
          <button type="button" className="btn" disabled={attesa || testo.trim().length < 10} onClick={estrai}>{attesa ? "Lettura…" : "Compila"}</button>
        </div></details>
      )}
      {bozza && <p className="avviso" role="status">Campi compilati dal testo. Controllali uno per uno prima di salvare.</p>}
      <form onSubmit={salva} className="pila">
        {blocco("ritiro", "Dove si carica", <label className="campo">Giorno<input type="date" required {...campo("giorno_ritiro")} /></label>)}
        {blocco("consegna", "Dove si scarica", <label className="campo">Giorno<input type="date" value={v.giorno_consegna || v.giorno_ritiro || ""} required onChange={campo("giorno_consegna").onChange} /></label>)}
        <fieldset><legend>La merce</legend><div className="griglia">
          <label className="campo">Cosa si trasporta<input {...campo("descrizione")} required /></label>
          <Allestimento {...campo("tipo_allestimento")} />
          <label className="campo">Peso in tonnellate<input {...campo("peso_ton")} required inputMode="decimal" /></label>
          <label className="campo">Compenso in euro<input {...campo("ricavo_stimato_eur")} required inputMode="decimal" /></label>
          <label className="campo">Cliente (facoltativo)<input {...campo("cliente")} /></label>
          <label className="campo">Vostro riferimento (facoltativo)<input {...campo("riferimento")} /></label>
        </div></fieldset>
        {errore && <p className="avviso errore" role="alert">{errore}</p>}
        <button className="btn primario grande" disabled={attesa}>{attesa ? "Attendi…" : "Salva carico"}</button>
      </form>
    </Finestra>
  );
}

export function FinestraViaggio({ targhe, autisti, base, prova, chiudi, fatto }: { targhe: string[]; autisti: AutistaDto[]; base: string; prova: boolean; chiudi: () => void; fatto: () => void }) {
  const { v, metti, campo, errore, attesa, esegui } = useModulo({ rientro: base, copertura: "VUOTO" });
  const targa = (v.targa ?? "").toUpperCase().replace(/[\s-]/g, "");
  const nuovo = targa.length >= 5 && !targhe.includes(targa);
  const salva = (e: FormEvent) => {
    e.preventDefault();
    void esegui(async () => {
      const s = leggiLuogo(v.scarico ?? ""), r = leggiLuogo(v.rientro ?? "");
      await chiama("/api/viaggi", "POST", {
        targa, tipo_allestimento: v.tipo, portata_max_ton: v.portata, cap_scarico: s.cap, localita_scarico: s.localita, cap_rientro: r.cap, localita_rientro: r.localita,
        disponibile_dal: momento(v.giorno, v.ora), rientro_entro: momento(v.giorno, v.entro), ore_guida_residue: v.guida, copertura: v.copertura, portata_residua_ton: v.libere, autista_id: v.autista,
      });
      fatto(); chiudi();
    });
  };
  return (
    <Finestra titolo="Aggiungi un viaggio" chiudi={chiudi}>
      {prova && <Prova />}
      <form onSubmit={salva} className="pila">
        <fieldset><legend>Il camion</legend><div className="griglia">
          <label className="campo">Targa<input {...campo("targa")} required list="targhe" autoComplete="off" /><datalist id="targhe">{targhe.map((t) => <option key={t} value={t} />)}</datalist></label>
          <label className="campo">Autista<select {...campo("autista")}><option value="">Da decidere</option>{autisti.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></label>
          {nuovo && <><Allestimento {...campo("tipo")} /><label className="campo">Portata in tonnellate<input {...campo("portata")} required inputMode="decimal" /><small>Targa nuova: serve solo la prima volta.</small></label></>}
        </div></fieldset>
        <fieldset><legend>Il ritorno</legend><div className="griglia">
          <CampoLuogo etichetta="Dove finisce di scaricare" valore={v.scarico ?? ""} cambia={(x) => metti({ scarico: x })} />
          <CampoLuogo etichetta="Dove deve tornare" valore={v.rientro ?? ""} cambia={(x) => metti({ rientro: x })} />
          <label className="campo">Giorno<input type="date" required {...campo("giorno")} /></label>
          <div className="coppia"><label className="campo">Libero dalle<input type="time" required {...campo("ora")} /></label><label className="campo">Rientro entro (facoltativo)<input type="time" {...campo("entro")} /></label></div>
          <label className="campo">Ore di guida rimaste quel giorno<input {...campo("guida")} required inputMode="decimal" placeholder="Es. 5,5" /></label>
          <label className="campo">Come torna<select {...campo("copertura")}><option value="VUOTO">Vuoto</option><option value="PARZIALE">Con un po’ di spazio libero</option></select></label>
          {v.copertura === "PARZIALE" && <label className="campo">Tonnellate ancora libere<input {...campo("libere")} required inputMode="decimal" /></label>}
        </div></fieldset>
        {errore && <p className="avviso errore" role="alert">{errore}</p>}
        <button className="btn primario grande" disabled={attesa}>{attesa ? "Attendi…" : "Salva viaggio"}</button>
      </form>
    </Finestra>
  );
}
