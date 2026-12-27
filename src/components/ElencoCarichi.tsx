"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { chiama, messaggioErrore } from "@/lib/chiama";
import { orario } from "@/lib/date";
import { euro, maiuscola } from "@/lib/formati";
import type { CaricoDto } from "@/lib/tipi";
import { FinestraCarico } from "./Moduli";

export function ElencoCarichi({ carichi, ai, prova }: { carichi: CaricoDto[]; ai: boolean; prova: boolean }) {
  const router = useRouter();
  const [aperta, setAperta] = useState(false), [errore, setErrore] = useState(""), [occupato, setOccupato] = useState(false);
  async function elimina(c: CaricoDto) {
    if (!confirm(`Eliminare il carico ${c.ritiro} → ${c.consegna} (${c.descrizione})?`)) return;
    setOccupato(true); setErrore("");
    try { await chiama(`/api/carichi/${c.id}`, "DELETE"); } catch (e) { setErrore(messaggioErrore(e)); }
    setOccupato(false); router.refresh();
  }
  return (
    <main className="pagina">
      <section>
        <div className="righe divisi"><h1>Carichi da trasportare</h1><button className="btn primario grande" onClick={() => setAperta(true)}>Aggiungi carico</button></div>
        {errore && <p className="avviso errore" role="alert">{errore}</p>}
        {carichi.length ? (
          <div className="riquadro"><table>
            <thead><tr><th>Percorso</th><th>Merce</th><th>Si carica</th><th className="num">Compenso</th><th>Stato</th><th><span className="nascosto">Azioni</span></th></tr></thead>
            <tbody>{carichi.map((c) => (
              <tr key={c.id}><td><strong>{c.ritiro} → {c.consegna}</strong><br /><span className="tenue">{c.riferimento}</span> {c.simulato && <span className="etichetta sim">Simulazione</span>}</td>
                <td>{c.descrizione}, {c.pesoTon.toLocaleString("it-IT")} t<br /><span className="tenue">{maiuscola(c.tipoAllestimento)}</span></td><td>{orario(c.ritiroDal, c.ritiroAl)}</td><td className="num">{euro(c.ricavoStimatoEur)}</td>
                <td>{c.assegnato ? <span className="etichetta verde">Assegnato</span> : c.scaduto ? <span className="etichetta grigio">Scaduto</span> : "Libero"}</td>
                <td>{!c.assegnato && <button className="btn testo" disabled={occupato} onClick={() => elimina(c)}>Elimina</button>}</td></tr>))}</tbody>
          </table></div>
        ) : <p>Nessun carico. Aggiungine uno a mano o importali da Excel dalla pagina Camion.</p>}
      </section>
      {aperta && <FinestraCarico ai={ai} prova={prova} chiudi={() => setAperta(false)} fatto={() => router.refresh()} />}
    </main>
  );
}
