import { z } from "zod";
import { estraiCarico, MAX_TESTO_AI } from "@/lib/ai";
import { api } from "@/lib/api";
const Corpo = z.object({ testo: z.string().trim().min(10, "Incolla il testo dell'offerta").max(MAX_TESTO_AI, `Testo troppo lungo (massimo ${MAX_TESTO_AI} caratteri)`) });
export const maxDuration = 120;
/** Restituisce una bozza: non scrive nulla sul database. */
export const POST = api(["ADMIN", "TRAFFICO"], async ({ req }) => estraiCarico(Corpo.parse(await req.json()).testo));
