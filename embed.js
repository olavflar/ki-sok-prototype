// Prototypen inne i den ekte ki.norge.no (lagt inn av proxy.mjs).
// Tar over søkeknappen, Ctrl/Cmd+K og «open-search-dialog», og viser variantene
// på /sok i nettstedets eget oppsett. Panelet og «Spør KI» følger med fra side til side.

(function () {
  const V = window.VARIANTS;
  const PT = window.PORTALS.ki;
  const PAGES = (window.PORTAL_CONTENT && window.PORTAL_CONTENT.ki) || [];
  if (!PAGES.length || !window.Search) return;
  const INDEX = window.Search.build(PAGES);

  // ---------- lagring (delt med fasilitatorsiden på /_proto/) ----------
  const get = (store, key, fallback) => {
    try {
      const raw = store.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };
  const settings = Object.assign(
    { delay: 1800, participant: "", order: [], index: 0, testing: false, embedVariant: "C" },
    get(localStorage, "ki-sok-innstillinger", {}),
  );
  const saveSettings = () => localStorage.setItem("ki-sok-innstillinger", JSON.stringify(settings));
  const variantKey = settings.testing ? settings.order[settings.index] : settings.embedVariant || "C";
  const v = V[variantKey] || V.C;

  // Økten: panelet og siste søk. Sider lagres som nummer i innholdslisten.
  const session = get(sessionStorage, "ki-sok-okt", {});
  if (session.variant !== variantKey) {
    for (const k of Object.keys(session)) delete session[k];
    session.variant = variantKey;
  }
  const saveSession = () => sessionStorage.setItem("ki-sok-okt", JSON.stringify(session));
  const pageNo = (p) => PAGES.indexOf(p);
  const pageOf = (n) => PAGES[n];

  function log(event, detail = "") {
    const entries = get(localStorage, "ki-sok-logg", []);
    entries.push({
      tid: new Date().toISOString(),
      deltaker: settings.testing ? settings.participant : "",
      portal: "ki (ekte side)",
      variant: variantKey,
      hendelse: event,
      detalj: detail,
      side: location.pathname,
    });
    localStorage.setItem("ki-sok-logg", JSON.stringify(entries));
  }

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + " …" : s);
  const excerpt = (p) => p.i || (p.s[0] && p.s[0][1]) || "";
  const sup = (n) => `<sup>${n}</sup>`;

  // ---------- ekte adresser fra sitemap ----------
  let urls = get(sessionStorage, "ki-sok-urls", null);
  const urlReady = urls
    ? Promise.resolve()
    : fetch("/sitemap.xml")
        .then((r) => r.text())
        .then((xml) => {
          urls = {};
          for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
            const path = new URL(m[1]).pathname.replace(/\/$/, "");
            const last = path.split("/").pop();
            if (last && !urls[last]) urls[last] = path;
          }
          sessionStorage.setItem("ki-sok-urls", JSON.stringify(urls));
        })
        .catch(() => (urls = {}));
  const hrefOf = (p) => {
    const segs = [p.g, ...p.u.split("/").filter(Boolean).reverse()];
    for (const s of segs) if (s && urls && urls[s]) return urls[s];
    return null;
  };

  // ---------- søket tas over ----------
  const goSearch = (q) => {
    location.href = "/sok" + (q ? "?q=" + encodeURIComponent(q) : "");
  };
  window.addEventListener(
    "open-search-dialog",
    (e) => {
      e.stopImmediatePropagation();
      goSearch((e.detail && e.detail.query) || "");
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopImmediatePropagation();
        goSearch("");
      }
      if (e.key === "Escape" && session.panel && !document.querySelector(".kisok-full")) {
        closePanel("Esc");
      }
    },
    true,
  );
  document.addEventListener(
    "click",
    (e) => {
      const t = e.target.closest(".search-toggle, a[href='/sok'], a[href^='/sok?']");
      if (t && t.classList.contains("search-toggle")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        log("trykket søkeknappen");
        goSearch("");
      }
    },
    true,
  );

  // ---------- søkesiden ----------
  const onSearchPage = location.pathname.replace(/\/$/, "") === "/sok";
  const S = { query: "", phase: "idle", result: null, feedback: null };

  function submit(q) {
    q = q.trim();
    if (!q) return;
    S.query = q;
    S.result = window.Search.answer(INDEX, q) || { found: false, results: [] };
    S.feedback = null;
    S.phase = v.answer ? "loading" : "done";
    session.lastQuery = q;
    session.lastResult = S.result.found
      ? { sentences: S.result.sentences, sources: S.result.sources.map(pageNo) }
      : { notFound: true };
    if (session.panel && session.panel.mode === "carry") delete session.panel;
    saveSession();
    const url = "/sok?q=" + encodeURIComponent(q);
    if (location.pathname + location.search !== url) history.replaceState(null, "", url);
    log("søkte", q);
    renderSearch();
    renderChrome();
    if (v.answer) {
      setTimeout(() => {
        S.phase = "done";
        log(S.result.found ? "fikk kort svar" : "fant ikke svar", S.result.found ? S.result.sources.map((p) => p.t).join(" | ") : q);
        renderSearch();
        renderChrome();
      }, settings.delay);
    }
  }

  function sourceCard(p, n, quote) {
    const href = hrefOf(p);
    return `
      <a href="${href || "#"}" class="kisok-source ds-focus" data-kisok="page" data-title="${esc(p.t)}" ${href ? "" : 'data-missing="1"'}>
        <span class="kisok-source-n">${n}</span>
        <strong>${esc(p.t)}</strong>
        <span class="kisok-source-meta">${esc(p.k)}</span>
        <span class="kisok-source-excerpt">${esc(quote || excerpt(p))}</span>
      </a>`;
  }

  function feedbackRow(ask) {
    const fb =
      S.feedback == null
        ? `<span>Var svaret nyttig?</span>
           <button type="button" class="ds-button" data-variant="tertiary" data-size="sm" data-kisok="feedback" data-val="ja">Ja</button>
           <button type="button" class="ds-button" data-variant="tertiary" data-size="sm" data-kisok="feedback" data-val="nei">Nei</button>`
        : `<span role="status">Takk for tilbakemeldingen.</span>`;
    return `<div class="kisok-feedback"><div class="kisok-feedback-q">${fb}</div>${
      ask ? `<button type="button" class="ds-button" data-variant="secondary" data-kisok="ask-on">Spør videre</button>` : ""
    }</div>`;
  }

  function answerBlock() {
    if (!v.answer || S.phase === "idle") return "";
    const head = `<div class="kisok-answer-head"><h2 class="ds-heading" data-size="xs">Kort svar</h2><span class="ds-tag" data-color="accent" data-size="sm">Laget av KI</span></div>`;
    if (S.phase === "loading") {
      return `<section class="kisok-answer" aria-busy="true" aria-live="polite">${head}
        <div class="kisok-skeleton"></div><div class="kisok-skeleton w90"></div><div class="kisok-skeleton w60"></div>
        <p class="ds-paragraph kisok-muted" data-size="sm">Lager et kort svar fra sidene …</p></section>`;
    }
    const r = S.result;
    if (!r.found) {
      return `<section class="kisok-answer" aria-live="polite">${head}
        <p class="ds-paragraph">Vi fant ikke et sikkert svar i sidene våre. Se treffene under, eller kontakt oss.</p>
        <div><a class="ds-button" data-variant="secondary" href="/om-oss" data-kisok="link" data-title="Kontakt KI Norge">Kontakt KI Norge →</a></div>
        ${feedbackRow(false)}</section>`;
    }
    const body =
      v.answer === "bullets"
        ? `<ul class="ds-list">${r.sentences.map((s) => `<li>${esc(s.text)}${sup(s.n)}</li>`).join("")}</ul>`
        : `<p class="ds-paragraph">${r.sentences.map((s) => esc(s.text) + sup(s.n)).join(" ")}</p>`;
    const warn =
      v.caution && PT.caution.match.test(S.query)
        ? `<div class="ds-alert" data-color="warning"><h3 class="ds-heading" data-size="2xs">${esc(PT.caution.title)}</h3><p class="ds-paragraph">${esc(PT.caution.text)}</p></div>`
        : "";
    const top = r.sources[0];
    const topHref = hrefOf(top);
    return `<section class="kisok-answer" aria-live="polite">${head}${body}${warn}
      <div><a class="ds-button" data-variant="primary" href="${topHref || "#"}" data-kisok="page" data-title="${esc(top.t)}" ${topHref ? "" : 'data-missing="1"'}>Les hele siden →</a></div>
      <h3 class="ds-heading kisok-small-h" data-size="2xs">Kilder</h3>
      <div class="kisok-sources ${r.sources.length === 1 ? "one" : ""}">${r.sources
        .map((p, i) => sourceCard(p, i + 1, (r.sentences.find((s) => s.n === i + 1) || {}).text))
        .join("")}</div>
      ${feedbackRow(v.askInAnswer)}</section>`;
  }

  function hitItem(x) {
    const p = x.doc.page;
    const href = hrefOf(p);
    return `<li class="search-result-item">
      <p class="search-result-headline"><a class="ds-link search-result-title" href="${href || "#"}" data-kisok="page" data-title="${esc(p.t)}" ${href ? "" : 'data-missing="1"'}>${esc(p.t)}</a>
      <span class="ds-tag search-result-tag" data-color="accent" data-size="sm">${esc(p.k)}</span></p>
      <p class="search-result-excerpt">${esc(cut(excerpt(p), 200))}</p>
      ${href ? `<p class="search-result-url">ki.norge.no${esc(href)}</p>` : ""}</li>`;
  }

  function hitList() {
    if (S.phase === "idle") return "";
    const r = S.result;
    let kind = v.hits;
    if (!kind && !r.found) kind = "flat";
    if (!kind) return "";
    const res = r.results;
    if (!res.length)
      return `<section class="kisok-hits"><h2 class="ds-heading" data-size="xs">Ingen treff</h2><p class="ds-paragraph">Ingen resultater for «${esc(S.query)}». Prøv et annet søkeord.</p></section>`;
    if (kind === "grouped") {
      const best = res.filter((x) => x.score >= res[0].score * 0.4).slice(0, 5);
      const rest = res.slice(best.length);
      return `<section class="kisok-hits search-results"><h2 class="ds-heading" data-size="xs">Mest relevante treff (${best.length})</h2>
        <ul class="search-results-list">${best.map(hitItem).join("")}</ul>
        ${rest.length ? `<details class="ds-details" data-kisok-log="andre treff"><summary>Andre treff (${rest.length})</summary><div><ul class="search-results-list">${rest.slice(0, 20).map(hitItem).join("")}</ul></div></details>` : ""}
      </section>`;
    }
    return `<section class="kisok-hits search-results"><h2 class="ds-heading" data-size="xs">${res.length} treff</h2>
      <ul class="search-results-list">${res.slice(0, 10).map(hitItem).join("")}</ul>
      ${res.length > 10 ? `<details class="ds-details" data-kisok-log="flere treff"><summary>Vis flere treff</summary><div><ul class="search-results-list">${res.slice(10, 30).map(hitItem).join("")}</ul></div></details>` : ""}
    </section>`;
  }

  let searchRoot = null;
  function renderSearch() {
    if (!searchRoot) return;
    const ai = !!v.answer;
    const hint = v.hint || (ai ? `Skriv med egne ord, for eksempel «${PT.example}»` : "");
    const active = document.activeElement && document.activeElement.id === "kisok-q";
    searchRoot.innerHTML = `
      <h1 class="ds-heading" data-size="lg">Søk</h1>
      <form class="kisok-search" role="search" data-kisok-form="search">
        <div class="ds-field">
          <label class="ds-label" for="kisok-q">${ai ? "Søk eller still et spørsmål" : "Søk på ki.norge.no"}</label>
          ${hint ? `<div data-field="description" id="kisok-q-hint">${esc(hint)}</div>` : ""}
          <div class="kisok-search-row">
            <input class="ds-input" id="kisok-q" type="search" autocomplete="off" value="${esc(S.query)}" ${hint ? 'aria-describedby="kisok-q-hint"' : ""}>
            <button class="ds-button" data-variant="primary" type="submit">Søk</button>
          </div>
        </div>
      </form>
      ${answerBlock()}
      ${hitList()}`;
    if (active || S.phase === "idle") {
      const q = document.getElementById("kisok-q");
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
    }
  }

  function mountSearchPage() {
    const main = document.getElementById("main-content");
    if (!main) return;
    document.title = "Søk | KI Norge";
    main.innerHTML = `<section data-layout-block="content" class="kisok-page"><div class="kisok-inner"></div></section>`;
    searchRoot = main.querySelector(".kisok-inner");
    const q = new URLSearchParams(location.search).get("q");
    log("åpnet søkesiden", q || "");
    urlReady.then(() => (q ? submit(q) : renderSearch()));
  }

  // ---------- panel ----------
  function welcome() {
    return { role: "assistant", html: "Hei! Jeg er en KI-assistent. Jeg svarer ut fra sidene på ki.norge.no. Hva lurer du på?" };
  }

  function openPanel(mode) {
    if (mode === "carry") {
      const r = session.lastResult || { notFound: true };
      const n = r.notFound ? 0 : r.sources.length;
      session.panel = {
        mode,
        consent: v.consent ? "pending" : null,
        busy: false,
        asked: [session.lastQuery],
        sources: r.notFound ? [] : [...r.sources],
        messages: [
          { role: "user", html: esc(session.lastQuery) },
          r.notFound
            ? { role: "assistant", html: esc(PT.notFoundChat) }
            : {
                role: "assistant",
                html: "Kort svar fra søket: " + esc(r.sentences[0].text) + sup(r.sentences[0].n),
                chip: `Fra søket · ${n} ${n === 1 ? "kilde" : "kilder"}`,
              },
        ],
      };
      log("åpnet Spør videre");
    } else {
      session.panel = { mode, consent: null, busy: false, asked: [], sources: [], messages: [welcome()] };
      log("åpnet Spør KI");
    }
    saveSession();
    renderChrome();
    const el = document.getElementById("kisok-panel-input") || document.querySelector(".kisok-consent .ds-button");
    if (el) el.focus();
  }

  function closePanel(how) {
    delete session.panel;
    saveSession();
    log("lukket panel", how || "");
    renderChrome();
  }

  function reply(text) {
    const p = session.panel;
    if (/\b\d{11}\b|\b\d{6}\s\d{5}\b/.test(text)) {
      return { role: "assistant", kind: "pii", html: "Det ser ut som du skrev et fødselsnummer. Ikke skriv det her. Jeg trenger det ikke for å svare." };
    }
    if (PT.referral.match.test(text)) {
      return { role: "assistant", kind: "henvisning", html: esc(PT.referral.text), action: { label: PT.referral.action, href: "/om-oss" } };
    }
    const a = window.Search.answer(INDEX, text, p.asked.slice(-2).join(" "), {
      max: 2,
      ctxWeight: 0.7,
      prefer: p.sources.map(pageOf),
    });
    if (!a || !a.found) return { role: "assistant", kind: "ikke funnet", html: esc(PT.notFoundChat), action: { label: PT.contact, href: "/om-oss" } };
    for (const s of a.sources) if (!p.sources.includes(pageNo(s))) p.sources.push(pageNo(s));
    return {
      role: "assistant",
      kind: "svar",
      html: a.sentences.map((s) => esc(s.text) + sup(s.n)).join(" "),
      sources: a.sources.map((page, i) => ({ page: pageNo(page), n: i + 1, quote: (a.sentences.find((s) => s.n === i + 1) || {}).text })),
    };
  }

  function send(text) {
    const p = session.panel;
    text = text.trim();
    if (!text || p.busy) return;
    p.messages.push({ role: "user", html: esc(text) });
    p.busy = true;
    saveSession();
    log("spurte i chat", text);
    renderChrome();
    setTimeout(
      () => {
        const m = reply(text);
        p.asked.push(text);
        p.messages.push(m);
        p.busy = false;
        saveSession();
        log("chat: " + m.kind, m.sources ? m.sources.map((s) => pageOf(s.page).t).join(" | ") : "");
        renderChrome();
        const input = document.getElementById("kisok-panel-input");
        if (input) input.focus();
      },
      Math.max(600, settings.delay * 0.7),
    );
  }

  function message(m) {
    let extra = "";
    if (m.chip) extra += `<span class="ds-tag" data-color="accent" data-size="sm">${m.chip}</span>`;
    if (m.sources) extra += m.sources.map((s) => sourceCard(pageOf(s.page), s.n, s.quote)).join("");
    if (m.action) extra += `<div><a class="ds-button" data-variant="secondary" data-size="sm" href="${m.action.href}" data-kisok="link" data-title="${esc(m.action.label)}">${esc(m.action.label)}</a></div>`;
    return `<div class="kisok-msg ${m.role}"><div>${m.html}</div>${extra}</div>`;
  }

  function panelHtml() {
    const p = session.panel;
    if (!p) return "";
    const title = p.mode === "carry" ? "Spør videre" : "Spør KI";
    let tail = "";
    let footer = "";
    if (p.consent === "pending") {
      tail = `<div class="kisok-consent">
          <h3 class="ds-heading" data-size="2xs">Vil du fortsette samtalen?</h3>
          <p class="ds-paragraph" data-size="sm">For å svare på oppfølgingsspørsmål behandler vi det du skriver. Ikke skriv navn eller fødselsnummer. <a class="ds-link" href="/personvernerklaering">Les mer om hvordan vi behandler opplysningene.</a></p>
          <div class="kisok-row"><button type="button" class="ds-button" data-variant="primary" data-kisok="consent" data-val="ja">Jeg samtykker</button><button type="button" class="ds-button" data-variant="secondary" data-kisok="consent" data-val="nei">Nei takk</button></div>
        </div><p class="ds-paragraph kisok-muted" data-size="xs">Svaret fra søket blir stående, også om du sier nei.</p>`;
    } else if (p.consent === "nei") {
      tail = `<p class="ds-paragraph kisok-muted" data-size="xs">Du har ikke startet en samtale. Svaret fra søket står over.</p>`;
    } else {
      footer = `<footer class="kisok-panel-foot">
          <p class="ds-paragraph kisok-muted" data-size="xs">${p.mode === "carry" ? "" : "KI kan ta feil. "}Ikke skriv fødselsnummer eller helseopplysninger.</p>
          <form data-kisok-form="chat" class="kisok-chat-form">
            <label for="kisok-panel-input" class="ds-sr-only">Skriv et oppfølgingsspørsmål</label>
            <input class="ds-input" id="kisok-panel-input" autocomplete="off" placeholder="Skriv et oppfølgingsspørsmål" ${p.busy ? "disabled" : ""}>
            <button class="ds-button" data-variant="primary" type="submit" ${p.busy ? "disabled" : ""}>Send</button>
          </form>
          ${p.mode === "carry" ? `<button type="button" class="ds-link kisok-full-link" data-kisok="full">Åpne i full visning ↗</button>` : ""}
        </footer>`;
    }
    return `<aside class="kisok-panel" data-color="accent" aria-labelledby="kisok-panel-title">
        <header class="kisok-panel-head"><h2 class="ds-heading" data-size="xs" id="kisok-panel-title">${title}</h2>
          <button type="button" class="ds-button" data-variant="tertiary" data-icon="true" data-size="sm" data-kisok="close" aria-label="Lukk ${title}">✕</button></header>
        <div class="kisok-messages" aria-live="polite">${p.messages.map(message).join("")}
          ${p.busy ? `<div class="kisok-msg assistant kisok-typing">Skriver …</div>` : ""}${tail}</div>
        ${footer}
      </aside>`;
  }

  function fullHtml() {
    const p = session.panel;
    if (!p || !session.full) return "";
    const first = p.messages.find((m) => m.role === "user");
    const blocked = p.consent === "nei" || p.consent === "pending";
    return `<div class="kisok-full" data-color="accent" role="dialog" aria-modal="true" aria-labelledby="kisok-full-title">
      <aside class="kisok-threads">
        <img src="/_proto/assets/ki-norge-logo.svg" alt="KI Norge" class="kisok-full-logo">
        <button type="button" class="ds-button" data-variant="secondary">Filtrer sider</button>
        <button type="button" class="ds-button" data-variant="tertiary">+ Ny tråd</button>
        <p class="kisok-muted">I dag</p>
        <span class="kisok-thread active">${first ? first.html : "Ny samtale"}</span>
        <p class="kisok-muted">Siste 7 dager</p>
        ${PT.threads.map((t) => `<span class="kisok-thread">${esc(t)}</span>`).join("")}
        <button type="button" class="ds-link kisok-back" data-kisok="close-full">← Tilbake til siden</button>
      </aside>
      <main class="kisok-conversation">
        <div class="kisok-col-head"><h1 class="ds-heading" data-size="sm" id="kisok-full-title">Assistent</h1><span class="kisok-muted">Svarer fra ki.norge.no</span></div>
        <div class="kisok-messages wide" aria-live="polite">${p.messages.map(message).join("")}${p.busy ? `<div class="kisok-msg assistant kisok-typing">Skriver …</div>` : ""}</div>
        ${
          blocked
            ? `<p class="kisok-muted">Du må samtykke for å fortsette samtalen.</p>`
            : `<form data-kisok-form="chat" class="kisok-chat-form big"><label for="kisok-panel-input" class="ds-sr-only">Still et oppfølgingsspørsmål</label>
               <input class="ds-input" id="kisok-panel-input" autocomplete="off" placeholder="Still et oppfølgingsspørsmål …" ${p.busy ? "disabled" : ""}>
               <button class="ds-button" data-variant="primary" type="submit">Send</button></form>
               <p class="kisok-muted kisok-center">KI kan ta feil. Sjekk svaret mot kildene.</p>`
        }
      </main>
      <aside class="kisok-source-col"><h2 class="ds-heading" data-size="xs">Kilder</h2>
        ${p.sources.length ? p.sources.map((n, i) => sourceCard(pageOf(n), i + 1)).join("") : `<p class="kisok-muted">Ingen kilder ennå.</p>`}
      </aside></div>`;
  }

  function testBarHtml() {
    if (settings.testing) {
      const n = settings.order.length;
      const i = settings.index;
      return `<div class="kisok-testbar"><span>${esc(settings.participant || "Deltaker")} · Løsning ${i + 1} av ${n}</span>
        <button type="button" data-kisok="next">${i >= n - 1 ? "Avslutt testen" : "Neste løsning ›"}</button></div>`;
    }
    return `<div class="kisok-testbar"><span>Prototype · Variant ${variantKey}: ${esc(v.name)}</span><a href="/_proto/">Oversikt</a></div>`;
  }

  // Panel, «Spør KI», full visning og testlinje ligger utenfor main og følger med på alle sider.
  let chrome = null;
  let toastText = null;
  function renderChrome() {
    if (!chrome) {
      chrome = document.createElement("div");
      chrome.id = "kisok-chrome";
      document.body.appendChild(chrome);
    }
    const showAi = v.aiButton && !session.panel && (variantKey === "E" || session.lastQuery);
    chrome.innerHTML =
      panelHtml() +
      fullHtml() +
      (showAi ? `<button type="button" class="kisok-ai-btn ds-focus" data-kisok="ask-empty"><span aria-hidden="true">✦</span> Spør KI</button>` : "") +
      testBarHtml() +
      (toastText ? `<div class="kisok-toast" role="status">${esc(toastText)}</div>` : "");
    document.body.classList.toggle("kisok-has-panel", !!session.panel && !session.full);
    document.body.classList.toggle("kisok-has-full", !!session.full);
    const box = chrome.querySelector(".kisok-messages");
    if (box) box.scrollTop = box.scrollHeight;
  }

  function toast(t) {
    toastText = t;
    renderChrome();
    setTimeout(() => {
      toastText = null;
      renderChrome();
    }, 2600);
  }

  // ---------- hendelser ----------
  document.addEventListener("submit", (e) => {
    const form = e.target.closest("[data-kisok-form]");
    if (!form) return;
    e.preventDefault();
    if (form.dataset.kisokForm === "search") submit(form.querySelector("#kisok-q").value);
    else send(form.querySelector("#kisok-panel-input").value);
  });

  document.addEventListener(
    "toggle",
    (e) => {
      if (e.target.matches && e.target.matches("details[data-kisok-log]") && e.target.open) log("åpnet " + e.target.dataset.kisokLog);
    },
    true,
  );

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-kisok]");
    if (!el) return;
    const act = el.dataset.kisok;
    switch (act) {
      case "page":
      case "link":
        log("klikket", el.dataset.title);
        if (el.dataset.missing) {
          e.preventDefault();
          toast(`Fant ikke adressen til «${el.dataset.title}».`);
        }
        break;
      case "feedback":
        S.feedback = el.dataset.val;
        log("nyttig?", el.dataset.val);
        renderSearch();
        break;
      case "ask-on":
        openPanel("carry");
        break;
      case "ask-empty":
        openPanel("empty");
        break;
      case "close":
        closePanel();
        break;
      case "consent":
        session.panel.consent = el.dataset.val;
        saveSession();
        log("samtykke", el.dataset.val);
        renderChrome();
        break;
      case "full":
        session.full = true;
        saveSession();
        log("trykket Åpne i full visning");
        renderChrome();
        break;
      case "close-full":
        session.full = false;
        saveSession();
        log("lukket full visning");
        renderChrome();
        break;
      case "next":
        log("ferdig med løsning", variantKey);
        settings.index += 1;
        sessionStorage.removeItem("ki-sok-okt");
        if (settings.index >= settings.order.length) {
          settings.testing = false;
          saveSettings();
          log("avsluttet test");
          location.href = "/_proto/";
        } else {
          saveSettings();
          location.href = "/";
        }
        break;
    }
  });

  // ---------- start ----------
  log("åpnet side", location.pathname);
  urlReady.then(renderChrome);
  if (onSearchPage) mountSearchPage();
})();
