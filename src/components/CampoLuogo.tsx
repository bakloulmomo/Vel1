"use client";
import { useEffect, useId, useState } from "react";
import { chiama } from "@/lib/chiama";

type Luogo = { cap: string; localita: string; provincia: string };
/** Un solo campo per località e CAP, con suggerimenti: "Poggio Rusco (MN) 46025". */
export function CampoLuogo({ etichetta, valore, cambia }: { etichetta: string; valore: string; cambia: (v: string) => void }) {
  const id = useId();
  const [elenco, setElenco] = useState<Luogo[]>([]);
  useEffect(() => {
    if (valore.trim().length < 2 || /\d{5}$/.test(valore.trim())) return;
    let vivo = true;
    const t = setTimeout(() => chiama<Luogo[]>(`/api/luoghi?q=${encodeURIComponent(valore)}`).then((r) => { if (vivo) setElenco(r); }).catch(() => {}), 150);
    return () => { vivo = false; clearTimeout(t); };
  }, [valore]);
  return (
    <label className="campo">{etichetta}
      <input value={valore} onChange={(e) => cambia(e.target.value)} list={id} required autoComplete="off" placeholder="Scrivi il paese o il CAP" />
      <datalist id={id}>{elenco.map((l) => <option key={l.cap + l.localita} value={`${l.localita} (${l.provincia}) ${l.cap}`} />)}</datalist>
    </label>
  );
}

export function leggiLuogo(testo: string) {
  const t = testo.trim();
  const m = /^(.*?)\s*(?:\([A-Z]{2}\))?\s*(\d{5})$/.exec(t);
  return m ? { cap: m[2]!, localita: m[1]! } : { cap: "", localita: t };
}
