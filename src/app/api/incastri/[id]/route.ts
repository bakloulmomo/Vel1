import { z } from "zod";
import { api, idDa } from "@/lib/api";
import { annullaApprovazione, approvaIncastro, scartaIncastro, segnaAvvisato } from "@/lib/repo/incastri";
const Corpo = z.object({ azione: z.enum(["approva", "scarta", "annulla", "avvisato"]) });
const AZIONI = { approva: approvaIncastro, scarta: scartaIncastro, annulla: annullaApprovazione, avvisato: segnaAvvisato };
export const PATCH = api(["ADMIN", "TRAFFICO"], async ({ req, db, ctx, params }) => AZIONI[Corpo.parse(await req.json()).azione](db, ctx, idDa(params)));
