# Vel1

Assistente per l'ufficio traffico: parte dai viaggi già pianificati, trova i rientri a vuoto o parziali e propone fino a tre carichi compatibili, con deviazione stradale, tempi e margine netto stimato. **Decide sempre l'operatore**: nessun incastro diventa operativo senza la sua approvazione.

Non è una bacheca pubblica né un marketplace. Primo pilot previsto: Basso Mantovano.

## Avvio in locale (senza Docker)

Serve Node.js 22 o successivo.

```bash
npm install
cp .env.example .env
npm run db:migrate
npm run db:seed      # crea gli utenti demo, password "password"
npm run dev          # http://localhost:3000
```

In sviluppo il database è un Postgres embedded (PGlite) in `.data/`, con le stesse migrazioni di produzione. Ammette un processo alla volta: ferma `npm run dev` prima di lanciare gli script.

Il seed crea due aziende di fantasia (`demo-a.test` e `demo-b.test`), ognuna con `admin@`, `traffico@` e `autista@`. La password è `password` per tutti.

> **Prima di mettere l'app online cambia le password.** `password` serve solo per provare sul proprio computer: in produzione il seed si rifiuta di partire senza `SEED_PASSWORD`.

> **I dati del seed sono una simulazione.** CAP e distanze sono reali; targhe, carichi, clienti e ricavi sono inventati. Nell'app sono sempre etichettati, non si abbinano mai ai dati reali e hanno KPI separati.

## Avvio con Docker

```bash
cp .env.example .env    # imposta POSTGRES_PASSWORD e SEED_PASSWORD; per provare in http su localhost, COOKIE_SECURE=false
docker compose up --build
docker compose exec app npm run db:seed    # facoltativo
```

L'app ascolta solo su `127.0.0.1:3000`. Per usarla in rete mettile davanti un reverse proxy HTTPS e lascia `COOKIE_SECURE=true`.

### OSRM locale

Il server demo pubblico va bene solo per le prove. Per il pilot prepara la mappa una volta (circa 2 GB da scaricare; l'elaborazione dell'Italia intera richiede molta RAM):

```bash
mkdir -p osrm-data && curl -L -o osrm-data/italy-latest.osm.pbf https://download.geofabrik.de/europe/italy-latest.osm.pbf
IMG=ghcr.io/project-osrm/osrm-backend:latest
docker run --rm -v "$PWD/osrm-data:/data" $IMG osrm-extract -p /opt/car.lua /data/italy-latest.osm.pbf
docker run --rm -v "$PWD/osrm-data:/data" $IMG osrm-partition /data/italy-latest.osrm
docker run --rm -v "$PWD/osrm-data:/data" $IMG osrm-customize /data/italy-latest.osrm
```

Poi imposta `OSRM_URL=http://osrm:5000` e avvia con `docker compose --profile osrm up --build`.

## Creare un'azienda vera

```bash
npm run azienda:crea -- "Nome azienda" "Nome admin" admin@azienda.it
```

Stampa una password iniziale. L'admin crea gli altri utenti da **Amministrazione**: un account a persona, mai condiviso.

| Ruolo | Può |
|---|---|
| `ADMIN` | tutto ciò che fa `TRAFFICO`, più KPI, costi e utenti |
| `TRAFFICO` | importare, vedere rientri e proposte (margine compreso), approvare, scartare, annullare, assegnare l'autista |
| `AUTISTA` | leggere i propri viaggi, senza clienti, ricavi, costi o margini |

## Come si usa

**Ufficio traffico** (`/traffico`): 1. scegli il camion, 2. premi **Assegna** sul carico che conviene, 3. scegli l'autista e premi **Invia su WhatsApp**. Viaggi e carichi si aggiungono a mano o da Excel.

**Autista** (`/autista`): vede tutti i suoi viaggi. **Percorri su Maps** apre la strada con tutte le tappe.

- **WhatsApp:** l'app apre la chat dell'autista con il messaggio già scritto; l'invio lo conferma sempre l'operatore. Non serve un account WhatsApp Business. L'app sa che WhatsApp è stato aperto, non se il messaggio è partito.
- **Google Maps:** si usano i link ufficiali, senza chiave API. Se il carico ha un indirizzo, Maps porta lì; altrimenti al centro del paese.

## Come vengono scelti gli incastri

Il motore (`src/lib/matching.ts`) è deterministico e non usa AI.

1. **Filtri duri:** allestimento identico, peso entro la portata (o quella residua), arrivo dentro le finestre di ritiro e consegna, rientro entro l'orario indicato (o entro 24 ore se manca), guida entro le ore residue, margine positivo.
2. **Percorso:** `scarico → ritiro → consegna → rientro` confrontato con `scarico → rientro`.
3. **Margine netto:** `ricavo_stimato_eur − deviazione_km × costo_km_mit`. Il costo del mezzo, se presente, prevale su quello aziendale. Se la deviazione è negativa (il percorso base è il più veloce, non sempre il più corto) il costo extra vale zero, così il margine non supera mai il ricavo.
4. **Classifica:** i primi tre per margine netto.

**Km a vuoto evitati** = km del rientro base meno quelli che restano a vuoto (verso il ritiro e dopo la consegna). Un rientro parziale conta zero.

**Costo iniziale:** il MIT pubblica un minimo e un massimo per ogni componente, non un €/km unico. Il valore di partenza, 1,83 €/km, è la somma dei minimi per un articolato oltre 26 t ([tabelle di marzo 2026](https://www.mit.gov.it/temi/trasporti/autotrasporto-merci/documentazione)); le voci sono in `src/lib/costi-mit.ts`. Va sostituito con il costo reale di ogni azienda.

## Limiti da conoscere prima del pilot

- **Google Maps dà percorsi per auto.** Non conosce i divieti per i camion: l'app lo ricorda all'autista sotto ogni viaggio.
- **Percorsi con profilo auto.** OSRM non considera divieti, altezze e portate dei ponti per i mezzi pesanti; i tempi sono corretti solo con un fattore (`FATTORE_TEMPO_CAMION`).
- **Coordinate del centro abitato**, non dell'indirizzo: su tratte brevi l'errore pesa di più.
- **Cronotachigrafo indicativo.** Si confrontano la guida stimata e le ore residue dichiarate, con 45 minuti di pausa ogni 4 ore e mezza. Non si considerano la guida già fatta prima dello scarico, i limiti settimanali o l'orario di lavoro.
- **Se OSRM non risponde** le distanze sono stimate in linea d'aria × 1,3 e la proposta lo segnala.
- **Pool locale non attivo.** `visibilita = POOL_LOCALE` è solo predisposta: nessuna query legge carichi di altre aziende.
- **Il limite ai tentativi di accesso** è in memoria: vale per una sola istanza dell'app.

## Sicurezza e dati

- Ogni query filtra per `tenant_id`, ricavato dalla sessione e mai dalla richiesta. Le chiavi esterne composte (`tenant_id`, `id`) impediscono riferimenti fra aziende anche a livello di database.
- Uniche tabelle senza `tenant_id`: `sessioni` (collegata all'utente) e `cache_percorsi` (solo coordinate e distanze).
- Password Argon2id, cookie `HttpOnly` e `SameSite=Lax`, token di sessione salvato solo come hash.
- I file importati non vengono conservati: `import_logs` registra chi, quando, nome del file, conteggi e motivi di scarto.
- Per passare a Supabase o Clerk si riscrivono `src/lib/auth/index.ts` e le route `api/auth/*`.

## AI facoltativa

Con `ANTHROPIC_API_KEY` si può incollare un'email o un messaggio in "Aggiungi un carico" e ottenere una bozza da controllare. Il testo viene inviato ad Anthropic; il modello usato (`claude-opus-5-6`) prevede una conservazione dei dati di 30 giorni. Senza chiave la funzione è spenta. Il messaggio WhatsApp nasce da un modello fisso, non dall'AI: orari e indirizzi sono esattamente quelli approvati.

## Sviluppo

```bash
npm test             # motore, import, routing, isolamento fra aziende
npm run typecheck
npm run db:generate  # dopo una modifica a src/db/schema.ts
```

```
src/app          pagine (login, traffico, carichi, admin, autista) e API
src/components   interfaccia
src/db           schema e connessione
src/lib          motore, routing, import, AI, autenticazione
src/lib/repo     tutte le query, sempre con il contesto del tenant
src/data         CAP italiani e percorsi del seed
drizzle          migrazioni SQL
scripts          migrazione, seed, creazione azienda
```

Dati: CAP da [GeoNames](https://www.geonames.org) (CC BY 4.0); mappe e percorsi © [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), calcolati con OSRM.
