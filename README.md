# KI-søk: prototype

> Prototype. Ikke ki.norge.no eller info.altinn.no.

Klikkbar prototype av variantene A–G fra Figma («KI-Norge portal skisse», #1054, «2. Variantene»), med det ekte innholdet fra **ki.norge.no** og **info.altinn.no**. Ingen KI kalles, og ingenting av det du skriver, blir lagret eller sendt noe sted.

**Nettversjon:** https://olavflar.github.io/ki-sok-prototype/

## Slik bruker du den

- Velg **portal** (KI Norge eller Altinn) på oversiktssiden. Valget styrer innhold, logo, farger, skrift og eksempler.
- Bytt variant med **‹ Forrige** og **Neste ›** nede til venstre. Søket blir med når du bytter, så du kan sammenligne variantene på samme spørsmål.
- **Eksempler å prøve** står på oversiktssiden, med lenker som åpner en variant med søket ferdig utført.
- **Svartid** for det korte svaret kan settes på oversiktssiden.

## Lokalt

```sh
./start.sh            # http://localhost:8080
```

Du kan også åpne `index.html` direkte i nettleseren.

## På den ekte ki.norge.no (bare lokalt)

```sh
./start-ki-norge.sh   # ki.norge.no med prototypen: http://localhost:8090/
                      # oversikt:                  http://localhost:8090/_proto/
```

Skriptet starter ki.norge.no-frontenden fra `~/ki.norge.no` (mot prod-CMS-et, bare lesing) hvis den ikke kjører, og så `proxy.mjs`. Mellomtjeneren sender alt videre til nettstedet, tar bort CSP-hodet lokalt og legger inn `embed.js`. Ingenting i `~/ki.norge.no` endres.

- Forstørrelsesglasset, Ctrl/Cmd+K og nettstedets søkedialog går til `/sok`. Den siden fylles av varianten, inne i nettstedets egen header og footer.
- Treff og kilder lenker til de ekte sidene. Adressene hentes fra `/sitemap.xml`.
- Panelet, «Spør KI»-knappen i B og E og full visning (G) følger med fra side til side.

## Hvordan svarene lages

- `search.js` søker i sidene (BM25 med enkel norsk ordstamme, sammensatte ord og ord med bindestrek).
- **Kort svar** er 2–3 setninger hentet ordrett fra de beste treffene, med kildenummer. Dekker ingen setninger spørsmålet godt nok, vises «fant ikke svar» (variant F).
- **Chatten** bruker samme søk, med de forrige spørsmålene som sammenheng. Spørsmål om egen sak gir en henvisning i stedet for et svar, og et fødselsnummer gir en advarsel. Reglene står i `data.js`.
- Fordi setningene er tatt ut av sammenhengen, kan et svar begynne med «dette» uten at det er klart hva det viser til. Det er en grense ved prototypen, ikke ved en ekte språkmodell.

## Innholdet

`content/ki.js` (83 sider) og `content/altinn.js` (2 261 sider: skjema, hjelp, tilskudd, artikler og nyheter) er hentet fra prod-eksportene av Umbraco (`*.bacpac`) i repoene `~/ki.norge.no` og `~/info.altinn.no`. Bare publiserte sider på bokmål er med, og e-postadresser er fjernet. Kommune- og fylkesskjemaene i Altinn er utelatt.

```sh
tools/oppdater-innhold.sh                       # siste .bacpac i hvert repo
tools/oppdater-innhold.sh ki.bacpac altinn.bacpac
```

Logo og skrift (Instrument Sans, PT Serif, SIL Open Font License) er kopiert fra repoene til `assets/`.
