import { api, idDa } from "@/lib/api";
import { eliminaCarico } from "@/lib/repo/dati";
export const DELETE = api(["ADMIN", "TRAFFICO"], ({ db, ctx, params }) => eliminaCarico(db, ctx, idDa(params)));
