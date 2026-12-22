# Brukertest: KI-søk

Klikkbar prototype av variantene A–G fra Figma («KI-Norge portal skisse», #1054, «2. Variantene»), med det ekte innholdet fra **ki.norge.no** og **info.altinn.no**. Ingen KI kalles, og ingenting sendes ut av maskinen.

> Prototype for brukertest. Ikke ki.norge.no eller info.altinn.no.

**Nettversjon:** https://olavflar.github.io/ki-sok-brukertest/ (den frittstående prototypen, med KI Norge og Altinn). Versjonen på den ekte ki.norge.no må kjøres lokalt, se under.

## Start

```sh
./start.sh          # http://localhost:8080
```

Du kan også åpne `index.html` direkte i nettleseren.

## På den ekte ki.norge.no

```sh
./start-ki-norge.sh   # ki.norge.no med prototypen: http://localhost:8090/
                      # fasilitatorsiden:          http://localhost:8090/_proto/
```

Skriptet starter ki.norge.no-frontenden fra `~/ki.norge.no` (mot prod-CMS-et, bare lesing) hvis den ikke kjører, og så `proxy.mjs`. Mellomtjeneren sender alt videre til nettstedet, tar bort CSP-hodet lokalt og legger inn `embed.js`. Ingenting i `~/ki.norge.no` endres.

- Forstørrelsesglasset, Ctrl/Cmd+K og alle åpninger av nettstedets søkedialog går til `/sok`. Den siden fylles av varianten, inne i nettstedets egen header og footer.
- Treff og kilder lenker til de ekte sidene. Adressene hentes fra `/sitemap.xml`.
- Panelet («Spør videre» og «Spør KI»), «Spør KI»-knappen i B og E og full visning (G) følger med når deltakeren går fra side til side.
- Velg variant eller start en test på fasilitatorsiden. I testmodus går «Neste løsning» tilbake til forsiden av ki.norge.no.
- Loggen tar også med hvilken side deltakeren var på.

## Slik bruker du den

- **Portal**: velg KI Norge eller Altinn øverst på forsiden. Valget styrer innhold, logo, farger, skrift, meny og oppgaver. En lenke kan også velge portal: `#/v/C?portal=altinn&q=...`.
- **Start en test**: skriv deltakerkode (ikke navn), velg løsninger, og trykk «Start testen». I testmodus ser deltakeren bare «Løsning 1 av 5» nede til venstre.
- **Oppgaver** for hver portal står på forsiden, med lenker som åpner en variant med søket ferdig utført.
- **Logg**: søk, klikk, samtykke, «Var svaret nyttig?» og chatspørsmål lagres i nettleseren (localStorage), med portal og variant. Last ned som CSV eller JSON.

## Hvordan svarene lages

- `search.js` søker i sidene (BM25 med enkel norsk ordstamme, sammensatte ord og ord med bindestrek).
- **Kort svar** er 2–3 setninger hentet ordrett fra de beste treffene, med kildenummer. Finner den ikke setninger som dekker spørsmålet godt nok, vises «fant ikke svar» (variant F).
- **Chatten** bruker samme søk, med de forrige spørsmålene som sammenheng. Spørsmål om egen sak («Hvorfor har jeg fått …», «Kan kommunen min bruke …») gir en henvisning i stedet for et svar, og et fødselsnummer gir en advarsel. Reglene står i `data.js`.
- Fordi setningene er tatt ut av sammenhengen, kan et svar begynne med «dette» uten at det er klart hva det viser til. Det er en grense ved prototypen, ikke ved en ekte språkmodell.

## Innholdet

`content/ki.js` (83 sider) og `content/altinn.js` (2 261 sider: skjema, hjelp, tilskudd, artikler og nyheter) er hentet fra prod-eksportene av Umbraco (`*.bacpac`) i repoene `~/ki.norge.no` og `~/info.altinn.no`. Bare publiserte sider på bokmål er med. Kommune- og fylkesskjemaene i Altinn er utelatt, fordi de er tusenvis av nesten like sider.

Bygg innholdet på nytt fra en nyere eksport:

```sh
tools/oppdater-innhold.sh                       # siste .bacpac i hvert repo
tools/oppdater-innhold.sh ki.bacpac altinn.bacpac
```

Logo og skrift (Instrument Sans, PT Serif, SIL Open Font License) er kopiert fra repoene til `assets/`.
