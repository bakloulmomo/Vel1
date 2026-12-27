import { describe, expect, it } from "vitest";
import { cercaLuoghi } from "@/lib/luoghi";
import { linkMaps } from "@/lib/maps";
import { linkWhatsapp, normalizzaTelefono } from "@/lib/telefono";

const A = { cap: "40121", localita: "Bologna" }, B = { cap: "41037", localita: "Mirandola", indirizzo: "Via Roma 1 & C|D" }, C = { cap: "46025", localita: "Poggio Rusco" };

describe("Google Maps", () => {
  it("destinazione finale, tappe nell'ordine, navigazione dalla posizione attuale", () => {
    const u = new URL(linkMaps([A, B, C]));
    expect(u.origin + u.pathname).toBe("https://www.google.com/maps/dir/");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ api: "1", travelmode: "driving", dir_action: "navigate", destination: "46025 Poggio Rusco, Italia" });
    expect(u.searchParams.get("waypoints")!.startsWith("40121 Bologna, Italia|Via Roma 1 & C")).toBe(true);
    expect(u.searchParams.get("waypoints")!.split("|")).toHaveLength(2); // una barra nell'indirizzo non crea tappe
  });
  it("due tappe di fila nello stesso posto diventano una", () => {
    expect(new URL(linkMaps([A, A, C])).searchParams.get("waypoints")).toBe("40121 Bologna, Italia");
  });
  it("con la partenza mostra il percorso senza avviare la navigazione", () => {
    const q = new URL(linkMaps([C], A)).searchParams;
    expect([q.get("origin"), q.get("waypoints"), q.get("dir_action")]).toEqual(["40121 Bologna, Italia", null, null]);
  });
});

describe("WhatsApp", () => {
  it.each([["333 123 4567", "393331234567"], ["+39 333-1234567", "393331234567"], ["0039 333 1234567", "393331234567"], ["393331234567", "393331234567"], ["0386 51234", "39038651234"], ["+40 721 234 567", "40721234567"], ["392 1234567", "393921234567"], ["ciao", null], ["12345", null]])("%s -> %s", (v, atteso) => expect(normalizzaTelefono(v)).toBe(atteso));
  it("apre la chat giusta con il testo intatto", () => {
    const u = new URL(linkWhatsapp("Ciao & buon\nviaggio €", "393331234567"));
    expect(u.href.startsWith("https://wa.me/393331234567?text=")).toBe(true);
    expect(u.searchParams.get("text")).toBe("Ciao & buon\nviaggio €");
  });
});

it("trova i paesi scrivendo nome o CAP", () => {
  expect(cercaLuoghi("poggio rus")[0]).toEqual({ cap: "46025", localita: "Poggio Rusco", provincia: "MN" });
  expect(cercaLuoghi("46025").some((l) => l.localita === "Poggio Rusco")).toBe(true);
  expect(cercaLuoghi("x")).toEqual([]);
});
