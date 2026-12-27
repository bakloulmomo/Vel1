CREATE TYPE "public"."tipo_allestimento" AS ENUM('CENTINATO', 'SCARRABILE', 'AGRICOLO', 'FRIGO');--> statement-breakpoint
CREATE TYPE "public"."copertura_rientro" AS ENUM('VUOTO', 'PARZIALE', 'PIENO');--> statement-breakpoint
CREATE TYPE "public"."stato_cronotachigrafo" AS ENUM('OK', 'AL_LIMITE');--> statement-breakpoint
CREATE TYPE "public"."fonte_percorso" AS ENUM('OSRM', 'STIMA');--> statement-breakpoint
CREATE TYPE "public"."ruolo" AS ENUM('ADMIN', 'TRAFFICO', 'AUTISTA');--> statement-breakpoint
CREATE TYPE "public"."stato_carico" AS ENUM('DISPONIBILE', 'ASSEGNATO');--> statement-breakpoint
CREATE TYPE "public"."stato_incastro" AS ENUM('PROPOSTO', 'APPROVATO', 'SCARTATO', 'SUPERATO');--> statement-breakpoint
CREATE TYPE "public"."tipo_import" AS ENUM('VIAGGI', 'CARICHI');--> statement-breakpoint
CREATE TYPE "public"."visibilita" AS ENUM('PRIVATO', 'POOL_LOCALE');--> statement-breakpoint
CREATE TABLE "aziende" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"costo_km_mit" numeric(6, 3) NOT NULL,
	"minuti_sosta" integer DEFAULT 45 NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aziende_costo_positivo" CHECK ("aziende"."costo_km_mit" > 0)
);
--> statement-breakpoint
CREATE TABLE "cache_percorsi" (
	"da" text NOT NULL,
	"a" text NOT NULL,
	"km" double precision NOT NULL,
	"minuti" double precision NOT NULL,
	"geometria" text NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cache_percorsi_da_a_pk" PRIMARY KEY("da","a")
);
--> statement-breakpoint
CREATE TABLE "carichi_disponibili" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"riferimento" text NOT NULL,
	"descrizione" text NOT NULL,
	"cliente" text,
	"visibilita" "visibilita" DEFAULT 'PRIVATO' NOT NULL,
	"tipo_allestimento" "tipo_allestimento" NOT NULL,
	"peso_ton" double precision NOT NULL,
	"ritiro_cap" text NOT NULL,
	"ritiro_localita" text NOT NULL,
	"ritiro_indirizzo" text,
	"ritiro_lat" double precision NOT NULL,
	"ritiro_lon" double precision NOT NULL,
	"ritiro_dal" timestamp with time zone NOT NULL,
	"ritiro_al" timestamp with time zone NOT NULL,
	"consegna_cap" text NOT NULL,
	"consegna_localita" text NOT NULL,
	"consegna_indirizzo" text,
	"consegna_lat" double precision NOT NULL,
	"consegna_lon" double precision NOT NULL,
	"consegna_dal" timestamp with time zone NOT NULL,
	"consegna_al" timestamp with time zone NOT NULL,
	"ricavo_stimato_eur" numeric(10, 2) NOT NULL,
	"stato" "stato_carico" DEFAULT 'DISPONIBILE' NOT NULL,
	"simulato" boolean DEFAULT false NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "carichi_tenant_id" UNIQUE("tenant_id","id"),
	CONSTRAINT "carichi_tenant_riferimento" UNIQUE("tenant_id","riferimento"),
	CONSTRAINT "carichi_peso_positivo" CHECK ("carichi_disponibili"."peso_ton" > 0),
	CONSTRAINT "carichi_finestre" CHECK ("carichi_disponibili"."ritiro_dal" <= "carichi_disponibili"."ritiro_al" and "carichi_disponibili"."consegna_dal" <= "carichi_disponibili"."consegna_al")
);
--> statement-breakpoint
CREATE TABLE "import_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"utente_id" uuid NOT NULL,
	"tipo" "tipo_import" NOT NULL,
	"nome_file" text NOT NULL,
	"righe_importate" integer NOT NULL,
	"righe_scartate" integer NOT NULL,
	"scarti" jsonb NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "incastri_proposti" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"viaggio_id" uuid NOT NULL,
	"carico_id" uuid NOT NULL,
	"stato" "stato_incastro" DEFAULT 'PROPOSTO' NOT NULL,
	"km_base" double precision NOT NULL,
	"km_con_deviazione" double precision NOT NULL,
	"deviazione_km" double precision NOT NULL,
	"minuti_extra" integer NOT NULL,
	"minuti_soste" integer NOT NULL,
	"minuti_guida" integer NOT NULL,
	"km_vuoto_evitati" double precision NOT NULL,
	"costo_km_mit" numeric(6, 3) NOT NULL,
	"costo_extra_eur" numeric(10, 2) NOT NULL,
	"ricavo_stimato_eur" numeric(10, 2) NOT NULL,
	"margine_netto_eur" numeric(10, 2) NOT NULL,
	"cronotachigrafo" "stato_cronotachigrafo" NOT NULL,
	"fonte_percorso" "fonte_percorso" NOT NULL,
	"arrivo_ritiro" timestamp with time zone NOT NULL,
	"arrivo_consegna" timestamp with time zone NOT NULL,
	"arrivo_rientro" timestamp with time zone NOT NULL,
	"messaggio_whatsapp" text,
	"deciso_da" uuid,
	"deciso_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "incastri_viaggio_carico" UNIQUE("viaggio_id","carico_id")
);
--> statement-breakpoint
CREATE TABLE "mezzi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"targa" text NOT NULL,
	"tipo_allestimento" "tipo_allestimento" NOT NULL,
	"portata_max_ton" double precision NOT NULL,
	"costo_km_mit" numeric(6, 3),
	"simulato" boolean DEFAULT false NOT NULL,
	CONSTRAINT "mezzi_tenant_id" UNIQUE("tenant_id","id"),
	CONSTRAINT "mezzi_tenant_targa" UNIQUE("tenant_id","targa"),
	CONSTRAINT "mezzi_portata_positiva" CHECK ("mezzi"."portata_max_ton" > 0)
);
--> statement-breakpoint
CREATE TABLE "sessioni" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"utente_id" uuid NOT NULL,
	"scade_il" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "utenti" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"email" text NOT NULL,
	"nome" text NOT NULL,
	"ruolo" "ruolo" NOT NULL,
	"password_hash" text NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "utenti_email_unique" UNIQUE("email"),
	CONSTRAINT "utenti_tenant_id" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "viaggi_attivi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"riferimento" text NOT NULL,
	"mezzo_id" uuid NOT NULL,
	"autista_id" uuid,
	"scarico_cap" text NOT NULL,
	"scarico_localita" text NOT NULL,
	"scarico_lat" double precision NOT NULL,
	"scarico_lon" double precision NOT NULL,
	"rientro_cap" text NOT NULL,
	"rientro_localita" text NOT NULL,
	"rientro_lat" double precision NOT NULL,
	"rientro_lon" double precision NOT NULL,
	"disponibile_dal" timestamp with time zone NOT NULL,
	"rientro_entro" timestamp with time zone,
	"ore_guida_residue" double precision NOT NULL,
	"copertura" "copertura_rientro" NOT NULL,
	"portata_residua_ton" double precision,
	"simulato" boolean DEFAULT false NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "viaggi_tenant_id" UNIQUE("tenant_id","id"),
	CONSTRAINT "viaggi_tenant_riferimento" UNIQUE("tenant_id","riferimento"),
	CONSTRAINT "viaggi_ore_guida" CHECK ("viaggi_attivi"."ore_guida_residue" >= 0)
);
--> statement-breakpoint
ALTER TABLE "carichi_disponibili" ADD CONSTRAINT "carichi_disponibili_tenant_id_aziende_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."aziende"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_logs" ADD CONSTRAINT "import_logs_tenant_id_aziende_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."aziende"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_logs" ADD CONSTRAINT "import_utente_fk" FOREIGN KEY ("tenant_id","utente_id") REFERENCES "public"."utenti"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incastri_proposti" ADD CONSTRAINT "incastri_proposti_tenant_id_aziende_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."aziende"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incastri_proposti" ADD CONSTRAINT "incastri_viaggio_fk" FOREIGN KEY ("tenant_id","viaggio_id") REFERENCES "public"."viaggi_attivi"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incastri_proposti" ADD CONSTRAINT "incastri_carico_fk" FOREIGN KEY ("tenant_id","carico_id") REFERENCES "public"."carichi_disponibili"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incastri_proposti" ADD CONSTRAINT "incastri_deciso_da_fk" FOREIGN KEY ("tenant_id","deciso_da") REFERENCES "public"."utenti"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mezzi" ADD CONSTRAINT "mezzi_tenant_id_aziende_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."aziende"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessioni" ADD CONSTRAINT "sessioni_utente_id_utenti_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utenti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "utenti" ADD CONSTRAINT "utenti_tenant_id_aziende_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."aziende"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viaggi_attivi" ADD CONSTRAINT "viaggi_attivi_tenant_id_aziende_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."aziende"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viaggi_attivi" ADD CONSTRAINT "viaggi_mezzo_fk" FOREIGN KEY ("tenant_id","mezzo_id") REFERENCES "public"."mezzi"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "viaggi_attivi" ADD CONSTRAINT "viaggi_autista_fk" FOREIGN KEY ("tenant_id","autista_id") REFERENCES "public"."utenti"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "carichi_tenant_stato" ON "carichi_disponibili" USING btree ("tenant_id","stato");--> statement-breakpoint
CREATE INDEX "import_tenant" ON "import_logs" USING btree ("tenant_id","creato_il");--> statement-breakpoint
CREATE UNIQUE INDEX "incastri_un_approvato_viaggio" ON "incastri_proposti" USING btree ("viaggio_id") WHERE "incastri_proposti"."stato" = 'APPROVATO';--> statement-breakpoint
CREATE UNIQUE INDEX "incastri_un_approvato_carico" ON "incastri_proposti" USING btree ("carico_id") WHERE "incastri_proposti"."stato" = 'APPROVATO';--> statement-breakpoint
CREATE INDEX "incastri_tenant_stato" ON "incastri_proposti" USING btree ("tenant_id","stato");--> statement-breakpoint
CREATE INDEX "sessioni_utente" ON "sessioni" USING btree ("utente_id");--> statement-breakpoint
CREATE INDEX "viaggi_autista" ON "viaggi_attivi" USING btree ("tenant_id","autista_id");