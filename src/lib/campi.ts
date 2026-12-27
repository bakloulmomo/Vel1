import { z } from "zod";
import { normalizzaTelefono } from "./telefono";
/** Vuoto -> null; altrimenti numero normalizzato per WhatsApp. */
export const Telefono = z.string("Numero non valido").nullable().transform((v, c) => {
  if (!v?.trim()) return null;
  const n = normalizzaTelefono(v);
  if (n) return n;
  c.addIssue({ code: "custom", message: "Numero di telefono non valido: scrivilo come 333 1234567" });
  return z.NEVER;
});
