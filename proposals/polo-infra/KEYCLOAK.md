# Collaudo Keycloak su VPSAZFULL

La proposta `keycloak.patch` si applica al checkout locale di polo-infra
`cc32a167fd06dc26c8252f05f92a82f355617215`, sotto
`apps/polo-della-qualita/frontend/`. Usare soltanto questa patch per la fase
di autenticazione. Nessun Ingress e nessuna modifica a Service, probe, CA,
MongoDB, mount, risorse, securityContext, imagePullSecrets, OpenBao o ESO.

## Configurazione runtime nel namespace polo-sito-frontend

| Variabile | Next.js | NestJS |
| --- | --- | --- |
| AUTH_ENABLED | true | true |
| AUTH_DIAGNOSTICS_ENABLED | true | true |
| KEYCLOAK_ALLOW_INSECURE_HTTP | true | true |
| KEYCLOAK_ISSUER | http://localhost:18081/realms/polo | http://localhost:18081/realms/polo |
| KEYCLOAK_DISCOVERY_URL | http://keycloak-service.keycloak.svc.cluster.local:8080/realms/polo/.well-known/openid-configuration | http://keycloak-service.keycloak.svc.cluster.local:8080/realms/polo/.well-known/openid-configuration |
| AUTH_URL | http://localhost:18080 | - |
| KEYCLOAK_CLIENT_ID | polo-web | - |
| KEYCLOAK_AUDIENCE | - | polo-api |
| API_BE_INTERNAL_URL | http://polo-api-be | - |
| AUTH_SECRET | Secret polo-sito-frontend, stessa chiave | - |
| KEYCLOAK_CLIENT_SECRET | Secret polo-sito-frontend, stessa chiave | - |
| PORT | 3000 | 3001 |

La ConfigMap web viene gia importata tramite envFrom. API_BE_INTERNAL_URL
resta nel Deployment. Il backend importa la nuova ConfigMap polo-api-be.
I due secretKeyRef nel Deployment web richiedono le chiavi gia sincronizzate.
Non aggiungere envFrom sul Secret. Nessun segreto di autenticazione in fase di build.

Auth.js 5 beta.32 cerca la discovery sull'issuer. customFetch risponde a quella
richiesta con i metadati recuperati via DNS interno e validati con confronto
esatto di issuer. Authorization e logout devono avere origine pubblica,
token, UserInfo e JWKS l'origine della discovery. La firma RS256 dell'ID token
viene controllata esplicitamente con jose prima di UserInfo. NestJS verifica
separatamente l'access token e carica le chiavi alla prima richiesta con bearer.
La discovery web viene richiesta quando si risolve la configurazione Auth.js.
Un disservizio Keycloak puo quindi bloccare anche la lettura della sessione.
Non servono KEYCLOAK_BACKCHANNEL_URL o AUTH_TRUST_HOST. Il codice imposta
trustHost con AUTH_URL obbligatoria e fissa, senza slash finale. Limitare
l'accesso ai tunnel locali e mantenere Host e Origin coerenti.

## Prima della sincronizzazione

1. Ricontrollare la base rispetto al ramo GitOps corrente. Eseguire
   `git apply --check <percorso-assoluto-della-patch>` dalla root di polo-infra.
   In una copia di revisione con la patch eseguire
   `kubectl kustomize apps/polo-della-qualita/frontend`. Attese 11 risorse.
2. La patch lascia invariati i due tag ffdb2976f74c20fd16ac4617232aa748a8952b76.
   Prima del collaudo attendere la pubblicazione autorizzata delle immagini
   ghcr.io/az-full-org/polo-della-qualita-front-v2 e
   ghcr.io/az-full-org/polo-della-qualita-api-be con queste modifiche.
   Riportare i rispettivi SHA verificati in deployment.yaml e api-deployment.yaml.
   Verificare l'auto-sync Argo CD prima del merge. Una modifica alle sole
   ConfigMap non aggiorna le ENV dei processi gia avviati. Prevedere un rollout
   dichiarativo di entrambi i Deployment anche alla disattivazione della diagnostica.
3. Confermare utente di prova, Standard Flow confidential per polo-web,
   PKCE S256 imposto sul client, redirect esatto
   `http://localhost:18080/api/auth/callback/keycloak` e mapper
   polo-api-audience nell'access token. Confermare SecretSynced senza
   leggere o stampare i valori. La manutenzione deve essere disattivata.

## Prova reale dopo rollout autorizzato

1. Verificare Argo CD Healthy e Synced e le immagini dei Pod. Sul VPS usare
   `kubectl -n polo-sito-frontend port-forward svc/polo-sito-frontend 18080:80`
   e in un altro terminale
   `kubectl -n polo-sito-frontend port-forward svc/polo-api-be 18082:80`.
   Mantenere il forward Keycloak su 18081. Inoltrare via SSH solo su loopback
   le tre porte omonime al browser locale. Nessun bind pubblico.
2. Da una finestra privata pulita aprire http://localhost:18080/ e /auth-test.
   Premere Verifica prima del login e attendere 401. Verificare direttamente
   sul backend con i comandi seguenti (200, 200, 401).

   ```sh
   curl -i http://localhost:18082/api-be/health/live
   curl -i http://localhost:18082/api-be/health/ready
   curl -i http://localhost:18082/api-be/auth/me
   ```

3. Premere Accedi. Nella scheda Rete controllare il redirect verso localhost:18081
   nel realm polo, response_type=code, code_challenge_method=S256, presenza di
   state e nonce e callback esatta. Dopo il login attendere callback e ritorno
   a /auth-test. Controllare il cookie HttpOnly SameSite=Lax e la sessione su
   /api/auth/session senza token. Non salvare HAR, codici, cookie o credenziali.
4. Premere Verifica. Attesi 200 su /auth-test/check e il solo subject
   dell'utente. Il browser non contatta il DNS interno. Next invia il bearer
   a http://polo-api-be/api-be/auth/me. Con KEYCLOAK_AUDIENCE=polo-api il 200
   richiede quella audience. Verificare anche il mapper in Keycloak tramite
   valutazione degli scope di polo-web. Il caso negativo usa JWT locali in
   apps/api-be/jwt.spec.cjs, senza cambiare il realm.
5. Con una sola scheda attendere oltre la durata dell'access token ma entro
   la sessione Keycloak. Ripetere Verifica due volte in sequenza. Attesi 200,
   stesso subject, cookie aggiornato e un refresh negli eventi se disponibili.
   Un rinnovo fallito richiede un nuovo login. Chiudere la sessione locale e
   verificare 401. La sessione SSO Keycloak puo restare attiva.
6. Disabilitare AUTH_DIAGNOSTICS_ENABLED in entrambe le app dopo il collaudo.
   Verificare 404 web e 404 backend con bearer valido. Senza bearer resta 401.
   AUTH_ENABLED=false disattiva l'integrazione mantenendo protette le rotte.
   Chiudere i tunnel. Il rinnovo concorrente e il logout federato restano aperti.

HTTP e cookie senza Secure sono temporanei. Le porte su localhost condividono
i cookie dello stesso host. Usare un profilo isolato e solo servizi fidati.
Per la produzione impostare origini HTTPS stabili, aggiornare redirect e
discovery, impostare KEYCLOAK_ALLOW_INSECURE_HTTP=false e verificare Secure.
