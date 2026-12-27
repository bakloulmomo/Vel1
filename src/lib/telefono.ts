/** "333 123 4567", "+39 333…", "0039…" -> "39333…". Null se non è un numero plausibile. */
export function normalizzaTelefono(v: string): string | null {
  let s = v.trim().replace(/[\s./()-]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  else if (s.startsWith("00")) s = s.slice(2);
  else if (/^3\d{8,9}$/.test(s) || /^0\d{5,10}$/.test(s)) s = `39${s}`;
  else if (!/^39[03]\d{6,10}$/.test(s)) return null;
  return /^[1-9]\d{7,14}$/.test(s) ? s : null;
}
export const mostraTelefono = (t: string) => (t.startsWith("39") ? `${t.slice(2, 5)} ${t.slice(5)}` : `+${t}`);
export const linkWhatsapp = (testo: string, telefono?: string | null) => `https://wa.me/${telefono ?? ""}?text=${encodeURIComponent(testo)}`;
