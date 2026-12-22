// Enkel søkemotor over portalens sider, og et «kort svar» satt sammen av de
// mest relevante setningene i de beste treffene (uttrekk, ingen KI).
// Virker både i nettleseren (window.Search) og i Node (module.exports), for testing.

(function (root) {
  const STOP = new Set(
    (
      "og i jeg det at en et den til er som på de med han av ikke der så var meg seg men ett har om vi min mitt ha hadde hun nå over da ved fra du ut sin dem oss opp man kan hans hvor eller hva skal selv sjøl her alle vil bli ble blitt kunne inn når være kom noen noe ville dere deres kun ja etter ned skulle denne for deg si sine sitt mot å meget hvorfor dette disse uten hvordan ingen din ditt blir samme hvilken hvilke sånn inni mellom vår hver hvem vors hvis både bare enn fordi før mange også slik vært begge siden dykk dykkar dei deira deim di eg ein eit eitt elles honom hjå ho hoe henne hennar hennes hoss hossen ikkje ingi inkje korleis korso kva kvar kvarhelst kven kvi kvifor me medan mi mine mykje no nokon noka nokor noko nokre si sia sidan so somt somme um upp vere vore verte vort varte vart må får få gjør gjøre skjer trenger finne finner jo litt mer mest gjelder hos vårt våre"
    ).split(" "),
  );

  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFC")
      .replace(/[^a-z0-9æøåéü-]+/g, " ")
      .replace(/(^|\s)-+|-+(?=\s|$)/g, " ")
      .trim();
  const stem = (w) => {
    const s = w.length <= 4 ? w : w.replace(/(ene|ane|ens|ets|en|er|et|ar|a|e|s)$/, "");
    return s.length >= 4 && /([bdfgklmnprst])\1$/.test(s) ? s.slice(0, -1) : s;
  };
  // «mva-melding» gir både «mva-melding», «mva» og «melding».
  const tokens = (s) => {
    const out = [];
    for (const w of norm(s).split(" ")) {
      if (!w) continue;
      if (w.includes("-")) {
        out.push(stem(w));
        for (const part of w.split("-")) if (part.length > 1 && !STOP.has(part)) out.push(stem(part));
      } else if (w.length > 1 && !STOP.has(w)) out.push(stem(w));
    }
    return out;
  };

  function splitSentences(text) {
    return text
      .split(/(?<=[.!?])\s+(?=[A-ZÆØÅ0-9«])/)
      .map((s) => s.trim())
      .filter((s) => s.length > 25 && s.length < 400)
      // Ikke nøkkelordlister («enk, enkeltmannsforetak, enmannsbedrift, …»).
      .filter((s) => (s.match(/,/g) || []).length / s.split(" ").length < 0.25);
  }

  function build(pages) {
    const docs = pages.map((p, id) => {
      const tf = new Map();
      const add = (text, w) => {
        for (const t of tokens(text)) tf.set(t, (tf.get(t) || 0) + w);
      };
      add(p.t, 6);
      add(p.i || "", 2);
      add(p.u.replace(/[/-]/g, " "), 1);
      for (const [h, txt] of p.s) {
        add(h, 1);
        add(txt, 1);
      }
      let len = 0;
      for (const v of tf.values()) len += v;
      return { id, page: p, tf, len, title: new Set(tokens(p.t)) };
    });
    const df = new Map();
    for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    const avg = docs.reduce((a, d) => a + d.len, 0) / docs.length;
    const vocab = [...df.keys()];
    return { docs, df, avg, vocab, N: docs.length };
  }

  // Et søkeord treffer seg selv og sammensatte ord der det inngår («plass» → «barnehageplass»).
  function expand(index, term) {
    const out = new Map([[term, 1]]);
    if (term.length >= 3 && !term.includes("-")) {
      // Sammensatte ord: som første ledd for lange ord («barnehage» → «barnehageplass»),
      // som siste ledd for alle («lån» → «lavrisikolån»).
      for (const v of index.vocab) {
        if (v === term || v.length < term.length + 3) continue;
        if (v.endsWith(term)) out.set(v, term.length >= 5 ? 0.6 : 0.5);
        else if (term.length >= 6 && v.startsWith(term)) out.set(v, 0.6);
      }
    }
    // Og deler av et sammensatt søkeord («barnehageplass» → «barnehage»).
    if (!index.df.has(term) && term.length >= 9) {
      for (let i = 4; i <= term.length - 4; i++) {
        const a = term.slice(0, i);
        const b = term.slice(i);
        if (index.df.has(a) && index.df.has(b)) {
          out.set(a, 0.7);
          out.set(b, 0.7);
          break;
        }
      }
    }
    return out;
  }

  const idf = (index, t) => {
    const n = index.df.get(t) || 0;
    return Math.log(1 + (index.N - n + 0.5) / (n + 0.5));
  };

  function search(index, query, context = "", opts = {}) {
    const q = [...new Set(tokens(query))];
    const ctxW = opts.ctxWeight || 0.35;
    const prefer = opts.prefer || [];
    const ctx = [...new Set(tokens(context))].filter((t) => !q.includes(t));
    const terms = [];
    for (const t of q) for (const [v, w] of expand(index, t)) terms.push([v, w, t]);
    for (const t of ctx) for (const [v, w] of expand(index, t)) terms.push([v, w * ctxW, t]);
    const k1 = 1.2;
    const b = 0.75;
    const scored = [];
    for (const d of index.docs) {
      let s = 0;
      const hit = new Set();
      for (const [t, w, origin] of terms) {
        const f = d.tf.get(t);
        if (!f) continue;
        hit.add(origin);
        s += w * idf(index, t) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / index.avg)));
      }
      if (s > 0) {
        const cover = q.length ? [...hit].filter((h) => q.includes(h)).length / q.length : 0;
        const inTitle = q.length ? q.filter((t) => d.title.has(t)).length / q.length : 0;
        const boost = (prefer.includes(d.page) ? 1.4 : 1) * (1 + 0.8 * inTitle);
        scored.push({ doc: d, score: s * (0.5 + cover) * boost, cover });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return { terms: q, results: scored };
  }

  // Kort svar: de beste setningene fra opptil to sider, med kildenummer.
  const DATE = /\b(19|20)\d\d\b|\b\d{1,2}\.\s?(januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)|\bfrist/i;

  function answer(index, query, context = "", opts = {}) {
    const max = opts.max || 3;
    const wantDate = /\bnår\b|frist|dato|tidspunkt|hvor lenge|innen/i.test(query);
    // Et oppfølgingsspørsmål uten egne søkeord («Når gjelder den?») bruker forrige spørsmål.
    if (!tokens(query).length && context) {
      query = context;
      context = "";
    }
    const { terms, results } = search(index, query, context, opts);
    if (!results.length || !terms.length) return null;
    const top = results[0].score;
    const pool = results.filter((r) => r.score >= top * 0.45).slice(0, 4);
    const weights = new Map();
    for (const t of terms) {
      let w = 0;
      for (const [v, f] of expand(index, t)) w = Math.max(w, f * idf(index, v));
      weights.set(t, w || 1);
    }
    const totalW = [...weights.values()].reduce((a, b) => a + b, 0);
    // Ord fra forrige spørsmål teller litt når setningene velges.
    const ctxTerms = [...new Set(tokens(context))].filter((t) => !terms.includes(t));
    const cands = [];
    pool.forEach((r, rank) => {
      const p = r.doc.page;
      const texts = [p.i || "", ...p.s.map((s) => s[1])];
      const seen = new Set();
      for (const text of texts) {
        for (const sent of splitSentences(text)) {
          if (seen.has(sent)) continue;
          seen.add(sent);
          const st = new Set(tokens(sent));
          let w = 0;
          for (const t of terms) {
            const ex = expand(index, t);
            if ([...ex.keys()].some((v) => st.has(v))) w += weights.get(t);
          }
          if (!w) continue;
          let cw = 0;
          for (const t of ctxTerms) if ([...expand(index, t).keys()].some((v) => st.has(v))) cw += 0.25;
          const titleBoost = tokens(p.t).some((t) => terms.includes(t)) ? 0.15 : 0;
          const dateBoost = wantDate && DATE.test(sent) ? 0.35 : 0;
          cands.push({ sent, page: r.doc.page, rank, cover: w / totalW, score: w / totalW + Math.min(cw, 0.5) + titleBoost + dateBoost - rank * 0.12 + (text === p.i ? 0.1 : 0) });
        }
      }
    });
    cands.sort((a, b) => b.score - a.score);
    if (!cands.length || cands[0].cover < (opts.minCover || 0.5)) return { found: false, results };
    const chosen = [];
    const pages = [];
    for (const c of cands) {
      if (chosen.length >= max) break;
      if (c.score < cands[0].score * 0.55) break;
      if (chosen.some((x) => x.text === c.sent)) continue;
      if (!pages.includes(c.page)) {
        if (pages.length >= 2) continue;
        pages.push(c.page);
      }
      chosen.push({ text: c.sent, n: pages.indexOf(c.page) + 1 });
    }
    return { found: true, sentences: chosen, sources: pages, results };
  }

  const api = { build, search, answer, tokens, splitSentences };
  if (typeof module !== "undefined") module.exports = api;
  else root.Search = api;
})(typeof window !== "undefined" ? window : globalThis);
