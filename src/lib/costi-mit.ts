/**
 * Il MIT non pubblica un unico €/km, ma forbice minima e massima per componente. I valori iniziali qui sotto sono la
 * SOMMA DEI MINIMI delle componenti pertinenti (100.000 km/anno, pedaggi al netto IVA), tabelle di marzo 2026.
 * Sono un punto di partenza prudenziale: ogni azienda li aggiorna da Amministrazione.
 * Fonte: https://www.mit.gov.it/temi/trasporti/autotrasporto-merci/documentazione
 */
const somma = (voci: Record<string, number>) => Math.round(Object.values(voci).reduce((a, b) => a + b, 0) * 1000) / 1000;

export const RIFERIMENTO_MIT = "MIT, valori indicativi di riferimento, marzo 2026";

/** Tabella D: veicolo oltre 26 t con semirimorchio oltre 19 t. */
export const COSTO_KM_ARTICOLATO = somma({
  acquistoVeicolo: 0.26716, acquistoSemirimorchio: 0.06808, manutenzioneVeicolo: 0.24186, manutenzioneSemirimorchio: 0.0675,
  pneumaticiVeicolo: 0.06752, pneumaticiSemirimorchio: 0.026, revisione: 0.00045, bolloVeicolo: 0.00158,
  bolloMassaRimorchiabile: 0.00513, assicurazione: 0.01772, stipendi: 0.38467, trasferte: 0.00836, gasolio: 0.50218, pedaggi: 0.17157,
});

/** Tabella C: motrice isolata da 12 a 26 t. */
export const COSTO_KM_MOTRICE = somma({
  acquistoVeicolo: 0.114, manutenzioneVeicolo: 0.17916, pneumaticiVeicolo: 0.03066, revisione: 0.00045, bolloVeicolo: 0.00148,
  assicurazione: 0.01623, stipendi: 0.38467, trasferte: 0.00836, gasolio: 0.39234, pedaggi: 0.10771,
});
