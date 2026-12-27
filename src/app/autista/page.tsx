import { AggiornaAlRitorno } from "@/components/AggiornaAlRitorno";
import { Barra } from "@/components/Barra";
import { getDb } from "@/db";
import { richiediPagina } from "@/lib/auth";
import { giornoParlato, ora } from "@/lib/date";
import { telefonoUfficio } from "@/lib/repo/admin";
import { viaggiAutista } from "@/lib/repo/viaggi";
import type { TappaDto, ViaggioAutistaDto } from "@/lib/tipi";

const AZIONE: Record<TappaDto["tipo"], string> = { SCARICO: "Finisci di scaricare a", RITIRO: "Carica a", CONSEGNA: "Consegna a", RIENTRO: "Torna a" };

function Viaggio({ v }: { v: ViaggioAutistaDto }) {
  return (
    <article>
      <header><h2>{giornoParlato(v.inizio)}, ore {ora(v.inizio)}</h2><p>Camion {v.targa}{v.simulato && <> <span className="etichetta sim">Simulazione</span></>}</p></header>
      <ol className="tappe">
        {v.tappe.map((t) => <li key={t.tipo}><span>{AZIONE[t.tipo]}</span><strong>{t.dove}</strong>{t.quando && <span>{t.quando}</span>}{t.nota && <span>{t.nota}</span>}</li>)}
      </ol>
      {v.situazione === "IN_ATTESA" && <p className="avviso">Per ora nessun carico per il ritorno. Se cambia, l’ufficio ti avvisa.</p>}
      <a className="btn-maps" href={v.linkMaps} target="_blank" rel="noreferrer">Percorri su Maps</a>
      <p className="tenue nota-maps">Maps non conosce i divieti per i camion: segui sempre i cartelli.</p>
    </article>
  );
}

export default async function Pagina() {
  const ctx = await richiediPagina("AUTISTA");
  const db = await getDb();
  const [viaggi, telefono] = await Promise.all([viaggiAutista(db, ctx), telefonoUfficio(db, ctx)]);
  const daFare = viaggi.filter((v) => !v.fatto).reverse(), fatti = viaggi.filter((v) => v.fatto);
  return (
    <>
      <AggiornaAlRitorno />
      <Barra utente={{ nome: ctx.nome, ruolo: ctx.ruolo, azienda: ctx.azienda }} attiva="autista" />
      <main className="autista">
        <h1>I tuoi viaggi</h1>
        {daFare.map((v) => <Viaggio key={v.id} v={v} />)}
        {!daFare.length && <p>Nessun viaggio da fare. Quando l’ufficio te ne dà uno, lo trovi qui.</p>}
        {telefono && <a className="btn-chiama" href={`tel:+${telefono}`}>Chiama l’ufficio</a>}
        {fatti.length > 0 && (
          <details className="fatti"><summary>Viaggi già fatti ({fatti.length})</summary>
            <ul>{fatti.map((v) => <li key={v.id}><strong>{v.tappe[0]!.dove} → {v.tappe.at(-1)!.dove}</strong><span>{giornoParlato(v.inizio)}, camion {v.targa}</span></li>)}</ul>
          </details>
        )}
      </main>
    </>
  );
}
