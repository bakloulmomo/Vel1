/** Chiamata alle API dal browser: errori sempre leggibili, sessione scaduta -> login. */
export async function chiama<T = unknown>(url: string, metodo: "GET" | "POST" | "PATCH" | "DELETE" = "GET", corpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      method: metodo, body: corpo === undefined ? undefined : corpo instanceof FormData ? corpo : JSON.stringify(corpo),
      headers: corpo === undefined || corpo instanceof FormData ? undefined : { "Content-Type": "application/json" },
    });
  } catch { throw new Error("Connessione assente. Controlla la rete e riprova."); }
  const dati = await r.json().catch(() => null);
  if (r.status === 401 && !url.startsWith("/api/auth/")) window.location.assign("/login");
  if (!r.ok) throw new Error(dati?.errore ?? "Errore imprevisto. Riprova.");
  return dati as T;
}
export const messaggioErrore = (e: unknown) => (e instanceof Error ? e.message : "Errore imprevisto");
