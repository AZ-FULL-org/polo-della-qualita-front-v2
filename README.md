# AZFull – Polo della Qualità

Monorepo pnpm/Turborepo: `apps/web` contiene il sito Next.js e le API esistenti, `apps/api-be` il backend NestJS. `packages` è riservata a future librerie condivise. I manifest in `k8s` sono conservati come riferimento, non sono il meccanismo GitOps corrente.

## Sviluppo

Richiesti Node 24.22.1 e pnpm 10.33.2. Dalla root:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Il sito risponde su http://localhost:3000 e NestJS su http://localhost:3001/api-be/health/live e /api-be/health/ready. Le chiamate browser usano URL relativi `/api-be/...`; in sviluppo Next.js le inoltra a NestJS, in produzione Traefik inoltra direttamente al Service backend mantenendo il prefisso. `/api/*` resta gestito da Next.js. Per chiamate server-side future usare `API_BE_INTERNAL_URL`, ad esempio `http://localhost:3001` in locale o `http://<service>.<namespace>.svc.cluster.local:3001` in Kubernetes, aggiungendo `/api-be/...`. Non esporre questa variabile tramite `NEXT_PUBLIC_`.

Copiare `apps/web/.env.example` in `apps/web/.env.local` e configurare le variabili necessarie alle funzionalità CRM e curriculum: `CRM_LEAD_ENDPOINT`, `CRM_LEAD_AUTHORIZATION`, `MONGODB_URI`, `MONGODB_DATABASE`, `MONGODB_CURRICULUM_COLLECTION`, `MONGODB_CURRICULUM_RETENTION_DAYS`, `PUBLIC_SITE_URL`. Il backend accetta `PORT` (default 3001, intero 1–65535). Non usare lo stesso `PORT` globale per entrambe le app. I segreti vanno forniti dal runtime, mai inseriti nelle immagini.

```sh
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @azfull/web build
pnpm --filter @azfull/api-be build
```

### Avvio con WebStorm

1. Aprire in WebStorm la cartella root del monorepo. In **Settings > Languages & Frameworks > Node.js** selezionare Node.js 24.22.1 e configurare pnpm 10.33.2 come package manager.
2. Nel terminale integrato, dalla root, eseguire `pnpm install --frozen-lockfile`. Preparare `apps/web/.env.local` come indicato sopra. Per il backend, se necessario, copiare `apps/api-be/.env.example` in `apps/api-be/.env` e configurarlo. Lasciare `AUTH_ENABLED=false` se Keycloak non è configurato.
3. Aprire **Run > Edit Configurations**, aggiungere una configurazione **npm** e scegliere il `package.json` nella root del monorepo. Selezionare `run` come comando e `dev` come script, usando pnpm come package manager. Salvare la configurazione, ad esempio con il nome `Monorepo dev`.
4. Avviare `Monorepo dev` con **Run**. Turborepo avvia contemporaneamente Next.js e NestJS nella stessa finestra Run. Aprire http://localhost:3000 e verificare http://localhost:3001/api-be/health/live. Fermare entrambe le app con **Stop** nella finestra Run.

Per avviare o fermare le app separatamente, creare due configurazioni npm analoghe scegliendo rispettivamente `apps/web/package.json` e `apps/api-be/package.json`, entrambe con lo script `dev`. In alternativa è possibile aggiungerle a una configurazione **Compound**. Non avviare contemporaneamente la configurazione root e quelle separate, perché userebbero le stesse porte.

## Container e GitOps

```sh
docker build -f apps/web/Dockerfile -t azfull-web .
docker build -f apps/api-be/Dockerfile -t azfull-api-be .
docker run --rm -p 3000:3000 azfull-web
docker run --rm -p 3001:3001 azfull-api-be
```

Il workflow pubblica su GHCR le immagini `ghcr.io/az-full-org/polo-della-qualita-front-v2` e `ghcr.io/az-full-org/polo-della-qualita-api-be`, taggate con lo SHA del commit. Dopo il successo delle build richieste promuove soltanto i tag appena pubblicati nei manifest di `AZ-FULL-org/polo-infra` su `main`, con un commit riferito al commit applicativo e al run. Usa la GitHub App `polo-ci-gitops` tramite `GITOPS_APP_CLIENT_ID` (variable) e `GITOPS_APP_PRIVATE_KEY` (secret); l'App deve avere Contents Read and Write ed essere installata solo su `polo-infra`. Non servono PAT personali né credenziali Kubernetes.

### Kubernetes e cache

Con `readOnlyRootFilesystem: true` montare un `emptyDir` scrivibile da UID/GID 1001 in `/app/apps/web/.next/cache` nel container frontend. Il percorso `/app/.next/cache` del manifest storico ? relativo alla vecchia immagine e non ? pi? corretto. Per provare localmente: `docker run --rm --read-only --tmpfs /app/apps/web/.next/cache:uid=1001,gid=1001 -p 3000:3000 azfull-web`. La cache ? locale a ciascun pod: se in futuro si usano ISR o invalidazioni condivise con pi? repliche, occorrer? una strategia di cache condivisa. Consentire un periodo di terminazione adeguato (ad esempio 30 secondi) per SIGTERM.

I file `.env` e `.env.production` eventualmente copiati da Next.js nell'output standalone sono rimossi dopo la build: fornire i segreti al runtime. Le variabili `NEXT_PUBLIC_*` influenzano la build e la chiave della cache Turborepo; le variabili non pubbliche devono essere mantenute lato server.

Evitare di fornire segreti durante la build o di incorporarli in pagine prerenderizzate: eliminare i file ENV dallo standalone non rimuove valori eventualmente incorporati negli altri artefatti. La cache Turborepo deve essere trattata come artefatto di build con accesso appropriato.
