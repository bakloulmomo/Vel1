"use client";
import { useEffect, useRef, type ReactNode } from "react";
/** <dialog> nativo: focus intrappolato, Esc e sfondo gestiti dal browser. */
export function Finestra({ titolo, chiudi, children }: { titolo: string; chiudi: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); chiudi(); }} aria-label={titolo}>
      <div>
        <div className="righe" style={{ justifyContent: "space-between" }}><h2>{titolo}</h2><button type="button" className="btn testo" onClick={chiudi}>Chiudi</button></div>
        {children}
      </div>
    </dialog>
  );
}
