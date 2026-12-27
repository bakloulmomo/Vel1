import type { Allestimento, Motivo } from "./matching";
export type { Allestimento, Motivo };
export type Ruolo = "ADMIN" | "TRAFFICO" | "AUTISTA";
export const ALLESTIMENTI = ["CENTINATO", "SCARRABILE", "AGRICOLO", "FRIGO"] as const satisfies readonly Allestimento[];
export const RUOLI = ["ADMIN", "TRAFFICO", "AUTISTA"] as const satisfies readonly Ruolo[];

/** Identità della richiesta: ogni funzione di repository la riceve e filtra per `tenantId`. */
export type Contesto = { tenantId: string; utenteId: string; ruolo: Ruolo; nome: string; azienda: string };

export type RientroDto = {
  id: string; riferimento: string; targa: string; tipoAllestimento: Allestimento; portataTon: number;
  scarico: string; rientro: string; disponibileDal: string; rientroEntro: string | null; oreGuidaResidue: number;
  copertura: "VUOTO" | "PARZIALE"; coperto: boolean; avvisatoIl: string | null; autistaId: string | null; simulato: boolean;
};
export type LuogoDto = { localita: string; cap: string; lat: number; lon: number };
export type IncastroDto = {
  id: string; stato: "PROPOSTO" | "APPROVATO"; carico: {
    riferimento: string; descrizione: string; cliente: string | null; pesoTon: number; ritiro: LuogoDto; consegna: LuogoDto;
    ritiroDal: string; ritiroAl: string; consegnaDal: string; consegnaAl: string;
  };
  kmBase: number; kmConDeviazione: number; deviazioneKm: number; minutiExtra: number; minutiSoste: number; kmVuotoEvitati: number;
  costoKmMit: number; costoExtraEur: number; ricavoStimatoEur: number; margineNettoEur: number;
  cronotachigrafo: "OK" | "AL_LIMITE"; fontePercorso: "OSRM" | "STIMA";
  arrivoRitiro: string; arrivoConsegna: string; arrivoRientro: string; messaggioWhatsapp: string | null; avvisatoIl: string | null; linkMaps: string; geometrie: string[];
};
export type CalcoloDto = {
  viaggioId: string; scarico: LuogoDto; rientro: LuogoDto; kmBase: number; geometriaBase: string; fonteBase: "OSRM" | "STIMA";
  approvato: boolean; incastri: IncastroDto[]; esclusi: Partial<Record<Motivo, number>>; nonCompetitivi: number;
};
export type EsitoImport = { importate: number; scarti: { riga: number; motivo: string }[] };
export type AutistaDto = { id: string; nome: string; telefono: string | null };
export type CaricoDto = {
  id: string; riferimento: string; descrizione: string; cliente: string | null; tipoAllestimento: Allestimento; pesoTon: number; ritiro: string; consegna: string;
  ritiroDal: string; ritiroAl: string; ricavoStimatoEur: number; assegnato: boolean; scaduto: boolean; simulato: boolean;
};
export type TappaDto = { tipo: "SCARICO" | "RITIRO" | "CONSEGNA" | "RIENTRO"; dove: string; quando: string; nota: string | null; linkMaps: string };
/** Vista autista: per costruzione non contiene cliente, ricavo, costi o margini. */
export type ViaggioAutistaDto = {
  id: string; riferimento: string; targa: string; inizio: string; fatto: boolean; simulato: boolean;
  situazione: "CARICO_CONFERMATO" | "GIA_CARICO" | "IN_ATTESA"; tappe: TappaDto[]; linkMaps: string;
};
