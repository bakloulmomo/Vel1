import { hash, verify } from "@node-rs/argon2";
// Argon2id è l'algoritmo predefinito della libreria; parametri minimi OWASP.
const OPZIONI = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
export const LUNGHEZZA_MINIMA_PASSWORD = 8;
export const cifraPassword = (p: string) => hash(p, OPZIONI);
export const verificaPassword = (h: string, p: string) => verify(h, p);
let finto: Promise<string> | undefined;
/** Stesso costo anche per email inesistenti: i tempi non rivelano chi è registrato. */
export const consumaTempo = async (p: string) => { await verify(await (finto ??= cifraPassword("nessun-utente")), p); };
