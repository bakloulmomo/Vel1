import { api, idDa } from "@/lib/api";
import { calcolaIncastri } from "@/lib/repo/incastri";
export const maxDuration = 120;
export const POST = api(["ADMIN", "TRAFFICO"], ({ db, ctx, params }) => calcolaIncastri(db, ctx, idDa(params)));
