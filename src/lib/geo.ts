export type Punto = { lat: number; lon: number };

export function distanzaLineaAriaKm(a: Punto, b: Punto) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Decodifica una polyline (precisione 5, formato OSRM) in coppie [lat, lon]. */
export function decodificaPolyline(testo: string): [number, number][] {
  const punti: [number, number][] = [];
  let i = 0, lat = 0, lon = 0;
  const leggi = () => {
    let risultato = 0, shift = 0, byte: number;
    do {
      byte = testo.charCodeAt(i++) - 63;
      risultato |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return risultato & 1 ? ~(risultato >> 1) : risultato >> 1;
  };
  while (i < testo.length) {
    lat += leggi();
    lon += leggi();
    punti.push([lat / 1e5, lon / 1e5]);
  }
  return punti;
}

export function codificaPolyline(punti: Punto[]) {
  let fuori = "", pLat = 0, pLon = 0;
  const scrivi = (delta: number) => {
    let v = delta < 0 ? ~(delta << 1) : delta << 1;
    while (v >= 0x20) { fuori += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; }
    fuori += String.fromCharCode(v + 63);
  };
  for (const p of punti) {
    const lat = Math.round(p.lat * 1e5), lon = Math.round(p.lon * 1e5);
    scrivi(lat - pLat); scrivi(lon - pLon);
    pLat = lat; pLon = lon;
  }
  return fuori;
}
