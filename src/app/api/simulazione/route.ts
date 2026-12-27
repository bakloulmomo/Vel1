import { api } from "@/lib/api";
import { caricaSimulazione, rimuoviSimulazione } from "@/lib/repo/dati";
export const POST = api(["ADMIN", "TRAFFICO"], ({ db, ctx }) => caricaSimulazione(db, ctx));
export const DELETE = api(["ADMIN", "TRAFFICO"], ({ db, ctx }) => rimuoviSimulazione(db, ctx));
