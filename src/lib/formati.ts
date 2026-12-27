export const euro = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });
export const km = (n: number) => `${n.toLocaleString("it-IT", { maximumFractionDigits: 1 })} km`;
export const euroTondi = (n: number) => `${Math.round(n).toLocaleString("it-IT")} €`;
export const durata = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`);
export const maiuscola = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
export const NOME_RUOLO = { ADMIN: "Amministratore", TRAFFICO: "Ufficio traffico", AUTISTA: "Autista" } as const;
