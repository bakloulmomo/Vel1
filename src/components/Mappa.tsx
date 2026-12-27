"use client";
import type { LatLngBounds, LayerGroup, Map as MappaLeaflet } from "leaflet";
import { useEffect, useRef, useState } from "react";
import { decodificaPolyline } from "@/lib/geo";
import type { CalcoloDto } from "@/lib/tipi";

const inquadra = (m: MappaLeaflet, l: LatLngBounds) => m.fitBounds(l, { padding: [28, 28], maxZoom: 12, animate: false });

export function Mappa({ calcolo, incastroId, urlTile }: { calcolo: CalcoloDto | null; incastroId: string | null; urlTile: string }) {
  const tela = useRef<HTMLDivElement>(null);
  const limiti = useRef<LatLngBounds | null>(null);
  const [pronta, setPronta] = useState<{ L: typeof import("leaflet"); mappa: MappaLeaflet; livello: LayerGroup } | null>(null);

  useEffect(() => {
    let annullato = false, mappa: MappaLeaflet | undefined;
    const osservatore = new ResizeObserver(() => {
      mappa?.invalidateSize();
      // Le schede cambiano l'altezza della mappa: il percorso deve restare tutto visibile.
      if (mappa && limiti.current) inquadra(mappa, limiti.current);
    });
    import("leaflet").then((modulo) => {
      if (annullato || !tela.current) return;
      const L = (modulo as unknown as { default?: typeof modulo }).default ?? modulo;
      mappa = L.map(tela.current, { center: [45.02, 11.08], zoom: 10, zoomSnap: 0.25 });
      L.tileLayer(urlTile, { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, percorsi OSRM, CAP GeoNames' }).addTo(mappa);
      osservatore.observe(tela.current);
      setPronta({ L, mappa, livello: L.layerGroup().addTo(mappa) });
    });
    return () => { annullato = true; osservatore.disconnect(); mappa?.remove(); setPronta(null); };
  }, [urlTile]);

  useEffect(() => {
    if (!pronta) return;
    const { L, mappa, livello } = pronta;
    livello.clearLayers();
    limiti.current = null;
    if (!calcolo) return;
    const scelto = calcolo.incastri.find((i) => i.id === incastroId);
    const base = decodificaPolyline(calcolo.geometriaBase);
    const punti = [...base];
    if (scelto) {
      const deviazione = scelto.geometrie.flatMap(decodificaPolyline);
      punti.push(...deviazione);
      L.polyline(deviazione, { color: "#fff", weight: 9, opacity: 0.9 }).addTo(livello);
      L.polyline(deviazione, { color: "#0a3fbf", weight: 5 }).addTo(livello);
    }
    L.polyline(base, { color: "#12171c", weight: 3, dashArray: "8 8" }).addTo(livello);
    const segno = (p: { lat: number; lon: number; localita: string }, sigla: string, nome: string, carico = false) =>
      L.marker([p.lat, p.lon], { title: `${nome}: ${p.localita}`, alt: `${nome}: ${p.localita}`, icon: L.divIcon({ className: "", html: `<div class="segno${carico ? " carico" : ""}">${sigla}</div>`, iconSize: [26, 26] }), zIndexOffset: carico ? 100 : 0 }).addTo(livello);
    segno(calcolo.scarico, "S", "Scarico");
    segno(calcolo.rientro, "R", "Rientro");
    if (scelto) { segno(scelto.carico.ritiro, "1", "Ritiro", true); segno(scelto.carico.consegna, "2", "Consegna", true); }
    limiti.current = L.latLngBounds(punti);
    inquadra(mappa, limiti.current);
  }, [pronta, calcolo, incastroId]);

  return (
    <div className="mappa">
      <div ref={tela} className="tela" role="region" aria-label="Mappa del rientro e della deviazione" />
      {calcolo && <div className="legenda"><span><i />Ritorno a vuoto</span>{incastroId && <span><i className="dev" />Con il carico</span>}</div>}
    </div>
  );
}
