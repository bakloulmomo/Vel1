import { sql } from "drizzle-orm";
import {
  boolean, check, doublePrecision, foreignKey, index, integer, jsonb, numeric, pgEnum, pgTable, primaryKey,
  text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

export const ruoloEnum = pgEnum("ruolo", ["ADMIN", "TRAFFICO", "AUTISTA"]);
export const allestimentoEnum = pgEnum("tipo_allestimento", ["CENTINATO", "SCARRABILE", "AGRICOLO", "FRIGO"]);
export const visibilitaEnum = pgEnum("visibilita", ["PRIVATO", "POOL_LOCALE"]);
export const coperturaEnum = pgEnum("copertura_rientro", ["VUOTO", "PARZIALE", "PIENO"]);
export const statoCaricoEnum = pgEnum("stato_carico", ["DISPONIBILE", "ASSEGNATO"]);
export const statoIncastroEnum = pgEnum("stato_incastro", ["PROPOSTO", "APPROVATO", "SCARTATO", "SUPERATO"]);
export const cronotachigrafoEnum = pgEnum("stato_cronotachigrafo", ["OK", "AL_LIMITE"]);
export const fontePercorsoEnum = pgEnum("fonte_percorso", ["OSRM", "STIMA"]);
export const tipoImportEnum = pgEnum("tipo_import", ["VIAGGI", "CARICHI"]);

const id = () => uuid("id").primaryKey().defaultRandom();
const tenant = () => uuid("tenant_id").notNull().references(() => aziende.id, { onDelete: "cascade" });
const istante = (nome: string) => timestamp(nome, { withTimezone: true, mode: "date" });
const creato = () => istante("creato_il").notNull().defaultNow();
const euro = (nome: string) => numeric(nome, { precision: 10, scale: 2, mode: "number" });
const costoKm = () => numeric("costo_km_mit", { precision: 6, scale: 3, mode: "number" });

/** Tenant: ogni altra tabella applicativa porta `tenant_id` = aziende.id. */
export const aziende = pgTable("aziende", {
  id: id(),
  nome: text("nome").notNull(),
  costoKmMit: costoKm().notNull(),
  minutiSosta: integer("minuti_sosta").notNull().default(45),
  /** Numero dell'ufficio, mostrato all'autista. Solo cifre con prefisso internazionale. */
  telefono: text("telefono"),
  creatoIl: creato(),
}, (t) => [check("aziende_costo_positivo", sql`${t.costoKmMit} > 0`)]);

export const utenti = pgTable("utenti", {
  id: id(),
  tenantId: tenant(),
  email: text("email").notNull().unique(),
  nome: text("nome").notNull(),
  ruolo: ruoloEnum("ruolo").notNull(),
  /** Per WhatsApp: solo cifre con prefisso internazionale, es. 39333… */
  telefono: text("telefono"),
  passwordHash: text("password_hash").notNull(),
  attivo: boolean("attivo").notNull().default(true),
  creatoIl: creato(),
}, (t) => [unique("utenti_tenant_id").on(t.tenantId, t.id)]);

export const sessioni = pgTable("sessioni", {
  /** SHA-256 del token: il token in chiaro vive solo nel cookie. */
  tokenHash: text("token_hash").primaryKey(),
  utenteId: uuid("utente_id").notNull().references(() => utenti.id, { onDelete: "cascade" }),
  scadeIl: istante("scade_il").notNull(),
}, (t) => [index("sessioni_utente").on(t.utenteId)]);

export const mezzi = pgTable("mezzi", {
  id: id(),
  tenantId: tenant(),
  targa: text("targa").notNull(),
  tipoAllestimento: allestimentoEnum("tipo_allestimento").notNull(),
  portataMaxTon: doublePrecision("portata_max_ton").notNull(),
  /** Se nullo vale il costo dell'azienda. */
  costoKmMit: costoKm(),
  simulato: boolean("simulato").notNull().default(false),
}, (t) => [
  unique("mezzi_tenant_id").on(t.tenantId, t.id),
  unique("mezzi_tenant_targa").on(t.tenantId, t.targa),
  check("mezzi_portata_positiva", sql`${t.portataMaxTon} > 0`),
]);

export const viaggiAttivi = pgTable("viaggi_attivi", {
  id: id(),
  tenantId: tenant(),
  riferimento: text("riferimento").notNull(),
  mezzoId: uuid("mezzo_id").notNull(),
  autistaId: uuid("autista_id"),
  scaricoCap: text("scarico_cap").notNull(),
  scaricoLocalita: text("scarico_localita").notNull(),
  scaricoLat: doublePrecision("scarico_lat").notNull(),
  scaricoLon: doublePrecision("scarico_lon").notNull(),
  rientroCap: text("rientro_cap").notNull(),
  rientroLocalita: text("rientro_localita").notNull(),
  rientroLat: doublePrecision("rientro_lat").notNull(),
  rientroLon: doublePrecision("rientro_lon").notNull(),
  disponibileDal: istante("disponibile_dal").notNull(),
  rientroEntro: istante("rientro_entro"),
  oreGuidaResidue: doublePrecision("ore_guida_residue").notNull(),
  copertura: coperturaEnum("copertura").notNull(),
  /** Solo per rientri PARZIALI: tonnellate ancora libere. */
  portataResiduaTon: doublePrecision("portata_residua_ton"),
  simulato: boolean("simulato").notNull().default(false),
  creatoIl: creato(),
}, (t) => [
  unique("viaggi_tenant_id").on(t.tenantId, t.id),
  unique("viaggi_tenant_riferimento").on(t.tenantId, t.riferimento),
  // FK composte: il database stesso impedisce riferimenti fra aziende diverse.
  foreignKey({ name: "viaggi_mezzo_fk", columns: [t.tenantId, t.mezzoId], foreignColumns: [mezzi.tenantId, mezzi.id] }),
  foreignKey({ name: "viaggi_autista_fk", columns: [t.tenantId, t.autistaId], foreignColumns: [utenti.tenantId, utenti.id] }),
  index("viaggi_autista").on(t.tenantId, t.autistaId),
  check("viaggi_ore_guida", sql`${t.oreGuidaResidue} >= 0`),
]);

export const carichiDisponibili = pgTable("carichi_disponibili", {
  id: id(),
  tenantId: tenant(),
  riferimento: text("riferimento").notNull(),
  descrizione: text("descrizione").notNull(),
  cliente: text("cliente"),
  /** Predisposto per la federazione: oggi NESSUNA query legge carichi di altri tenant. */
  visibilita: visibilitaEnum("visibilita").notNull().default("PRIVATO"),
  tipoAllestimento: allestimentoEnum("tipo_allestimento").notNull(),
  pesoTon: doublePrecision("peso_ton").notNull(),
  ritiroCap: text("ritiro_cap").notNull(),
  ritiroLocalita: text("ritiro_localita").notNull(),
  ritiroIndirizzo: text("ritiro_indirizzo"),
  ritiroLat: doublePrecision("ritiro_lat").notNull(),
  ritiroLon: doublePrecision("ritiro_lon").notNull(),
  ritiroDal: istante("ritiro_dal").notNull(),
  ritiroAl: istante("ritiro_al").notNull(),
  consegnaCap: text("consegna_cap").notNull(),
  consegnaLocalita: text("consegna_localita").notNull(),
  consegnaIndirizzo: text("consegna_indirizzo"),
  consegnaLat: doublePrecision("consegna_lat").notNull(),
  consegnaLon: doublePrecision("consegna_lon").notNull(),
  consegnaDal: istante("consegna_dal").notNull(),
  consegnaAl: istante("consegna_al").notNull(),
  ricavoStimatoEur: euro("ricavo_stimato_eur").notNull(),
  stato: statoCaricoEnum("stato").notNull().default("DISPONIBILE"),
  simulato: boolean("simulato").notNull().default(false),
  creatoIl: creato(),
}, (t) => [
  unique("carichi_tenant_id").on(t.tenantId, t.id),
  unique("carichi_tenant_riferimento").on(t.tenantId, t.riferimento),
  index("carichi_tenant_stato").on(t.tenantId, t.stato),
  check("carichi_peso_positivo", sql`${t.pesoTon} > 0`),
  check("carichi_finestre", sql`${t.ritiroDal} <= ${t.ritiroAl} and ${t.consegnaDal} <= ${t.consegnaAl}`),
]);

export const incastriProposti = pgTable("incastri_proposti", {
  id: id(),
  tenantId: tenant(),
  viaggioId: uuid("viaggio_id").notNull(),
  caricoId: uuid("carico_id").notNull(),
  stato: statoIncastroEnum("stato").notNull().default("PROPOSTO"),
  kmBase: doublePrecision("km_base").notNull(),
  kmConDeviazione: doublePrecision("km_con_deviazione").notNull(),
  deviazioneKm: doublePrecision("deviazione_km").notNull(),
  minutiExtra: integer("minuti_extra").notNull(),
  minutiSoste: integer("minuti_soste").notNull(),
  minutiGuida: integer("minuti_guida").notNull(),
  kmVuotoEvitati: doublePrecision("km_vuoto_evitati").notNull(),
  costoKmMit: costoKm().notNull(),
  costoExtraEur: euro("costo_extra_eur").notNull(),
  ricavoStimatoEur: euro("ricavo_stimato_eur").notNull(),
  margineNettoEur: euro("margine_netto_eur").notNull(),
  cronotachigrafo: cronotachigrafoEnum("cronotachigrafo").notNull(),
  fontePercorso: fontePercorsoEnum("fonte_percorso").notNull(),
  arrivoRitiro: istante("arrivo_ritiro").notNull(),
  arrivoConsegna: istante("arrivo_consegna").notNull(),
  arrivoRientro: istante("arrivo_rientro").notNull(),
  messaggioWhatsapp: text("messaggio_whatsapp"),
  /** Quando l'operatore ha aperto WhatsApp: l'app non può sapere se il messaggio è poi partito. */
  avvisatoIl: istante("avvisato_il"),
  decisoDa: uuid("deciso_da"),
  decisoIl: istante("deciso_il"),
  creatoIl: creato(),
}, (t) => [
  unique("incastri_viaggio_carico").on(t.viaggioId, t.caricoId),
  // Una sola approvazione per viaggio e per carico, garantita anche in caso di clic concorrenti.
  uniqueIndex("incastri_un_approvato_viaggio").on(t.viaggioId).where(sql`${t.stato} = 'APPROVATO'`),
  uniqueIndex("incastri_un_approvato_carico").on(t.caricoId).where(sql`${t.stato} = 'APPROVATO'`),
  index("incastri_tenant_stato").on(t.tenantId, t.stato),
  foreignKey({ name: "incastri_viaggio_fk", columns: [t.tenantId, t.viaggioId], foreignColumns: [viaggiAttivi.tenantId, viaggiAttivi.id] }).onDelete("cascade"),
  foreignKey({ name: "incastri_carico_fk", columns: [t.tenantId, t.caricoId], foreignColumns: [carichiDisponibili.tenantId, carichiDisponibili.id] }).onDelete("cascade"),
  foreignKey({ name: "incastri_deciso_da_fk", columns: [t.tenantId, t.decisoDa], foreignColumns: [utenti.tenantId, utenti.id] }),
]);

/** Solo metadati: mai il file né i valori delle celle. */
export const importLogs = pgTable("import_logs", {
  id: id(),
  tenantId: tenant(),
  utenteId: uuid("utente_id").notNull(),
  tipo: tipoImportEnum("tipo").notNull(),
  nomeFile: text("nome_file").notNull(),
  righeImportate: integer("righe_importate").notNull(),
  righeScartate: integer("righe_scartate").notNull(),
  scarti: jsonb("scarti").$type<{ riga: number; motivo: string }[]>().notNull(),
  creatoIl: creato(),
}, (t) => [
  foreignKey({ name: "import_utente_fk", columns: [t.tenantId, t.utenteId], foreignColumns: [utenti.tenantId, utenti.id] }),
  index("import_tenant").on(t.tenantId, t.creatoIl),
]);

/** Dato geografico puro, condiviso fra tenant: nessuna colonna rivela chi ha chiesto il percorso. */
export const cachePercorsi = pgTable("cache_percorsi", {
  da: text("da").notNull(),
  a: text("a").notNull(),
  km: doublePrecision("km").notNull(),
  /** Minuti grezzi OSRM; la correzione per mezzi pesanti si applica in lettura. */
  minuti: doublePrecision("minuti").notNull(),
  geometria: text("geometria").notNull(),
  creatoIl: creato(),
}, (t) => [primaryKey({ columns: [t.da, t.a] })]);
