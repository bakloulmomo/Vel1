import { giornoOra, orario } from "./date";
import { linkMaps, type Tappa } from "./maps";

type Dati = {
  viaggio: { targa: string; scarico: string; rientro: Tappa; disponibileDal: Date };
  carico: {
    riferimento: string; descrizione: string; pesoTon: number; ritiro: Tappa; ritiroDal: Date; ritiroAl: Date; consegna: Tappa; consegnaDal: Date; consegnaAl: Date;
  };
};
const dove = (t: Tappa) => (t.indirizzo ? `${t.indirizzo}, ${t.localita}` : t.localita);

/**
 * Testo da modello fisso, non generato da AI: luoghi e orari devono essere quelli approvati.
 * Il tipo in ingresso non prevede importi né cliente, quindi non possono finire all'autista.
 */
export const messaggioWhatsapp = ({ viaggio: v, carico: c }: Dati) => [
  `Ciao, c'è un carico per il ritorno (camion ${v.targa}).`,
  `Dopo lo scarico a ${v.scarico}, ${giornoOra(v.disponibileDal)}:`, "",
  `*1. CARICA a ${dove(c.ritiro)}*`, orario(c.ritiroDal, c.ritiroAl), `${c.descrizione}, ${c.pesoTon.toLocaleString("it-IT")} t (rif. ${c.riferimento})`, "",
  `*2. SCARICA a ${dove(c.consegna)}*`, orario(c.consegnaDal, c.consegnaAl), "",
  `*3. TORNA a ${dove(v.rientro)}*`, "",
  "Strada su Google Maps:", linkMaps([c.ritiro, c.consegna, v.rientro]), "",
  "Se c'è un problema chiama l'ufficio.",
].join("\n");
