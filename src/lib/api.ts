import { ZodError } from "zod";
import { getDb, type Db } from "@/db";
import { utenteCorrente } from "./auth";
import { ErroreApp } from "./errori";
import type { Contesto, Ruolo } from "./tipi";

type Params = Record<string, string>;
type Gestore = (a: { req: Request; db: Db; ctx: Contesto; params: Params }) => Promise<unknown>;

/** Ogni API protetta passa da qui: origine, sessione, ruolo, errori. Ruoli obbligatori per firma. */
export function api(ruoli: Ruolo[], gestore: Gestore) {
  return async (req: Request, segmento: { params: Promise<Params> }) =>
    rispondi(async () => {
      verificaOrigine(req);
      const ctx = await utenteCorrente();
      if (!ctx) throw new ErroreApp(401, "Sessione scaduta: accedi di nuovo");
      if (!ruoli.includes(ctx.ruolo)) throw new ErroreApp(403, "Operazione non consentita per il tuo ruolo");
      return gestore({ req, db: await getDb(), ctx, params: await segmento.params });
    });
}

export async function rispondi(f: () => Promise<unknown>): Promise<Response> {
  try {
    const r = await f();
    return r instanceof Response ? r : Response.json(r ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof ErroreApp) return Response.json({ errore: e.message }, { status: e.stato });
    if (e instanceof ZodError) return Response.json({ errore: e.issues.map((i) => i.message).join("; ") }, { status: 400 });
    if (e instanceof SyntaxError) return Response.json({ errore: "Richiesta non valida" }, { status: 400 });
    console.error(e);
    return Response.json({ errore: "Errore interno. Riprova." }, { status: 500 });
  }
}

/** Difesa CSRF in aggiunta a SameSite=Lax. */
export function verificaOrigine(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origine = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origine && URL.canParse(origine) && new URL(origine).host === host) return;
  throw new ErroreApp(403, "Origine della richiesta non valida");
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function idDa(params: Params) {
  if (!UUID.test(params.id ?? "")) throw new ErroreApp(404, "Elemento non trovato");
  return params.id!;
}
