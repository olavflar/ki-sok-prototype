// Brukertest av KI-søk. Ren HTML og JavaScript, ingen avhengigheter.
// Ruter: #/ (fasilitator), #/v/<A-E>?q=<søk>&portal=<ki|altinn> (variant), #/full (full visning).

(function () {
  const V = window.VARIANTS;
  const PORTALS = window.PORTALS;
  // Servert av proxy.mjs: da finnes den ekte ki.norge.no på samme adresse.
  const REAL = location.pathname.startsWith("/_proto");
  const app = document.getElementById("app");

  // ---------- lagring ----------
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      localStorage.setItem(key, JSON.stringify(value));
    },
  };

  const settings = Object.assign(
    {
      portal: "ki",
      delay: 1800,
      participant: "",
      order: [],
      index: 0,
      testing: false,
      shuffle: true,
      picked: ["A", "B", "C", "D", "E"],
      embedVariant: "C",
    },
    store.get("ki-sok-innstillinger", {}),
  );
  if (!PORTALS[settings.portal]) settings.portal = "ki";
  const saveSettings = () => store.set("ki-sok-innstillinger", settings);
  const portal = () => PORTALS[settings.portal];

  function log(event, detail = "") {
    const entries = store.get("ki-sok-logg", []);
    entries.push({
      tid: new Date().toISOString(),
      deltaker: settings.testing ? settings.participant : "",
      portal: settings.portal,
      variant: S.variant || "",
      hendelse: event,
      detalj: detail,
    });
    store.set("ki-sok-logg", entries);
  }

  // ---------- innhold ----------
  const indexes = {};
  let loading = null;
  function ensureContent(key, done) {
    if (indexes[key]) return done();
    if (loading === key) return;
    loading = key;
    const build = () => {
      indexes[key] = window.Search.build(window.PORTAL_CONTENT[key]);
      loading = null;
      done();
    };
    if (window.PORTAL_CONTENT && window.PORTAL_CONTENT[key]) return build();
    const s = document.createElement("script");
    s.src = PORTALS[key].file;
    s.onload = build;
    s.onerror = () => {
      loading = null;
      app.innerHTML = `<p class="home">Fant ikke ${esc(PORTALS[key].file)}.</p>`;
    };
    document.head.appendChild(s);
  }
  const index = () => indexes[settings.portal];

  function applyTheme() {
    document.body.dataset.portal = settings.portal;
    document.title = `Brukertest: KI-søk · ${portal().name}`;
  }

  // ---------- tilstand ----------
  const fresh = () => ({
    variant: null,
    query: "",
    submitted: "",
    phase: "idle", // idle | loading | done
    result: null,
    feedback: null,
    panel: null,
    toast: null,
    clearArmed: false,
  });
  let S = fresh();
  let timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const cut = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + " …" : s);
  const excerpt = (page) => page.i || (page.s[0] && page.s[0][1]) || "";
  const sup = (n) => `<sup>${n}</sup>`;

  // ---------- ruting ----------
  function parseHash() {
    const [path, qs] = location.hash.replace(/^#/, "").split("?");
    const params = new URLSearchParams(qs || "");
    const p = params.get("portal");
    const m = path.match(/^\/v\/([A-G])$/);
    if (m && V[m[1]] && !V[m[1]].full) return { page: "variant", v: m[1], q: params.get("q"), portal: p };
    if (path === "/full" || (m && m[1] === "G")) return { page: "full", portal: p };
    return { page: "home", portal: p };
  }

  let route = parseHash();
  function onRoute() {
    const prev = route;
    route = parseHash();
    if (route.portal && PORTALS[route.portal] && route.portal !== settings.portal) {
      settings.portal = route.portal;
      saveSettings();
      S = fresh();
    }
    applyTheme();
    if (route.page !== "home" && !index()) {
      app.innerHTML = `<p class="loading-content">Laster innholdet fra ${esc(portal().host)} …</p>`;
      ensureContent(settings.portal, onRoute);
      return;
    }
    if (route.page === "variant") {
      const returning = prev.page === "full" && S.variant === route.v;
      if (!returning) {
        clearTimers();
        S = fresh();
        S.variant = route.v;
        log("åpnet variant", route.v);
        if (route.q) {
          S.query = route.q;
          submit();
          return;
        }
      }
    } else if (route.page === "full") {
      log("åpnet full visning");
      if (!S.panel) S.panel = newPanel("empty");
    }
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", onRoute);

  // ---------- søk ----------
  function submit() {
    const q = S.query.trim();
    if (!q) return;
    clearTimers();
    const v = V[S.variant];
    S.submitted = q;
    S.result = window.Search.answer(index(), q) || { found: false, results: [] };
    S.feedback = null;
    S.panel = null;
    S.phase = v.answer ? "loading" : "done";
    log("søkte", q);
    render();
    if (v.answer) {
      later(() => {
        S.phase = "done";
        const r = S.result;
        log(r.found ? "fikk kort svar" : "fant ikke svar", r.found ? r.sources.map((p) => p.t).join(" | ") : q);
        render();
      }, settings.delay);
    }
  }

  // ---------- panel ----------
  function welcome() {
    return {
      role: "assistant",
      html: `Hei! Jeg er en KI-assistent. Jeg svarer ut fra sidene på ${esc(portal().host)}. Hva lurer du på?`,
    };
  }

  function newPanel(mode) {
    return { mode, consent: null, busy: false, messages: [welcome()], asked: [], sources: [] };
  }

  function openPanel(mode) {
    const v = V[S.variant];
    if (mode === "carry") {
      const r = S.result;
      const n = r.found ? r.sources.length : 0;
      S.panel = {
        mode,
        consent: v.consent ? "pending" : null,
        busy: false,
        asked: [S.submitted],
        sources: r.found ? [...r.sources] : [],
        messages: [
          { role: "user", html: esc(S.submitted) },
          r.found
            ? {
                role: "assistant",
                html: "Kort svar fra søket: " + esc(r.sentences[0].text) + sup(r.sentences[0].n),
                chip: `Fra søket · ${n} ${n === 1 ? "kilde" : "kilder"}`,
              }
            : { role: "assistant", html: esc(portal().notFoundChat) },
        ],
      };
      log("åpnet Spør videre");
    } else {
      S.panel = newPanel(mode);
      log("åpnet Spør KI");
    }
    render();
    focusPanel();
  }

  function focusPanel() {
    const el = document.getElementById("panel-input") || document.querySelector(".consent .btn");
    if (el) el.focus();
  }

  function reply(text) {
    const p = S.panel;
    const pt = portal();
    if (/\b\d{11}\b|\b\d{6}\s\d{5}\b/.test(text)) {
      return {
        role: "assistant",
        kind: "pii",
        html: "Det ser ut som du skrev et fødselsnummer. Ikke skriv det her. Jeg trenger det ikke for å svare.",
      };
    }
    if (pt.referral.match.test(text)) {
      return { role: "assistant", kind: "henvisning", html: esc(pt.referral.text), action: pt.referral.action };
    }
    const context = p.asked.slice(-2).join(" ");
    const a = window.Search.answer(index(), text, context, { max: 2, ctxWeight: 0.7, prefer: p.sources });
    if (!a || !a.found) return { role: "assistant", kind: "ikke funnet", html: esc(pt.notFoundChat), action: pt.contact };
    for (const s of a.sources) if (!p.sources.includes(s)) p.sources.push(s);
    return {
      role: "assistant",
      kind: "svar",
      html: a.sentences.map((s) => esc(s.text) + sup(s.n)).join(" "),
      sources: a.sources.map((page, i) => ({ page, n: i + 1, quote: (a.sentences.find((s) => s.n === i + 1) || {}).text })),
    };
  }

  function send(text) {
    const p = S.panel;
    text = text.trim();
    if (!text || p.busy) return;
    p.messages.push({ role: "user", html: esc(text) });
    p.busy = true;
    log("spurte i chat", text);
    render();
    later(
      () => {
        const m = reply(text);
        p.asked.push(text);
        p.messages.push(m);
        p.busy = false;
        log("chat: " + m.kind, m.sources ? m.sources.map((s) => s.page.t).join(" | ") : "");
        render();
        const input = document.getElementById("panel-input");
        if (input) input.focus();
      },
      Math.max(600, settings.delay * 0.7),
    );
  }

  function toast(text) {
    S.toast = text;
    render();
    later(() => {
      S.toast = null;
      render();
    }, 2600);
  }

  // ---------- visning: deler ----------
  function topbar() {
    const pt = portal();
    const nav = pt.nav.map((n) => `<a href="#" data-act="noop">${esc(n)}</a>`).join("");
    return `
      <header class="topbar">
        <a href="#" class="logo" data-act="noop" aria-label="${esc(pt.name)}"><img src="${pt.logo}" alt="${esc(pt.name)}" /></a>
        <nav aria-label="Hovedmeny">${nav}${pt.login ? `<a href="#" class="login" data-act="noop">Logg inn</a>` : `<a href="#" data-act="noop" aria-label="Søk">Søk</a>`}</nav>
      </header>`;
  }

  function searchForm(v) {
    const ai = !!v.answer;
    const label = ai ? "Søk eller still et spørsmål" : `Søk på ${portal().host}`;
    const hint = v.hint || (ai ? `Skriv med egne ord, for eksempel «${portal().example}»` : "");
    return `
      <form class="search" role="search" data-form="search">
        <label for="q" class="label">${label}</label>
        ${hint ? `<p class="hint" id="q-hint">${esc(hint)}</p>` : ""}
        <div class="search-row">
          <div class="input-wrap">
            <input id="q" name="q" type="search" autocomplete="off" value="${esc(S.query)}" ${hint ? 'aria-describedby="q-hint"' : ""} />
            ${S.query ? `<button type="button" class="clear" data-act="clear" aria-label="Tøm søkefeltet">×</button>` : ""}
          </div>
          <button class="btn primary" type="submit">Søk</button>
        </div>
      </form>`;
  }

  function sourceCard(page, n, quote) {
    return `
      <a href="#" class="source" data-act="open-page" data-title="${esc(page.t)}">
        <span class="source-n">${n}</span>
        <strong>${esc(page.t)}</strong>
        <span class="source-section">${esc(page.k)} · ${esc(portal().host)}</span>
        <span class="source-excerpt">${esc(quote || excerpt(page))}</span>
      </a>`;
  }

  function feedbackRow(askInAnswer) {
    const fb =
      S.feedback == null
        ? `<span>Var svaret nyttig?</span>
           <button class="link-btn" data-act="feedback" data-val="ja">Ja</button>
           <button class="link-btn" data-act="feedback" data-val="nei">Nei</button>`
        : `<span role="status">Takk for tilbakemeldingen.</span>`;
    return `
      <div class="feedback">
        <div class="feedback-q">${fb}</div>
        ${askInAnswer ? `<button class="btn secondary" data-act="ask-on">Spør videre</button>` : ""}
      </div>`;
  }

  const ctaLabel = (page) => (page.k === "Skjema" ? "Gå til skjemaet" : page.k === "Tilskudd" ? "Les om tilskuddet" : "Les hele siden");

  function answerBlock(v) {
    if (!v.answer || S.phase === "idle") return "";
    const head = `<div class="answer-head"><h2>Kort svar</h2><span class="tag">Laget av KI</span></div>`;
    if (S.phase === "loading") {
      return `
        <section class="answer" aria-busy="true" aria-live="polite">
          ${head}
          <div class="skeleton"></div><div class="skeleton w90"></div><div class="skeleton w60"></div>
          <p class="muted">Lager et kort svar fra sidene …</p>
        </section>`;
    }
    const r = S.result;
    if (!r.found) {
      return `
        <section class="answer" aria-live="polite">
          ${head}
          <p>Vi fant ikke et sikkert svar i sidene våre. Se treffene under, eller kontakt oss.</p>
          <div><a href="#" class="btn secondary" data-act="open-page" data-title="${esc(portal().contact)}">${esc(portal().contact)} →</a></div>
          ${feedbackRow(false)}
        </section>`;
    }
    const body =
      v.answer === "bullets"
        ? `<ul>${r.sentences.map((s) => `<li>${esc(s.text)}${sup(s.n)}</li>`).join("")}</ul>`
        : `<p>${r.sentences.map((s) => esc(s.text) + sup(s.n)).join(" ")}</p>`;
    const c = portal().caution;
    const warn =
      v.caution && c.match.test(S.submitted)
        ? `<div class="warning" role="note"><strong><span aria-hidden="true">⚠</span> ${esc(c.title)}</strong><p>${esc(c.text)}</p></div>`
        : "";
    const top = r.sources[0];
    return `
      <section class="answer" aria-live="polite">
        ${head}
        ${body}
        ${warn}
        <div><a href="#" class="btn primary" data-act="open-page" data-title="${esc(top.t)}">${ctaLabel(top)} →</a></div>
        <h3 class="small-h">Kilder</h3>
        <div class="sources ${r.sources.length === 1 ? "one" : ""}">${r.sources
          .map((p, i) => sourceCard(p, i + 1, (r.sentences.find((s) => s.n === i + 1) || {}).text))
          .join("")}</div>
        ${feedbackRow(v.askInAnswer)}
      </section>`;
  }

  const hitItem = (r) => {
    const p = r.doc.page;
    return `<li><span class="hit-kind">${esc(p.k)}</span><a href="#" data-act="open-page" data-title="${esc(p.t)}">${esc(p.t)}</a><p>${esc(cut(excerpt(p), 180))}</p></li>`;
  };

  function hitList(v) {
    if (S.phase === "idle") return "";
    const r = S.result;
    let kind = v.hits;
    if (!kind && !r.found) kind = "flat";
    if (!kind) return "";
    const res = r.results;
    if (!res.length) return `<section class="hits"><h2>0 treff</h2><p class="muted">Prøv andre ord.</p></section>`;
    if (kind === "grouped") {
      const top = res[0].score;
      const best = res.filter((x) => x.score >= top * 0.4).slice(0, 5);
      const rest = res.slice(best.length);
      return `
        <section class="hits">
          <h2>Mest relevante treff (${best.length})</h2>
          <ul>${best.map(hitItem).join("")}</ul>
          ${rest.length ? `<details data-log="andre treff"><summary>Andre treff (${rest.length})</summary><ul>${rest.slice(0, 20).map(hitItem).join("")}</ul></details>` : ""}
        </section>`;
    }
    return `
      <section class="hits">
        <h2>${res.length} treff</h2>
        <ul>${res.slice(0, 10).map(hitItem).join("")}</ul>
        ${res.length > 10 ? `<details data-log="flere treff"><summary>Vis flere treff</summary><ul>${res.slice(10, 30).map(hitItem).join("")}</ul></details>` : ""}
      </section>`;
  }

  function message(m) {
    let extra = "";
    if (m.chip) extra += `<span class="chip">${m.chip}</span>`;
    if (m.sources) extra += m.sources.map((s) => sourceCard(s.page, s.n, s.quote)).join("");
    if (m.action) extra += `<div><a href="#" class="btn secondary small" data-act="open-page" data-title="${esc(m.action)}">${esc(m.action)}</a></div>`;
    return `<div class="msg ${m.role}"><div>${m.html}</div>${extra}</div>`;
  }

  function panelView() {
    const p = S.panel;
    if (!p) return "";
    const title = p.mode === "carry" ? "Spør videre" : "Spør KI";
    let tail = "";
    let footer = "";
    if (p.consent === "pending") {
      tail = `
        <div class="consent">
          <h3>Vil du fortsette samtalen?</h3>
          <p>For å svare på oppfølgingsspørsmål behandler vi det du skriver. Ikke skriv navn eller fødselsnummer. <a href="#" data-act="open-page" data-title="Personvern">Les mer om hvordan vi behandler opplysningene.</a></p>
          <div class="row"><button class="btn primary" data-act="consent" data-val="ja">Jeg samtykker</button><button class="btn secondary" data-act="consent" data-val="nei">Nei takk</button></div>
        </div>
        <p class="muted small">Svaret fra søket blir stående, også om du sier nei.</p>`;
    } else if (p.consent === "nei") {
      tail = `<p class="muted small">Du har ikke startet en samtale. Svaret fra søket står over.</p>`;
    } else {
      const note =
        p.mode === "carry"
          ? "Ikke skriv fødselsnummer eller helseopplysninger."
          : "KI kan ta feil. Ikke skriv fødselsnummer eller helseopplysninger.";
      footer = `
        <footer class="panel-foot">
          <p class="muted small">${note}</p>
          <form data-form="chat" class="chat-form">
            <label for="panel-input" class="sr-only">Skriv et oppfølgingsspørsmål</label>
            <input id="panel-input" autocomplete="off" placeholder="Skriv et oppfølgingsspørsmål" ${p.busy ? "disabled" : ""} />
            <button class="btn primary small" type="submit" ${p.busy ? "disabled" : ""}>Send</button>
          </form>
          ${p.mode === "carry" ? `<a href="#/full" class="full-link" data-act="to-full">Åpne i full visning ↗</a>` : ""}
        </footer>`;
    }
    return `
      <aside class="panel" aria-labelledby="panel-title">
        <header class="panel-head"><h2 id="panel-title">${title}</h2><button class="icon-btn" data-act="close-panel" aria-label="Lukk ${title}">×</button></header>
        <div class="messages" aria-live="polite">
          ${p.messages.map(message).join("")}
          ${p.busy ? `<div class="msg assistant typing" aria-label="Skriver">Skriver …</div>` : ""}
          ${tail}
        </div>
        ${footer}
      </aside>`;
  }

  function testBar() {
    if (settings.testing) {
      const n = settings.order.length;
      const i = settings.index;
      const last = i >= n - 1;
      return `
        <div class="testbar" aria-label="Testlinje">
          <span>${esc(settings.participant || "Deltaker")} · Løsning ${i + 1} av ${n}</span>
          <button class="link-btn" data-act="next">${last ? "Avslutt testen" : "Neste løsning ›"}</button>
        </div>`;
    }
    const keys = Object.keys(V).filter((k) => !V[k].full);
    const i = keys.indexOf(S.variant);
    const prev = keys[(i - 1 + keys.length) % keys.length];
    const next = keys[(i + 1) % keys.length];
    const other = settings.portal === "ki" ? "altinn" : "ki";
    return `
      <div class="testbar" aria-label="Prototypelinje">
        <a href="#/v/${prev}" aria-label="Forrige variant">‹</a>
        <span>${esc(portal().name)} · Variant ${S.variant}: ${esc(V[S.variant].name)}</span>
        <a href="#/v/${next}" aria-label="Neste variant">›</a>
        <a href="#/v/${S.variant}?portal=${other}">Bytt til ${esc(PORTALS[other].name)}</a>
        <a href="#/">Oversikt</a>
      </div>`;
  }

  // ---------- sider ----------
  function variantPage() {
    const v = V[S.variant];
    const showAiBtn = v.aiButton && !S.panel && (S.variant === "E" || S.phase !== "idle");
    return `
      <div class="screen ${S.panel ? "has-panel" : ""}">
        ${topbar()}
        <div class="body">
          <main class="content">
            ${searchForm(v)}
            ${answerBlock(v)}
            ${hitList(v)}
          </main>
          ${panelView()}
        </div>
        ${showAiBtn ? `<button class="ai-btn" data-act="ask-empty"><span aria-hidden="true">✦</span> Spør KI</button>` : ""}
      </div>
      ${testBar()}`;
  }

  function fullPage() {
    const p = S.panel;
    const firstUser = p.messages.find((m) => m.role === "user");
    const thread = firstUser ? firstUser.html : "Ny samtale";
    const back = S.variant ? `#/v/${S.variant}` : "#/";
    const blocked = p.consent === "nei" || p.consent === "pending";
    return `
      <div class="full">
        <aside class="threads">
          <div class="col-head"><img class="full-logo" src="${portal().logo}" alt="${esc(portal().name)}" /></div>
          <button class="btn secondary wide" data-act="noop">Filtrer sider</button>
          <button class="link-btn wide" data-act="noop">+ Ny tråd</button>
          <p class="muted small">I dag</p>
          <a href="#" class="thread active" data-act="noop">${thread}</a>
          <p class="muted small">Siste 7 dager</p>
          ${portal()
            .threads.map((t) => `<a href="#" class="thread" data-act="noop">${esc(t)}</a>`)
            .join("")}
          <a class="back" href="${back}">← Tilbake til søket</a>
        </aside>
        <main class="conversation">
          <div class="col-head"><h1>Assistent</h1><span class="muted small">Svarer fra ${esc(portal().host)}</span></div>
          <div class="messages wide-msgs" aria-live="polite">
            ${p.messages.map(message).join("")}
            ${p.busy ? `<div class="msg assistant typing">Skriver …</div>` : ""}
          </div>
          ${
            blocked
              ? `<p class="muted">Du må samtykke for å fortsette samtalen.</p>`
              : `<form data-form="chat" class="chat-form big">
                  <label for="panel-input" class="sr-only">Still et oppfølgingsspørsmål</label>
                  <input id="panel-input" autocomplete="off" placeholder="Still et oppfølgingsspørsmål …" ${p.busy ? "disabled" : ""} />
                  <button class="btn primary" type="submit">Send</button>
                </form>
                <p class="muted small center">KI kan ta feil. Sjekk svaret mot kildene.</p>`
          }
        </main>
        <aside class="source-col">
          <div class="col-head"><h2>Kilder</h2></div>
          ${
            p.sources.length
              ? `<p class="muted">Brukt i samtalen: ${p.sources.length} ${p.sources.length === 1 ? "side" : "sider"}</p>${p.sources.map((s, i) => sourceCard(s, i + 1)).join("")}`
              : `<p class="muted">Ingen kilder ennå.</p>`
          }
        </aside>
      </div>
      ${settings.testing ? testBar() : ""}`;
  }

  function homePage() {
    const entries = store.get("ki-sok-logg", []);
    const keys = Object.keys(V);
    const pt = portal();
    const variantCards = keys
      .map((k) => {
        const v = V[k];
        const href = v.full ? "#/v/C?q=" + encodeURIComponent(pt.example) : "#/v/" + k;
        return `
        <article class="card">
          <p class="eyebrow">Variant ${k} <span class="tag">${v.tag}</span></p>
          <h3>${v.name}</h3>
          <dl>
            <dt>Brukes når</dt><dd>${v.when}</dd>
            <dt>Eksempler i dag</dt><dd>${v.examples}</dd>
            <dt>Byggeklosser</dt><dd>${v.blocks}</dd>
          </dl>
          <a class="btn secondary small" href="${href}">${v.full ? "Prøv via C → Spør videre → Åpne i full visning" : "Åpne"}</a>
        </article>`;
      })
      .join("");
    const pick = keys
      .map(
        (k) =>
          `<label class="check"><input type="checkbox" name="pick" value="${k}" ${settings.picked.includes(k) ? "checked" : ""} ${V[k].full ? "disabled" : ""}/> ${k}: ${V[k].name}${V[k].full ? " (nås fra C og D)" : ""}</label>`,
      )
      .join("");
    const portalPick = Object.entries(PORTALS)
      .map(
        ([key, p]) =>
          `<label class="check"><input type="radio" name="portal" value="${key}" ${settings.portal === key ? "checked" : ""} data-act="portal"/> ${esc(p.name)} <span class="muted small">(${esc(p.host)})</span></label>`,
      )
      .join("");
    const tasks = pt.tasks
      .map(
        (t) => `
        <li><strong>${esc(t.title)}</strong><p>${esc(t.text)}</p>${
          t.preset
            ? `<p class="small">«${esc(t.preset)}» ferdig søkt i: ${["A", "B", "C", "D", "E"]
                .map((k) =>
                  REAL && settings.portal === "ki"
                    ? `<a href="#" data-act="embed" data-v="${k}" data-q="${esc(t.preset)}">${k}</a>`
                    : `<a href="#/v/${k}?q=${encodeURIComponent(t.preset)}">${k}</a>`,
                )
                .join(" · ")}</p>`
            : `<p class="small muted">Gjøres i chatten (B, C, D, E).</p>`
        }</li>`,
      )
      .join("");
    const rows = entries
      .slice(-15)
      .reverse()
      .map(
        (e) =>
          `<tr><td>${esc(e.tid.slice(11, 19))}</td><td>${esc(e.deltaker)}</td><td>${esc(e.portal || "")}</td><td>${esc(e.variant)}</td><td>${esc(e.hendelse)}</td><td>${esc(cut(String(e.detalj), 80))}</td></tr>`,
      )
      .join("");
    return `
      <div class="home">
        <h1>Brukertest: KI-søk</h1>
        <p class="lead">Klikkbar prototype av variantene i «2. Variantene» (#1054), med det ekte innholdet fra ki.norge.no og info.altinn.no. Ingen KI kalles: søket kjører i nettleseren, og det korte svaret er setninger hentet ordrett fra de beste treffene.</p>

        <section class="box">
          <h2>Portal</h2>
          <fieldset><legend class="sr-only">Velg portal</legend>${portalPick}</fieldset>
          <p class="muted small">${esc(pt.audience)} Valget styrer innhold, logo, farger, skrift og oppgaver.</p>
        </section>

        ${
          REAL && settings.portal === "ki"
            ? `<section class="box real">
          <h2>Den ekte ki.norge.no</h2>
          <p>Søket på <a href="/">ki.norge.no</a> (forstørrelsesglasset og Ctrl+K) viser varianten du velger. «Start testen» under åpner også den ekte siden.</p>
          <div class="row">${Object.keys(V)
            .filter((k) => !V[k].full)
            .map((k) => `<button class="btn ${settings.embedVariant === k ? "primary" : "secondary"} small" data-act="embed" data-v="${k}">${k}: ${esc(V[k].name)}</button>`)
            .join("")}</div>
          <p class="muted small">Valgt nå: ${esc(settings.embedVariant || "C")}. Knappene åpner forsiden på ki.norge.no.</p>
        </section>`
            : ""
        }

        <section class="box">
          <h2>Start en test</h2>
          <form data-form="start" class="stack">
            <label class="label" for="participant">Deltaker</label>
            <input id="participant" name="participant" value="${esc(settings.participant)}" placeholder="For eksempel D3 (ikke navn)" />
            <fieldset><legend class="label">Løsninger deltakeren skal prøve</legend>${pick}</fieldset>
            <label class="check"><input type="checkbox" name="shuffle" ${settings.shuffle ? "checked" : ""}/> Tilfeldig rekkefølge (motvirker rekkefølgeeffekt)</label>
            <label class="label" for="delay">Svartid for kort svar</label>
            <select id="delay" name="delay">
              ${[
                [800, "Rask (0,8 s)"],
                [1800, "Normal (1,8 s)"],
                [4000, "Treg (4 s)"],
              ]
                .map(([ms, l]) => `<option value="${ms}" ${settings.delay === ms ? "selected" : ""}>${l}</option>`)
                .join("")}
            </select>
            <div><button class="btn primary" type="submit">Start testen med ${esc(pt.name)}</button></div>
          </form>
          <p class="muted small">I testmodus ser deltakeren bare «Løsning 1 av 5», ikke navnet på varianten. Ved hver løsning: gi oppgavene under, og trykk «Neste løsning» nede til venstre.</p>
        </section>

        <section>
          <h2>Oppgaver til deltakeren (${esc(pt.name)})</h2>
          <ol class="tasks">${tasks}</ol>
          <h3>Spørsmål underveis og etterpå</h3>
          <ul>${window.QUESTIONS.map((q) => `<li>${q}</li>`).join("")}</ul>
        </section>

        <section>
          <h2>Variantene</h2>
          <p class="muted">Variant F (laster og fant ikke svar) er tilstander i B, C og D: svaret laster alltid litt, og oppgave 5 gir «fant ikke svar».</p>
          <div class="cards">${variantCards}</div>
        </section>

        <section class="box">
          <h2>Logg (${entries.length} hendelser)</h2>
          <p class="muted small">Lagres bare i denne nettleseren. Ingen tekst sendes noe sted.</p>
          <div class="row">
            <button class="btn secondary small" data-act="export" data-val="csv">Last ned CSV</button>
            <button class="btn secondary small" data-act="export" data-val="json">Last ned JSON</button>
            <button class="btn secondary small danger" data-act="clear-log">${S.clearArmed ? "Klikk igjen for å tømme" : "Tøm loggen"}</button>
          </div>
          ${rows ? `<table><thead><tr><th>Tid</th><th>Deltaker</th><th>Portal</th><th>Variant</th><th>Hendelse</th><th>Detalj</th></tr></thead><tbody>${rows}</tbody></table>` : ""}
        </section>
      </div>`;
  }

  function render() {
    const active = document.activeElement && document.activeElement.id;
    if (route.page === "variant") app.innerHTML = variantPage();
    else if (route.page === "full") app.innerHTML = fullPage();
    else app.innerHTML = homePage();
    if (S.toast) app.insertAdjacentHTML("beforeend", `<div class="toast" role="status">${esc(S.toast)}</div>`);
    if (active === "q" && document.getElementById("q")) {
      const q = document.getElementById("q");
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
    }
  }

  // ---------- hendelser ----------
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function startTest(form) {
    const data = new FormData(form);
    const picked = data.getAll("pick");
    if (!picked.length) return;
    settings.participant = String(data.get("participant") || "").trim();
    settings.picked = picked;
    settings.shuffle = data.get("shuffle") === "on";
    settings.delay = Number(data.get("delay")) || 1800;
    settings.order = settings.shuffle ? [...picked].sort(() => Math.random() - 0.5) : picked;
    settings.index = 0;
    settings.testing = true;
    saveSettings();
    S.variant = null;
    log("startet test", settings.order.join(""));
    if (REAL && settings.portal === "ki") {
      sessionStorage.removeItem("ki-sok-okt");
      location.href = "/";
      return;
    }
    location.hash = `#/v/${settings.order[0]}`;
  }

  app.addEventListener("submit", (e) => {
    const form = e.target.closest("form");
    if (!form) return;
    e.preventDefault();
    const kind = form.dataset.form;
    if (kind === "search") {
      S.query = form.querySelector("#q").value;
      submit();
    } else if (kind === "chat") {
      send(form.querySelector("#panel-input").value);
    } else if (kind === "start") {
      startTest(form);
    }
  });

  app.addEventListener("input", (e) => {
    if (e.target.id === "q") {
      const had = !!S.query;
      S.query = e.target.value;
      if (had !== !!S.query) render();
    }
  });

  app.addEventListener("change", (e) => {
    if (e.target.name === "portal") {
      settings.portal = e.target.value;
      saveSettings();
      S = fresh();
      applyTheme();
      render();
      ensureContent(settings.portal, () => {});
    }
  });

  app.addEventListener(
    "toggle",
    (e) => {
      if (e.target.matches("details[data-log]") && e.target.open) log("åpnet " + e.target.dataset.log);
    },
    true,
  );

  app.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    if (act === "portal") return;
    if (act !== "to-full") e.preventDefault();
    switch (act) {
      case "noop":
        break;
      case "embed":
        settings.embedVariant = el.dataset.v;
        settings.testing = false;
        settings.portal = "ki";
        saveSettings();
        sessionStorage.removeItem("ki-sok-okt");
        location.href = el.dataset.q ? "/sok?q=" + encodeURIComponent(el.dataset.q) : "/";
        break;
      case "clear":
        S.query = "";
        render();
        document.getElementById("q").focus();
        break;
      case "feedback":
        S.feedback = el.dataset.val;
        log("nyttig?", el.dataset.val);
        render();
        break;
      case "ask-on":
        openPanel("carry");
        break;
      case "ask-empty":
        openPanel("empty");
        break;
      case "close-panel":
        log("lukket panel");
        S.panel = null;
        render();
        break;
      case "consent":
        S.panel.consent = el.dataset.val;
        log("samtykke", el.dataset.val);
        render();
        focusPanel();
        break;
      case "to-full":
        log("trykket Åpne i full visning");
        break;
      case "open-page":
        log("klikket", el.dataset.title);
        toast(`Her ville «${el.dataset.title}» åpnet seg.`);
        break;
      case "next":
        log("ferdig med løsning", S.variant);
        settings.index += 1;
        if (settings.index >= settings.order.length) {
          settings.testing = false;
          saveSettings();
          log("avsluttet test");
          location.hash = "#/";
        } else {
          saveSettings();
          location.hash = `#/v/${settings.order[settings.index]}`;
        }
        break;
      case "export": {
        const entries = store.get("ki-sok-logg", []);
        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
        if (el.dataset.val === "json") {
          download(`ki-sok-logg-${stamp}.json`, JSON.stringify(entries, null, 2), "application/json");
        } else {
          const cols = ["tid", "deltaker", "portal", "variant", "hendelse", "detalj"];
          const cell = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
          const csv = [cols.join(";"), ...entries.map((r) => cols.map((c) => cell(r[c])).join(";"))].join("\n");
          download(`ki-sok-logg-${stamp}.csv`, "\uFEFF" + csv, "text/csv");
        }
        break;
      }
      case "clear-log":
        if (S.clearArmed) {
          store.set("ki-sok-logg", []);
          S.clearArmed = false;
        } else {
          S.clearArmed = true;
        }
        render();
        break;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.panel && route.page === "variant") {
      S.panel = null;
      log("lukket panel", "Esc");
      render();
    }
  });

  applyTheme();
  onRoute();
})();
