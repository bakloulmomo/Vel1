const FUSO = "Europe/Rome";

function scostamentoMinuti(istante: number) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: FUSO, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(istante).map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  return (Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(istante / 1000) * 1000) / 60_000;
}

/** Ora di parete italiana -> istante UTC, ora legale compresa. */
export function daOraItaliana(anno: number, mese: number, giorno: number, ore = 0, minuti = 0): Date | null {
  const comeUtc = Date.UTC(anno, mese - 1, giorno, ore, minuti);
  const v = new Date(comeUtc);
  if (v.getUTCFullYear() !== anno || v.getUTCMonth() !== mese - 1 || v.getUTCDate() !== giorno || ore > 23 || minuti > 59) return null;
  const primo = comeUtc - scostamentoMinuti(comeUtc) * 60_000;
  return new Date(comeUtc - scostamentoMinuti(primo) * 60_000);
}

/** Accetta gg/mm/aaaa hh:mm, aaaa-mm-gg[T ]hh:mm e le celle data di Excel. */
export function leggiData(v: unknown): Date | null {
  if (v instanceof Date) {
    // Excel non ha fuso: la libreria restituisce l'ora di parete come se fosse UTC.
    const minuti = Math.round(v.getTime() / 60_000);
    const d = new Date(minuti * 60_000);
    return Number.isNaN(minuti) ? null : daOraItaliana(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
  }
  const s = String(v ?? "").trim();
  const it = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2})[:.](\d{2})(?::\d{2})?)?$/.exec(s);
  if (it) return daOraItaliana(+it[3]!, +it[2]!, +it[1]!, +(it[4] ?? 0), +(it[5] ?? 0));
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2})?)?$/.exec(s);
  if (iso) return daOraItaliana(+iso[1]!, +iso[2]!, +iso[3]!, +(iso[4] ?? 0), +(iso[5] ?? 0));
  return null;
}

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("it-IT", { timeZone: FUSO, ...o });
  return (d: Date | string) => f.format(new Date(d));
};
export const ora = fmt({ hour: "2-digit", minute: "2-digit" });
export const giorno = fmt({ weekday: "short", day: "2-digit", month: "2-digit" });
export const giornoOra = (d: Date | string) => `${giorno(d)} ${ora(d)}`;
/** "lun 04/01, dalle 08:00 alle 12:00", ripetendo il giorno solo se cambia. */
export const orario = (da: Date | string, a: Date | string) =>
  giorno(da) === giorno(a) ? `${giorno(da)}, dalle ${ora(da)} alle ${ora(a)}` : `da ${giornoOra(da)} a ${giornoOra(a)}`;

const chiaveGiorno = fmt({ year: "numeric", month: "2-digit", day: "2-digit" });
const giornoEsteso = fmt({ weekday: "long", day: "numeric", month: "long" });
/** "Oggi", "Domani" oppure "Lunedì 28 dicembre". */
export function giornoParlato(d: Date | string, adesso = new Date()) {
  if (chiaveGiorno(d) === chiaveGiorno(adesso)) return "Oggi";
  if (chiaveGiorno(d) === chiaveGiorno(new Date(adesso.getTime() + 86_400_000))) return "Domani";
  const g = giornoEsteso(d);
  return g.charAt(0).toUpperCase() + g.slice(1);
}
