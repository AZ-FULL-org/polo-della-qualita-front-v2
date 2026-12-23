# Proposta Keycloak per l’area riservata

**Stato: proposta da validare.** Questo documento non applica modifiche al realm `polo`. Prima di configurare produzione, validare nomi, assegnazioni, scope e visibilità con i referenti applicativi e dati.

## Confini e identificazione

- Keycloak autentica l’utente e gestisce account, gruppi e assegnazione dei ruoli.
- NestJS valida JWT (issuer, audience, scadenza, firma RS256), applica policy, associa l’identità ai dati Zucchetti e filtra ogni record.
- Next.js usa la sessione Auth.js, recupera il contesto con `GET /api-be/auth/me` server-side e presenta le funzioni autorizzate.
- Identificativo stabile: coppia `iss` + `sub`. Non usare email come chiave di associazione. La relazione con Zucchetti va definita e custodita nel backend.
- Gruppi descrivono classificazioni; i client roles concedono capacità applicative. L’applicazione non considera `default-roles-polo`, `offline_access` o `uma_authorization` autorizzazioni funzionali.

## Gruppi proposti

Nel realm `polo`, creare (solo dopo approvazione):

| Percorso gruppo | Significato proposto |
| --- | --- |
| `/polo/soci-membri` | Classificazione gestionale, da verificare rispetto a Zucchetti |
| `/polo/non-soci` | Classificazione gestionale, da verificare rispetto a Zucchetti |
| `/polo/amministratori` | Personale amministrativo autorizzato |

Gruppi incompatibili o sconosciuti non devono produrre accesso. Evitare assegnazioni individuali ripetute; associare i client roles ai gruppi dopo aver approvato la matrice. L’appartenenza a un gruppo non definisce da sola quali record Zucchetti siano visibili.

## Client roles proposti

Sul client risorsa `polo-api` creare client roles:

| Client role | Uso proposto |
| --- | --- |
| `area-riservata` | Accesso base all’area autenticata |
| `socio-membro` | Capacità/categoria di socio membro |
| `non-socio` | Capacità/categoria di non socio |
| `amministratore` | Capacità amministrative approvate |

La categoria proprietario e i conteggi della dashboard devono provenire dalle anagrafiche Zucchetti, non dal numero di utenti Keycloak. `area-riservata` non autorizza automaticamente contabilità o accesso a record altrui.

## Associazione gruppi e ruoli (proposta)

| Gruppo | Ruoli client da valutare |
| --- | --- |
| `/polo/soci-membri` | `area-riservata`, `socio-membro` |
| `/polo/non-soci` | `area-riservata`, `non-socio` |
| `/polo/amministratori` | `area-riservata`, `amministratore` |

Valutare se gli amministratori debbano ricevere anche un ruolo di categoria: la proposta non lo presume. Vietare o risolvere esplicitamente appartenenze simultanee socio/non socio; il comportamento applicativo deve essere deny-by-default finché non definito.

## Role scope e audience

La foundation valida `KEYCLOAK_AUDIENCE` lato NestJS, attualmente destinata a `polo-api`. Mantenere l’audience configurata esistente. Per l’emissione dei client roles in `resource_access.polo-api.roles`:

1. Verificare che il client `polo-web` richieda scope/ruoli del client `polo-api` attraverso un client scope dedicato o scope espliciti.
2. Associare ai role scope solo i ruoli applicativi approvati e necessari a `polo-web`; non abilitare `Full scope allowed` come scorciatoia.
3. Se si disabilita `Full scope allowed`, assegnare i role scope consentiti sul client scope dedicato e collegarlo a `polo-web` (default/optional secondo decisione di sicurezza).
4. Verificare nel token di accesso che audience includa `polo-api` e che i ruoli risultino sotto `resource_access.polo-api.roles`.
5. Non usare realm roles generici per sostituire i client roles applicativi.

Non cambiare client ID, secret, issuer, endpoint o configurazione infrastrutturale nell’ambito di questa proposta.

## Protocol mapper proposti

Sul client scope applicato a `polo-web` configurare solo mapper necessari:

| Claim | Tipo/sorgente | Impostazioni proposte |
| --- | --- | --- |
| `name` | User property / profilo standard | Access token e UserInfo, solo se già compatibile con i mapper standard |
| `email` | User property standard | Includere solo se richiesta dall’interfaccia; mai usarla come chiave identità |
| `groups` | Group Membership | Claim `groups`, formato stringa array, percorsi completi; access token e UserInfo se necessario |
| `resource_access.polo-api.roles` | Client roles | Emissione dei ruoli assegnati dal role scope; non mappare ruoli arbitrari come permessi |

NestJS `/api-be/auth/me` deve restituire una lista limitata e normalizzata di `subject`, nome visualizzato, email, gruppi, ruoli e permessi. Non restituire token o claim grezzi. Il subject è `sub`; issuer va mantenuto come parte della chiave logica (la risposta corrente espone il subject e la configurazione issuer è fissata lato servizio).

Nota implementativa da validare: il backend corrente legge `groups` direttamente dal JWT e i ruoli da `resource_access[KEYCLOAK_CLIENT_ID ?? "polo-api"].roles`. Il protocol mapper deve produrre esattamente questi claim. `KEYCLOAK_CLIENT_ID` in NestJS, se valorizzato, deve identificare il client risorsa `polo-api`, non il client frontend.

## Matrice iniziale da sottoporre a validazione

La matrice seguente è una proposta di discussione, non una policy attiva. In caso di dubbio: negare.

| Funzione | `area-riservata` | `socio-membro` | `non-socio` | `amministratore` |
| --- | --- | --- | --- | --- |
| Aprire area riservata | proposta: sì | — | — | proposta: sì |
| Dashboard / KPI aggregati | da definire | da definire | da definire | da definire |
| Contabilità | da definire | da definire | da definire | da definire |
| Comunicazioni | da definire | da definire | da definire | da definire |
| Fornitori e manutenzioni | da definire | da definire | da definire | da definire |
| Consultare singola anagrafica | mai con il solo ruolo | mai con il solo ruolo | mai con il solo ruolo | solo policy backend e associazione autorizzata |

Decisioni da approvare: visibilità KPI per categoria; accesso e perimetro contabile; comunicazioni pubbliche/riservate; gestione manutenzioni; permessi amministrativi; conflitti tra gruppi; gestione utenti senza categoria. Le policy endpoint NestJS dovranno dichiarare ruoli richiesti esplicitamente tramite guard, e le query dati dovranno filtrare in backend tramite associazione autorizzata. Il frontend può nascondere link solo come comodità d’uso.

## Verifica prima del rilascio

- Controllare i claim di un access token di test in modo sicuro senza registrare token nei log.
- Provare un utente per ciascun gruppo, nessun gruppo, gruppi incompatibili e ruolo sconosciuto.
- Verificare che token senza `area-riservata` siano respinti e che endpoint non autorizzati rispondano 403 dopo autenticazione valida.
- Verificare 401 per token assente/scaduto/non valido e audience/issuer errati.
- Provare accesso a un’anagrafica diversa: backend deve negare o filtrare i dati, indipendentemente da parametri inviati dal browser.
- Verificare che sessione pubblica Auth.js non contenga access token, refresh token o claim completi.
- Eseguire i test di regressione del sito pubblico.

Questi test non sostituiscono il collaudo con Keycloak e dati Zucchetti reali autorizzati. Non sono state apportate modifiche al realm.
