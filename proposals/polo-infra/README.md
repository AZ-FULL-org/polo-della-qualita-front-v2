# Proposta GitOps Polo della Qualita

Questa proposta e separata da `polo-infra` ed e basata sul checkout locale al commit `82a89649139406372b872f264ad6e750d700119f`. Prima di integrarla confrontare il ramo effettivo. Il percorso proposto corrisponde a `apps/polo-della-qualita/frontend`, gia sorgente dell'Application Argo CD `polo-sito-frontend`, che rimane invariata.

La composizione iniziale mantiene frontend e backend nel namespace `polo-sito-frontend`: due Deployment e due Service indipendenti. Il Service `polo-api-be` e ClusterIP, porta 80 verso 3001. `API_BE_INTERNAL_URL=http://polo-api-be` e impostata solo sul frontend. Non ci sono ancora chiamate server-side al backend: le future chiamate dovranno aggiungere `/api-be/...` all'URL. Nessuna credenziale frontend viene fornita a NestJS. Le risorse MongoDB, OpenBao ed External Secrets del frontend sono copie inalterate.

L'IngressRoute in `future-routing/ingressroute.yaml` e escluso dal Kustomize iniziale: e solo una proposta per la futura esposizione pubblica. Prima di usarlo definire dominio, TLS, entrypoint, provider CRD, routing e middleware esistenti, evitando router concorrenti. Nessuna risorsa iniziale contiene placeholder di dominio o TLS.

Prima di integrare, sostituire `SHA_DA_SOSTITUIRE` in entrambi i Deployment con gli SHA delle immagini effettivamente pubblicate e verificare il pull GHCR. Il vecchio tag frontend non contiene l'immagine del monorepo. Il workflow produce tag basati su SHA; la loro immutabilita effettiva dipende anche dalle policy GHCR. I valori iniziali backend sono una replica, CPU 50m/500m e RAM 128Mi/512Mi. La readiness attuale verifica solo la disponibilita del processo. La cache Next.js usa `emptyDir` in `/app/apps/web/.next/cache`, locale al pod.

L'Application esistente ha sincronizzazione automatica e self-heal: un commit sul ramo seguito puo provocare il rilascio. Pianificare revisione, eventuale sospensione della sync e rollback prima dell'integrazione.

## Verifica offline

```
kubectl kustomize proposals/polo-infra/apps/polo-della-qualita/frontend
```

Il rendering e salvato in `rendered.yaml`; `proposta.diff` mostra le modifiche rispetto al checkout citato e non modifica il repository infrastrutturale. Il rendering non verifica cluster, immagini, segreti o routing reale. Nessun commit, push o deploy e stato eseguito.
