import { z } from "zod";
import { api } from "@/lib/api";
import { creaAMano } from "@/lib/repo/dati";
export const POST = api(["ADMIN", "TRAFFICO"], async ({ req, db, ctx }) => creaAMano(db, ctx, "CARICHI", z.record(z.string(), z.unknown()).parse(await req.json())));
