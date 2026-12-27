import { describe, expect, it } from "vitest";
import { leggiData } from "@/lib/date";
import { COLONNE, leggiCarico, leggiFile, leggiNumero, leggiViaggio, modelloCsv } from "@/lib/import";
import { trovaLuogo } from "@/lib/luoghi";
import { COSTO_KM_ARTICOLATO, COSTO_KM_MOTRICE } from "@/lib/costi-mit";

describe("valori", () => {
  it.each([["1.234,50", 1234.5], ["18,5", 18.5], ["18.5", 18.5], ["1.200", 1200], ["€ 280", 280], [7, 7], ["", null], ["dieci", null], ["-5", null]])("numero %s", (a, b) => expect(leggiNumero(a)).toBe(b));
  it("date italiane con ora solare e legale", () => {
    expect(leggiData("15/01/2027 10:00")!.toISOString()).toBe("2027-01-15T09:00:00.000Z");
    expect(leggiData("15/07/2027 10:00")!.toISOString()).toBe("2027-07-15T08:00:00.000Z");
    expect(leggiData("2027-01-15T10:00")!.toISOString()).toBe("2027-01-15T09:00:00.000Z");
    expect(leggiData(new Date("2027-01-15T10:00:00Z"))!.toISOString()).toBe("2027-01-15T09:00:00.000Z");
    expect(leggiData("31/02/2027 10:00")).toBeNull();
    expect(leggiData("01/15/2027")).toBeNull();
  });
  it("CAP reali del pilot", () => {
    expect(trovaLuogo("46025")).toMatchObject({ localita: "Poggio Rusco" });
    expect(trovaLuogo("46026")).toMatchObject({ localita: "Quistello" });
    expect(trovaLuogo("46100")).toMatchObject({ localita: "Mantova" });
    expect(trovaLuogo("99999")).toBeNull();
    expect(trovaLuogo("187")?.cap).toBe("00187");
  });
  it("costi MIT come somma dei minimi", () => { expect(COSTO_KM_ARTICOLATO).toBe(1.83); expect(COSTO_KM_MOTRICE).toBe(1.235); });
});

describe("file", () => {
  it("i modelli scaricabili sono importabili così come sono", async () => {
    const [c] = await leggiFile("CARICHI", "m.csv", Buffer.from(modelloCsv("CARICHI")));
    expect(leggiCarico(c!.valori)).toMatchObject({ pesoTon: 18.5, ricavoStimatoEur: 280, ritiroLocalita: "Mirandola", visibilita: "PRIVATO" });
    const [v] = await leggiFile("VIAGGI", "m.csv", Buffer.from(modelloCsv("VIAGGI")));
    expect(leggiViaggio(v!.valori).viaggio).toMatchObject({ copertura: "VUOTO", oreGuidaResidue: 5.5, rientroLocalita: "Poggio Rusco" });
  });
  it("CSV in windows-1252, intestazioni con spazi e maiuscole", async () => {
    const testo = modelloCsv("CARICHI").replace("\uFEFF", "").replace("peso_ton", "Peso Ton").replace("Bancali laterizi", "Caffè");
    const [r] = await leggiFile("CARICHI", "m.CSV", Buffer.from(testo, "latin1"));
    expect(leggiCarico(r!.valori).descrizione).toBe("Caffè");
  });
  it("rifiuta colonne mancanti, formati ignoti e xlsx corrotti", async () => {
    await expect(leggiFile("CARICHI", "a.csv", Buffer.from("a;b\n1;2"))).rejects.toThrow(/Colonne mancanti: riferimento/);
    await expect(leggiFile("CARICHI", "a.xls", Buffer.from("x"))).rejects.toThrow(/non supportato/);
    await expect(leggiFile("CARICHI", "a.xlsx", Buffer.from("x"))).rejects.toThrow(/illeggibile/);
  });
  it("motivi di scarto leggibili", () => {
    const base = Object.fromEntries(COLONNE.CARICHI.map((c, i) => [c, modelloCsv("CARICHI").split("\r\n")[1]!.split(";")[i]]));
    expect(() => leggiCarico({ ...base, peso_ton: "tanto" })).toThrow("peso_ton mancante o non numerico");
    expect(() => leggiCarico({ ...base, cap_ritiro: "99999" })).toThrow("cap_ritiro 99999 non riconosciuto");
    expect(() => leggiCarico({ ...base, tipo_allestimento: "TELONATO" })).toThrow("valori ammessi");
    expect(() => leggiCarico({ ...base, ritiro_al: "14/01/2027 10:00" })).toThrow("ritiro_al precede ritiro_dal");
  });
});
