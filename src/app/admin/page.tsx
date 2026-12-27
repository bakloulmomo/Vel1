import Link from "next/link";
import { getDb } from "@/db";
import { Barra } from "@/components/Barra";
import { ConfigurazioneCosti, DatiDiProva, GestioneUtenti } from "@/components/Amministrazione";
import { richiediPagina } from "@/lib/auth";
import { RIFERIMENTO_MIT } from "@/lib/costi-mit";
import { giornoOra } from "@/lib/date";
import { euro, km } from "@/lib/formati";
import { configurazione, elencaUtenti, haDatiReali, kpi } from "@/lib/repo/admin";
import { ultimiImport } from "@/lib/repo/dati";

export default async function Pagina({ searchParams }: { searchParams: Promise<{ dati?: string; periodo?: string }> }) {
  const ctx = await richiediPagina("ADMIN");
  const db = await getDb();
  const q = await searchParams;
  const simulato = q.dati ? q.dati === "simulazione" : !(await haDatiReali(db, ctx));
  const tutto = q.periodo === "tutto";
  const [k, { azienda, flotta }, utenti, importazioni] = await Promise.all([
    kpi(db, ctx, simulato, tutto ? null : 30), configurazione(db, ctx), elencaUtenti(db, ctx), ultimiImport(db, ctx),
  ]);
  const link = (dati: boolean, t: boolean) => `/admin?dati=${dati ? "simulazione" : "reali"}&periodo=${t ? "tutto" : "30"}`;
  return (
    <>
      <Barra utente={{ nome: ctx.nome, ruolo: ctx.ruolo, azienda: ctx.azienda }} attiva="admin" />
      <main className="pagina">
        <section>
          <div className="righe" style={{ justifyContent: "space-between" }}>
            <h1>Risultati</h1>
            <div className="righe">
              <div className="righe" role="group" aria-label="Dati">
                <Link className={`btn ${simulato ? "" : "primario"}`} href={link(false, tutto)} aria-current={!simulato || undefined}>Dati reali</Link>
                <Link className={`btn ${simulato ? "primario" : ""}`} href={link(true, tutto)} aria-current={simulato || undefined}>Simulazione</Link>
              </div>
              <Link className="btn testo" href={link(simulato, !tutto)}>{tutto ? "Mostra ultimi 30 giorni" : "Mostra tutto il periodo"}</Link>
            </div>
          </div>
          {simulato && <p className="avviso">Simulazione su parametri MIT: carichi e ricavi sono inventati, non sono risultati dell’azienda.</p>}
          <dl className="kpi">
            <div><dt>Km a vuoto evitati</dt><dd>{km(k.kmVuotoEvitati)}</dd><small>solo sui rientri che erano del tutto vuoti</small></div>
            <div><dt>Margine recuperato</dt><dd>{euro(k.margineEur)}</dd><small>stimato: ricavo meno costo della deviazione</small></div>
            <div><dt>Rientri coperti</dt><dd>{k.scoperti ? `${Math.round((k.coperti / k.scoperti) * 100)}%` : "–"}</dd><small>{k.coperti} su {k.scoperti} rientri scoperti, {tutto ? "tutto il periodo" : "ultimi 30 giorni"}</small></div>
          </dl>
          {k.approvati.length > 0 && (
            <div className="riquadro"><table>
              <thead><tr><th>Viaggio</th><th>Carico</th><th>Tratta</th><th className="num">Km a vuoto evitati</th><th className="num">Deviazione</th><th className="num">Margine</th><th>Approvato da</th></tr></thead>
              <tbody>{k.approvati.map((r) => <tr key={r.id}><td>{r.viaggio}</td><td>{r.carico}</td><td>{r.da} → {r.a}</td><td className="num">{km(r.km)}</td><td className="num">{km(r.deviazione)}</td><td className="num">{euro(r.margine)}</td><td>{r.chi}{r.quando && <span className="tenue">, {giornoOra(r.quando)}</span>}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>
        <ConfigurazioneCosti riferimento={RIFERIMENTO_MIT} azienda={{ costoKmMit: azienda.costoKmMit, minutiSosta: azienda.minutiSosta, telefono: azienda.telefono }}
          mezzi={flotta.map((m) => ({ id: m.id, targa: m.targa, tipo: m.tipoAllestimento, portata: m.portataMaxTon, costoKmMit: m.costoKmMit, simulato: m.simulato }))} />
        <GestioneUtenti utenti={utenti} io={ctx.utenteId} />
        <section>
          <h2>Ultimi import</h2>
          <p className="tenue">Si registrano solo autore, data e righe scartate. Il file non viene conservato.</p>
          {importazioni.length ? (
            <div className="riquadro"><table>
              <thead><tr><th>Quando</th><th>Chi</th><th>Tipo</th><th>File</th><th className="num">Importate</th><th className="num">Scartate</th></tr></thead>
              <tbody>{importazioni.map((r) => <tr key={r.id}><td>{giornoOra(r.creatoIl)}</td><td>{r.chi}</td><td>{r.tipo === "VIAGGI" ? "Viaggi" : "Carichi"}</td><td>{r.nomeFile}</td><td className="num">{r.righeImportate}</td><td className="num">{r.righeScartate}</td></tr>)}</tbody>
            </table></div>
          ) : <p>Nessun import finora.</p>}
        </section>
        <DatiDiProva />
      </main>
    </>
  );
}
