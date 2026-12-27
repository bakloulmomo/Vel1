import { z } from "zod";
import { api } from "@/lib/api";
import { creaAMano } from "@/lib/repo/dati";
import { elencaRientri } from "@/lib/repo/viaggi";
export const GET = api(["ADMIN", "TRAFFICO"], ({ db, ctx }) => elencaRientri(db, ctx));
export const POST = api(["ADMIN", "TRAFFICO"], async ({ req, db, ctx }) => creaAMano(db, ctx, "VIAGGI", z.record(z.string(), z.unknown()).parse(await req.json())));
