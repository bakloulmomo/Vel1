export type Tappa = { indirizzo?: string | null; cap: string; localita: string };

const testo = (t: Tappa) => [t.indirizzo?.replaceAll("|", " "), `${t.cap} ${t.localita}`, "Italia"].filter(Boolean).join(", ");

/**
 * Link ufficiale "Maps URLs" (nessuna chiave API): apre l'app su telefono, il sito su computer.
 * Senza `partenza` Google parte dalla posizione attuale e avvia la navigazione. Massimo 3 tappe intermedie su telefono.
 */
export function linkMaps(tappe: Tappa[], partenza?: Tappa) {
  // Scarico e ritiro nello stesso paese: una tappa sola.
  const luoghi = tappe.map(testo).filter((t, n, tutti) => t !== tutti[n - 1]);
  const q = new URLSearchParams({ api: "1", travelmode: "driving", destination: luoghi.at(-1)! });
  if (luoghi.length > 1) q.set("waypoints", luoghi.slice(0, -1).join("|"));
  if (partenza) q.set("origin", testo(partenza));
  else q.set("dir_action", "navigate");
  return `https://www.google.com/maps/dir/?${q}`;
}
