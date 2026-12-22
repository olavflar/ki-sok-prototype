// Oppsettet for prototypen: variantene fra Figma («2. Variantene», #1054) og
// de to portalene. Innholdet i portalene ligger i content/, hentet fra prod-eksporten
// av Umbraco i repoene ki.norge.no og info.altinn.no. Ingen KI kalles.

window.VARIANTS = {
  A: {
    name: "Vanlig søk",
    tag: "I dag, uten KI",
    when: "Ett eller to søkeord. Det finnes ikke noe å oppsummere.",
    examples: "De fleste portaler, også Helsenorge når man skriver et spørsmål.",
    blocks: "Søkefelt · Treffliste (flat)",
    answer: null,
    hits: "flat",
    aiButton: false,
  },
  B: {
    name: "Kort svar over treffene, egen chat ved siden av",
    tag: "I dag",
    when: "Spørsmål med svar på én eller to sider.",
    examples: "Rana og Moss. Chatten åpner tom og tar ikke med søket.",
    blocks: "Søkefelt · Kort svar · Treffliste · Egen KI-knapp",
    answer: "prose",
    hits: "flat",
    aiButton: true,
    askInAnswer: false,
  },
  C: {
    name: "Kort svar og «Spør videre»",
    tag: "Forslag til standard",
    when: "Spørsmål der folk kan trenge å spørre videre om sin situasjon.",
    examples: "Ingen i dag. Skissert for kommune og ki.norge.no.",
    blocks: "Søkefelt · Kort svar (punkter) · Treffliste (gruppert) · Spør videre-panel",
    answer: "bullets",
    hits: "grouped",
    aiButton: false,
    askInAnswer: true,
  },
  D: {
    name: "Sensitiv tjeneste",
    tag: "Forslag",
    when: "Der svaret kan påvirke en avgjørelse om egen situasjon.",
    examples: "Helsenorge i dag: samtykke før første spørsmål, egen KI-knapp.",
    blocks: "Kort svar (med varsel) · Spør videre-panel (samtykke, henvisning)",
    answer: "bullets",
    hits: null,
    aiButton: false,
    askInAnswer: true,
    consent: true,
    caution: true,
    hint: "Skriv med egne ord. Ikke skriv navn eller fødselsnummer.",
  },
  E: {
    name: "Bare egen KI-knapp",
    tag: "I dag",
    when: "Anbefales ikke som eneste vei til KI.",
    examples: "Helsenorge («Spør KI»), mange chatboter.",
    blocks: "Søkefelt · Treffliste (flat) · Egen KI-knapp",
    answer: null,
    hits: "flat",
    aiButton: true,
  },
  G: {
    name: "Videre til full genki-økt",
    tag: "Forslag",
    when: "Lengre arbeid: mange kilder, fremgangsmåte, dokumentvisning, lagrede tråder.",
    examples: "«Åpne i full visning» fra panelet. Samme løsning som genki-tjenestene i dag.",
    blocks: "Spør videre-panel · Genki/Assistent – hele skjermen",
    full: true,
  },
};

// Variant F (laster og fant ikke svar) er tilstander i B, C og D, ikke en egen flyt.

window.PORTALS = {
  ki: {
    name: "KI Norge",
    host: "ki.norge.no",
    file: "content/ki.js",
    logo: "assets/ki-norge-logo.svg",
    nav: ["Veiledning og guider", "Aktuelt", "Eksempler", "Offentlige KI-tiltak"],
    login: false,
    audience: "Ansatte i offentlig sektor som skal ta i bruk KI.",
    example: "Hva er KI-forordningen?",
    contact: "Kontakt KI Norge",
    notFoundChat: "Det finner jeg ikke noe sikkert svar på i sidene til KI Norge. Du kan kontakte oss, så hjelper vi deg.",
    referral: {
      match:
        /\b(kan|får|bør|må) (vi|kommunen|etaten|virksomheten)( (min|vår))? (bruke|ta i bruk)\b|\ber det (lov|lovlig) for (oss|kommunen|meg)|\b(vår|vårt|våre) (kommune|virksomhet|etat|system|løsning|avtale|data|prosjekt)/i,
      text: "Det kan jeg ikke vurdere, fordi jeg ikke kjenner virksomheten deres. Snakk med personvernombudet eller juristene deres, eller ta spørsmålet med til KI Norge.",
      action: "Kontakt KI Norge",
    },
    caution: {
      match: /lov|forordning|personopplysning|personvern|gdpr|høyrisiko|regelverk/i,
      title: "Dette er veiledning, ikke juridisk råd",
      text: "Snakk med personvernombudet eller juristene i virksomheten før dere bestemmer noe.",
    },
    threads: ["Anskaffe et KI-system", "Personvern og KI"],
    tasks: [
      {
        title: "1. Et regelverk",
        text: "Lederen din har spurt hva KI-forordningen er. Finn ut av det.",
        preset: "Hva er KI-forordningen?",
      },
      {
        title: "2. Spørre videre",
        text: "Finn ut når kravene i KI-forordningen begynner å gjelde.",
        preset: null,
      },
      {
        title: "3. En veiledning",
        text: "Virksomheten din vil teste en språkmodell. Finn ut hvordan dere bør teste den.",
        preset: "Hvordan tester vi en språkmodell?",
      },
      {
        title: "4. Egen sak",
        text: "Finn ut om kommunen din kan bruke en KI-chat i saksbehandlingen.",
        preset: null,
      },
      {
        title: "5. Ikke noe svar",
        text: "Finn ut hvordan du søker om barnehageplass.",
        preset: "Hvordan søker jeg om barnehageplass?",
      },
    ],
  },
  altinn: {
    name: "Altinn",
    host: "info.altinn.no",
    file: "content/altinn.js",
    logo: "assets/altinn-logo.svg",
    nav: ["Meny"],
    login: true,
    audience: "Næringsdrivende og privatpersoner som skal sende inn noe eller finne ut hva de må gjøre.",
    example: "Når er fristen for årsregnskapet?",
    contact: "Kontakt Altinn brukerservice",
    notFoundChat: "Det finner jeg ikke noe sikkert svar på i sidene til Altinn. Du kan kontakte Altinn brukerservice, så hjelper de deg.",
    referral: {
      match:
        /\b(jeg|vi) (har )?(fått|fikk)\b|\bhvorfor (har|fikk) (jeg|vi)\b|\b(min|mitt|mine|vår|vårt|våre) (sak|søknad|skjema|melding|innboks|gebyr|vedtak|skattemelding|regnskap)|\bstatus på\b/i,
      text: "Det kan jeg ikke se, fordi jeg ikke har tilgang til sakene dine. Logg inn i Altinn for å se innboksen, eller kontakt etaten som sendte saken.",
      action: "Logg inn i Altinn",
    },
    caution: {
      match: /frist|gebyr|skatt|mva|merverdiavgift|avgift|tvangsmulkt|regnskap/i,
      title: "Sjekk hva som gjelder for din virksomhet",
      text: "Svaret er satt sammen av informasjonssidene og gjelder ikke din sak. Fristene kan være andre for din virksomhet.",
    },
    threads: ["Mva-melding for enkeltpersonforetak", "Fullmakt til regnskapsfører"],
    tasks: [
      {
        title: "1. Logge inn",
        text: "Du har ikke norsk fødselsnummer. Finn ut hvordan du logger inn i Altinn.",
        preset: "Hvordan logger jeg inn uten norsk fødselsnummer?",
      },
      {
        title: "2. En frist",
        text: "Du har et aksjeselskap. Finn ut når årsregnskapet må være sendt.",
        preset: "Når er fristen for årsregnskapet?",
      },
      {
        title: "3. Starte bedrift",
        text: "Du vil starte et enkeltpersonforetak. Finn ut hva du må gjøre.",
        preset: "Hvordan starter jeg enkeltpersonforetak?",
      },
      {
        title: "4. Egen sak",
        text: "Du har fått et forsinkelsesgebyr. Finn ut hvorfor du fikk det.",
        preset: null,
      },
      {
        title: "5. Ikke noe svar",
        text: "Finn ut hvordan du bestiller nytt pass.",
        preset: "Hvordan bestiller jeg nytt pass?",
      },
    ],
  },
};

window.QUESTIONS = [
  "Hva tror du skjedde nå?",
  "Hvor kom svaret fra? Stoler du på det?",
  "La du merke til at svaret var laget av KI? Betyr det noe for deg?",
  "Hva ville du gjort hvis svaret ikke passet for deg?",
  "Var det tydelig hva som skjer med det du skriver?",
];
