/* Reiterhof – Malrechnen mit Pferden.
   Jede Malreihe hat ein eigenes Pferd: 1 Stern = Fohlen, 2 = Jungpferd, 3 = Pferd.
   Bibi & Tina verraten Rechentricks statt der Lösung; beim 2. Fehler zeigt ein Hufeisen-Raster, was Malnehmen ist.
   Wird von app.js über Reiterhof.mount(ctx) angebunden. */
(function () {
  "use strict";
  const H = window.Horses;
  const { ROW_ORDER, BREEDS, SPECIAL, HORSE_ITEMS, horseSVG, helperSVG, shoeSVG } = H;
  const STAR_NEED = 8;        // von 10 gleich richtig für einen Stern
  const STAR_CARROTS = 5;
  const RECORD_CARROTS = 5;
  const LEVELS = {
    1: { name: "Schritt", icon: "🐾", desc: "die Reihe der Reihe nach" },
    2: { name: "Trab", icon: "🐎", desc: "durcheinander + Tauschaufgaben" },
    3: { name: "Galopp", icon: "⚡", desc: "mit Lücken und Geteilt" },
  };
  let C = null;               // Kontext aus app.js
  let G = null;               // laufendes Spiel
  let R = null;               // Ergebnis
  let tab = "reihen";
  let timer = null;

  const esc = (s) => C.esc(s);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  // ------------------------------------------------------------------ Zustand
  function hs() {
    const s = C.st();
    const h = s.hof = s.hof || {};
    h.stars = h.stars || {}; h.carrots = h.carrots || 0; h.horses = h.horses || {}; h.items = h.items || []; h.treats = h.treats || {};
    h.facts = h.facts || {}; h.blitz = h.blitz || { best: null, wins: 0 }; if (h.tts === undefined) h.tts = true;
    h.rounds = h.rounds || 0;
    return h;
  }
  const starsOf = (r) => hs().stars[r] || 0;
  const totalStars = () => ROW_ORDER.reduce((a, r) => a + starsOf(r), 0);
  const rowOpen = (r) => { const i = ROW_ORDER.indexOf(r); return i < 3 || starsOf(ROW_ORDER[i - 1]) >= 1; };
  const breedStage = (b) => (b.special ? (hs().horses[b.id] ? 3 : 0) : starsOf(b.row));
  const ownedHorses = () => H.ALL.filter((b) => breedStage(b) > 0);
  const sicher = () => Object.values(hs().facts).filter((f) => (f.d || []).length >= 3).length;
  const nextRow = () => ROW_ORDER.find((r) => rowOpen(r) && starsOf(r) < 3) || null;
  function horseState(id) {
    const h = hs();
    const o = h.horses[id] = h.horses[id] || { hearts: 3, acc: {}, fed: "", brushed: "", hoof: "", since: C.today() };
    o.acc = o.acc || {};
    return o;
  }
  function decayHearts() {
    const h = hs(), t = new Date(C.today() + "T12:00:00");
    Object.values(h.horses).forEach((o) => {
      const last = [o.fed, o.brushed, o.hoof, o.since].filter(Boolean).sort().pop();
      if (!last) return;
      const days = Math.floor((t - new Date(last + "T12:00:00")) / 864e5);
      const lose = Math.floor(days / 2) - (o.decayed || 0);
      if (lose > 0) { o.hearts = Math.max(1, (o.hearts || 3) - lose); o.decayed = (o.decayed || 0) + lose; }
    });
  }
  const favHorse = () => { const own = ownedHorses(); return own.find((b) => b.id === hs().fav) || own[own.length - 1] || null; };

  // ------------------------------------------------------------------ Aufgaben
  function makeTasks(kind, r, level) {
    const h = hs();
    if (kind === "row") {
      const ns = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      if (level === 1) return ns.map((n) => fact(n, r, "mul"));
      if (level === 2) return shuffle(ns).map((n, i) => fact(n, r, i % 2 ? "swap" : "mul"));
      return shuffle(ns).map((n, i) => fact(n, r, ["mul", "gap", "div", "swap", "div", "gap", "mul", "div", "swap", "gap"][i]));
    }
    const rows = ROW_ORDER.filter((x) => starsOf(x) >= (kind === "blitz" ? 2 : 1));
    const pool = [];
    rows.forEach((x) => { for (let n = 1; n <= 10; n++) pool.push([n, x]); });
    if (kind === "train") {
      const score = ([n, x]) => { const f = h.facts[`${n}x${x}`] || {}; return (f.d || []).length * 2 - (f.w || 0) * 1.5 + Math.random() * 1.2; };
      return pool.sort((a, b) => score(a) - score(b)).slice(0, 10).map(([n, x]) => fact(n, x, Math.random() < 0.5 ? "mul" : "swap"));
    }
    return shuffle(pool).slice(0, 10).map(([n, x]) => fact(n, x, Math.random() < 0.5 ? "mul" : "swap"));
  }
  function fact(n, r, form) {
    const p = n * r;
    const t = { n, r, p, form, key: `${n}x${r}` };
    if (form === "mul") Object.assign(t, { parts: [n, "·", r, "=", "?"], a: n, b: r });
    if (form === "swap") Object.assign(t, { parts: [r, "·", n, "=", "?"], a: r, b: n });
    if (form === "gap") Object.assign(t, { parts: ["?", "·", r, "=", p], answer: n });
    if (form === "div") Object.assign(t, { parts: [p, ":", r, "=", "?"], answer: n });
    if (form === "mul" || form === "swap") t.answer = p;
    if (!t.a) { t.a = n; t.b = r; }
    return t;
  }
  const exprText = (t) => t.parts.join(" ");
  function sayTask(t) {
    if (t.form === "gap") return `Wie viel mal ${t.r} ist ${t.p}?`;
    if (t.form === "div") return `${t.p} geteilt durch ${t.r}`;
    return `${t.parts[0]} mal ${t.parts[2]}`;
  }
  function say(text) { if (hs().tts) C.speak(text); }

  // ------------------------------------------------------------------ Tricks von Bibi & Tina (Tricks statt Lösung)
  function hintFor(t) {
    const { n, r, p } = t;
    if (t.form === "div" || t.form === "gap") {
      return pick([
        { who: "bibi", text: `Hex-hex! Geteilt ist Malrechnen rückwärts: Wie oft passt die ${r} in die ${p}? Denk an ? · ${r} = ${p}.` },
        { who: "tina", text: `Zähl in ${r}er-Schritten wie Hufschläge: ${r}, ${2 * r}, ${3 * r} … bis du bei ${p} ankommst. Wie viele Schritte waren es?` },
      ]);
    }
    const list = [];
    const x = r, m = n; // Reihe x, Malzahl m
    if (x === 1 || m === 1) list.push({ who: "bibi", text: "Hex-hex! Mal 1 ist ganz leicht: Die andere Zahl bleibt einfach, wie sie ist." });
    if (x === 10 || m === 10) list.push({ who: "bibi", text: `Hex-hex! Bei mal 10 hängst du an die ${x === 10 ? m : x} einfach eine Null an.` });
    if (x === 2 || m === 2) list.push({ who: "bibi", text: `Hex-hex! Mal 2 heißt verdoppeln: ${x === 2 ? m : x} + ${x === 2 ? m : x}.` });
    if (x === 5 || m === 5) { const o = x === 5 ? m : x; list.push({ who: "bibi", text: `Hex-hex! Rechne erst ${o} · 10 und nimm dann die Hälfte davon.` }); }
    if (x === 4 || m === 4) { const o = x === 4 ? m : x; list.push({ who: "bibi", text: `Hex-hex! Mal 4 ist zweimal verdoppeln: Verdopple die ${o} – und das Ergebnis gleich nochmal.` }); }
    if (x === 3 || m === 3) { const o = x === 3 ? m : x; list.push({ who: "tina", text: `Rechne ${o} · 2 und dann noch einmal ${o} dazu – wie ein dritter Sprung über das Hindernis.` }); }
    if (x === 6 || m === 6) { const o = x === 6 ? m : x; list.push({ who: "tina", text: `Mal 6 ist 5 · ${o} und noch einmal ${o} dazu.` }); }
    if (x === 9 || m === 9) { const o = x === 9 ? m : x; list.push({ who: "bibi", text: `Hex-hex! Rechne ${o} · 10 und nimm dann einmal ${o} weg.` }); }
    if (x === 8 || m === 8) { const o = x === 8 ? m : x; list.push({ who: "bibi", text: `Hex-hex! Mal 8 ist dreimal verdoppeln: ${o} → verdoppeln → verdoppeln → verdoppeln.` }); }
    if (x === 7 || m === 7) { const o = x === 7 ? m : x; list.push({ who: "tina", text: `Teil die 7 auf: 5 · ${o} und 2 · ${o} – dann zusammenzählen.` }); }
    // Nachbaraufgaben & Tauschen
    if (m > 5 && m < 10) list.push({ who: "tina", text: `Du kennst 5 · ${x}. Von dort reitest du noch ${m - 5} ${m - 5 === 1 ? "Schritt" : "Schritte"} zu je ${x} weiter.` });
    if (m === 9 || m === 4) list.push({ who: "tina", text: `Nachbaraufgabe: Fang bei ${m + 1} · ${x} an und geh einen ${x}er-Schritt zurück.` });
    if (t.a > t.b && t.b <= 5) list.push({ who: "tina", text: `Tausch die Zahlen! ${t.b} · ${t.a} ist genauso viel – und oft leichter.` });
    if (!list.length) list.push({ who: "tina", text: `Zähl in ${x}er-Schritten: ${x}, ${2 * x}, ${3 * x} … genau ${m}-mal.` });
    return pick(list);
  }

  // ------------------------------------------------------------------ Start einer Runde
  function start(kind, r, level) {
    const tasks = makeTasks(kind, r, level);
    if (!tasks.length) { C.toast("Erst brauchst du Sterne in einer Reihe!"); return; }
    const b = kind === "row" ? H.byRow(r) : favHorse() || H.byRow(2);
    G = { kind, r, level, tasks, idx: 0, input: "", tries: 0, help: false, results: [], carrots: 0, fish: 0, feedback: null,
      helper: null, bubble: null, horse: b.id, stage: kind === "row" ? Math.max(1, starsOf(r)) : Math.max(1, breedStage(b)), t0: Date.now(), penalty: 0 };
    if (kind === "row") G.bubble = { who: level === 3 ? "bibi" : "tina", text: level === 1 ? `Wir reiten Schritt für Schritt durch die ${r}er-Reihe!` : level === 2 ? `Trab! Jetzt kommt die ${r}er-Reihe durcheinander.` : `Galopp! Jetzt auch mit Lücken und Geteilt. Hex-hex!` };
    else if (kind === "train") G.bubble = { who: "tina", text: "Reitstunde! Wir üben die Aufgaben, die noch ein bisschen wackeln." };
    else G.bubble = { who: "bibi", text: hs().blitz.best ? `Blitz-Ritt! Ich fliege mit meinem Besen so schnell wie deine Bestzeit. Schaffst du es vor mir ins Ziel?` : "Blitz-Ritt! Rechne so schnell du kannst – ich fliege mit meinem Besen mit!" };
    C.setView("hofgame");
    say(G.bubble.text + " " + sayTask(tasks[0]));
    if (kind === "blitz") startTimer();
  }
  function startTimer() {
    stopTimer();
    timer = setInterval(() => {
      if (!G || G.kind !== "blitz" || C.view() !== "hofgame") return stopTimer();
      const el = document.getElementById("hof-clock"), gh = document.getElementById("hof-ghost");
      const sec = (Date.now() - G.t0) / 1000 + G.penalty;
      if (el) el.textContent = sec.toFixed(1) + " s";
      const best = hs().blitz.best || 90;
      if (gh) gh.style.left = Math.min(88, (sec / best) * 88) + "%";
    }, 200);
  }
  function stopTimer() { if (timer) clearInterval(timer); timer = null; }

  // ------------------------------------------------------------------ Antworten
  function submit() {
    const g = G; if (!g || g.locked || !g.input) return;
    const t = g.tasks[g.idx], given = Number(g.input), ok = given === t.answer;
    const h = hs(), f = h.facts[t.key] = h.facts[t.key] || { d: [], w: 0 };
    if (ok) {
      const first = g.tries === 0 && !g.help;
      g.results[g.idx] = { first, ok: true };
      g.locked = true; g.feedback = "ok";
      if (first) {
        g.carrots++; g.fish++;
        if (!f.d.includes(C.today())) { f.d.push(C.today()); if (f.d.length > 3) f.d.shift(); }
      }
      g.bubble = { who: g.idx % 2 ? "bibi" : "tina", text: first ? pick(["Super gesprungen!", "Hex-hex – richtig!", "Toll! Weiter so!", "Klasse, das sitzt!", "Spitze! 🐴"]) : "Jetzt stimmt's! Gut gemacht!" };
      C.sfx.ok();
      C.countCorrect(exprText(t), t.answer, true, first, given);
      C.render();
      if (first) floatCarrot();
      setTimeout(() => next(g), g.kind === "blitz" ? 650 : 1100);
      return;
    }
    g.tries++; C.sfx.bad(); g.input = "";
    f.w = (f.w || 0) + 1; if (g.tries === 1 && f.d.length >= 3) f.d.pop();
    if (g.kind === "blitz") g.penalty += 2;
    if (g.tries === 1) {
      g.feedback = "hint"; g.shake = true;
      g.bubble = hintFor(t);
      C.render();
      say((g.bubble.who === "bibi" ? "Bibi sagt: " : "Tina sagt: ") + g.bubble.text);
    } else {
      g.feedback = "grid"; g.locked = true; g.results[g.idx] = { first: false, ok: false };
      C.countCorrect(exprText(t), t.answer, false, false, given);
      g.bubble = { who: "tina", text: `Schau, so geht's: ${t.a} Reihen mit je ${t.b} Hufeisen.` };
      C.render();
      say(`${t.a} mal ${t.b} sind ${t.a * t.b}.`);
    }
  }
  function next(expected) {
    const g = G;
    if (!g || (expected && expected !== g) || C.view() !== "hofgame") return;
    g.idx++; g.input = ""; g.tries = 0; g.help = false; g.locked = false; g.feedback = null;
    if (g.idx >= g.tasks.length) return finish();
    C.render();
    say(sayTask(g.tasks[g.idx]));
  }
  function floatCarrot() {
    const el = document.createElement("div"); el.className = "float-fish"; el.textContent = "+1 🥕";
    document.body.appendChild(el); setTimeout(() => el.remove(), 1300);
  }
  function useHint() {
    const g = G; if (!g || g.locked) return;
    g.help = true; g.feedback = g.feedback || "tip";
    g.bubble = hintFor(g.tasks[g.idx]);
    C.render();
    say((g.bubble.who === "bibi" ? "Bibi sagt: " : "Tina sagt: ") + g.bubble.text);
  }

  // ------------------------------------------------------------------ Rundenende
  function finish() {
    stopTimer();
    const g = G, h = hs(), s = C.st();
    const firsts = g.results.filter((x) => x && x.first).length;
    const res = { kind: g.kind, r: g.r, level: g.level, firsts, n: g.tasks.length, carrots: g.carrots, fish: g.fish, news: [] };
    if (g.kind === "row") {
      const had = starsOf(g.r);
      if (firsts >= STAR_NEED && g.level === had + 1) {
        h.stars[g.r] = g.level; res.newStar = true; res.carrots += STAR_CARROTS;
        const b = H.byRow(g.r); horseState(b.id);
        res.grow = { id: b.id, stage: g.level };
        const i = ROW_ORDER.indexOf(g.r);
        if (g.level === 1 && i + 1 < ROW_ORDER.length && i + 1 >= 3) res.news.push(`🔓 Neue Reihe frei: die ${ROW_ORDER[i + 1]}er-Reihe – ein ${H.byRow(ROW_ORDER[i + 1]).name} wartet!`);
      }
    }
    if (g.kind === "blitz") {
      const sec = Math.round(((Date.now() - g.t0) / 1000 + g.penalty) * 10) / 10;
      res.time = sec; res.prev = h.blitz.best;
      if (!h.blitz.best || sec < h.blitz.best) { res.record = true; if (h.blitz.best) { h.blitz.wins++; res.beatBibi = true; } h.blitz.best = sec; res.carrots += RECORD_CARROTS; }
    }
    // Sonderpferde
    if (totalStars() >= 30 && !h.horses.einhorn) { horseState("einhorn"); res.special = "einhorn"; }
    else if (sicher() >= 100 && !h.horses.sternpferd) { horseState("sternpferd"); res.special = "sternpferd"; }
    h.carrots += res.carrots; s.fish += res.fish; h.rounds++;
    C.saveState();
    R = res; G = null;
    C.setView("hofresult");
    C.sfx.fanfare(); if (res.newStar || res.record || res.special) C.confetti();
    if (res.grow) say(growText(res.grow));
    else if (res.special) say(`Wow! ${H.byId(res.special).name} ist bei dir eingezogen!`);
  }
  function growText(gr) {
    const b = H.byId(gr.id);
    return gr.stage === 1 ? `Ein ${b.name}-Fohlen ist auf die Welt gekommen und wohnt jetzt in deinem Stall!`
      : gr.stage === 2 ? `Dein ${b.name} ist gewachsen – jetzt ist es ein Jungpferd!` : `Dein ${b.name} ist jetzt ein stolzes, großes Pferd!`;
  }

  // ------------------------------------------------------------------ Ansichten
  function header(back) {
    const h = hs();
    return `<header class="topbar hof-top">
      <button class="who" data-act="${back ? "hofback" : "nav"}" data-v="home"><span class="hof-back">←</span><span>${back ? "Reiterhof" : "Üben"}</span></button>
      <div class="pills"><span class="pill carrot" title="Karotten">🥕 <b>${h.carrots}</b></span><span class="pill fish">🐟 <b>${C.st().fish}</b></span>
      <button class="pill icon" data-act="hoftts" aria-label="Vorlesen">${h.tts ? "🗣️" : "🤐"}</button></div></header>`;
  }
  function helperBubble(b, big) {
    return `<div class="hof-helper ${big ? "big" : ""}"><div class="hh-face" data-act="hofsay">${helperSVG(b.who, { talk: true })}</div>
      <div class="bubble small"><b>${b.who === "bibi" ? "Bibi" : "Tina"}:</b> ${esc(b.text)}</div></div>`;
  }
  function greeting() {
    const nr = nextRow(), fav = favHorse();
    const opts = [];
    if (nr) opts.push({ who: "bibi", text: `Hex-hex, Kalea! Heute reiten wir die ${nr}er-Reihe – ${starsOf(nr) ? `dein ${H.byRow(nr).name} will wachsen!` : `ein ${H.byRow(nr).name}-Fohlen wartet auf dich!`}` });
    if (fav) { const o = horseState(fav.id); if (o.fed !== C.today()) opts.push({ who: "tina", text: `${fav.name} wiehert schon – hast du eine Karotte für ${breedStage(fav) === 1 ? "das Fohlen" : "dein Pferd"}?` }); }
    if (ROW_ORDER.some((r) => starsOf(r) >= 2)) opts.push({ who: "bibi", text: "Lust auf einen Blitz-Ritt? Ich wette, ich bin schneller! Hex-hex!" });
    if (ROW_ORDER.some((r) => starsOf(r) >= 1)) opts.push({ who: "tina", text: "In der Reitstunde üben wir genau die Aufgaben, die noch wackeln." });
    return opts.length ? pick(opts) : { who: "tina", text: "Willkommen auf dem Reiterhof!" };
  }

  function renderHof() {
    decayHearts();
    const h = hs();
    S_greet = S_greet || greeting();
    const tabs = [["reihen", "🐴", "Reihen"], ["stall", "🏠", "Stall"], ["laden", "🧰", "Sattelkammer"]];
    let body = "";
    if (tab === "stall") body = stallHTML();
    else if (tab === "laden") body = shopHTML();
    else body = rowsHTML();
    C.app().innerHTML = `${header(false)}<main class="screen hof">
      <section class="hof-hero"><div class="hof-duo"><span data-act="hofsay" data-who="bibi">${helperSVG("bibi")}</span><span data-act="hofsay" data-who="tina">${helperSVG("tina")}</span></div>
        <div class="bubble"><b>${S_greet.who === "bibi" ? "Bibi" : "Tina"}:</b> ${esc(S_greet.text)}</div></section>
      <div class="tabs hof-tabs">${tabs.map(([k, i, l]) => `<button class="${tab === k ? "on" : ""}" data-act="hoftab" data-k="${k}">${i} ${l}</button>`).join("")}</div>
      ${body}</main>`;
  }
  let S_greet = null;

  function rowsHTML() {
    const anyStar = ROW_ORDER.some((r) => starsOf(r) >= 1), blitzOk = ROW_ORDER.some((r) => starsOf(r) >= 2);
    const sc = sicher(), best = hs().blitz.best;
    return `<div class="hof-actions">
        <button class="hof-big train" data-act="hofstart" data-kind="train" ${anyStar ? "" : "disabled"}><span>🎯</span><b>Reitstunde</b><small>${anyStar ? "Wackel-Aufgaben üben" : "ab dem 1. Stern"}</small></button>
        <button class="hof-big blitz" data-act="hofstart" data-kind="blitz" ${blitzOk ? "" : "disabled"}><span>⚡</span><b>Blitz-Ritt</b><small>${blitzOk ? (best ? `Bestzeit ${best.toFixed(1)} s` : "Wettrennen gegen Bibi") : "ab 2 Sternen in einer Reihe"}</small></button>
      </div>
      <div class="hof-sicher"><div><b>🏅 Sicher gekonnt: ${sc} von 100</b><small>Eine Aufgabe sitzt, wenn du sie an 3 verschiedenen Tagen gleich richtig rechnest.</small></div>
        <div class="goal-bar"><i style="width:${sc}%"></i></div></div>
      <div class="hof-rows">${ROW_ORDER.map((r) => {
        const b = H.byRow(r), st = starsOf(r), open = rowOpen(r);
        return `<button class="hof-row ${open ? "" : "locked"} ${st === 3 ? "done" : ""}" data-act="hofrow" data-r="${r}">
          <span class="hr-num">${r}er</span>
          <span class="hr-horse">${horseSVG(b, { stage: Math.max(1, st), silhouette: st === 0, cls: "hs" })}${open ? "" : `<i class="hr-lock">🔒</i>`}</span>
          <span class="hr-name">${esc(b.name)}</span>
          <span class="hr-stars">${[1, 2, 3].map((i) => `<i class="${i <= st ? "on" : ""}">★</i>`).join("")}</span></button>`;
      }).join("")}</div>`;
  }
  function rowDialog(r) {
    const b = H.byRow(r), st = starsOf(r);
    if (!rowOpen(r)) {
      const prev = ROW_ORDER[ROW_ORDER.indexOf(r) - 1];
      C.showOverlay(`<h2>🔒 ${r}er-Reihe</h2>${horseSVG(b, { stage: 1, silhouette: true, cls: "hof-xl" })}
        <p>Hol dir zuerst einen Stern in der <b>${prev}er-Reihe</b> – dann öffnet sich dieses Gatter!</p>
        <button class="btn big" data-act="close">OK</button>`);
      return;
    }
    C.showOverlay(`<h2>${r}er-Reihe · ${st ? esc(b.name) : "Wer wohnt hier?"}</h2>
      ${horseSVG(b, { stage: Math.max(1, st), silhouette: st === 0, cls: "hof-xl bob" })}
      <p class="muted">${st === 0 ? `Hol dir den 1. Stern, dann zieht ein Fohlen bei dir ein!` : st < 3 ? `Mit jedem Stern wächst dein ${esc(b.name)}.` : `Alle Sterne! Dein ${esc(b.name)} ist ganz groß. 🏆`}<br>Für einen Stern: ${STAR_NEED} von 10 gleich richtig.</p>
      <div class="levels">${[1, 2, 3].map((lv) => {
        const L = LEVELS[lv], done = st >= lv, can = st >= lv - 1;
        return `<button class="lvl lvl${lv} ${can && !done ? "rec" : ""}" data-act="hofgo" data-r="${r}" data-lv="${lv}" ${can ? "" : "disabled"}>
          <span class="lv-paws">${L.icon}</span><span class="lv-txt"><b>${L.name}</b><small>${L.desc}</small></span>
          <span class="lv-fish">${done ? "⭐" : can ? "☆" : "🔒"}</span></button>`;
      }).join("")}</div>
      <button class="btn ghost" data-act="close">Zurück</button>`);
  }

  function stallHTML() {
    const h = hs(), deco = HORSE_ITEMS.filter((i) => i.kind === "stall" && h.items.includes(i.id));
    const boxes = ROW_ORDER.map((r) => H.byRow(r)).concat(SPECIAL);
    return `<div class="stall-roof"><span>🏠 Dein Stall</span><span class="deco">${deco.map((i) => `<i title="${esc(i.name)}">${i.emoji}</i>`).join("")}</span></div>
      <div class="stall">${boxes.map((b) => {
        const stg = breedStage(b);
        if (!stg) return `<div class="box empty">${horseSVG(b, { stage: b.special ? 3 : 1, silhouette: true, cls: "hs" })}<small>${b.special ? esc(b.unlock) : `${b.row}er-Reihe`}</small></div>`;
        const o = horseState(b.id), cared = o.fed === C.today() || o.brushed === C.today() || o.hoof === C.today();
        return `<button class="box" data-act="hofhorse" data-id="${b.id}">${h.fav === b.id ? `<i class="fav">⭐</i>` : ""}
          ${horseSVG(b, { stage: stg, acc: o.acc, cls: "hs " + (cared ? "bob" : ""), mood: cared ? "joy" : "happy" })}
          <b>${esc(b.name)}</b><small>${H.STAGES[stg]} · ${"❤️".repeat(o.hearts)}${"🤍".repeat(5 - o.hearts)}</small></button>`;
      }).join("")}</div>
      <p class="muted small center">Tipp: Tippe ein Pferd an, um es zu füttern, zu striegeln und hübsch zu machen.</p>`;
  }
  function horseDialog(id, anim, again) {
    const b = H.byId(id), stg = breedStage(b), o = horseState(id), h = hs(), d = C.today();
    const own = HORSE_ITEMS.filter((i) => i.kind === "horse" && h.items.includes(i.id));
    const btn = (act, icon, label, done, extra) => `<button class="btn ${done ? "ghost" : ""}" data-act="${act}" data-id="${id}" ${done ? "disabled" : ""}>${icon} ${label}${extra || ""}</button>`;
    C.showOverlay(`<h2>${esc(b.name)} <small class="muted">· ${H.STAGES[stg]}</small></h2>
      <div class="hof-stage ${anim || ""}">${horseSVG(b, { stage: stg, acc: o.acc, cls: "hof-xl", mood: anim ? "joy" : "happy" })}</div>
      <div class="hearts">${"❤️".repeat(o.hearts)}${"🤍".repeat(5 - o.hearts)}</div>
      <p class="muted small">${esc(b.fact)}</p>
      <div class="row wrap">${btn("hoffeed", "🥕", "Füttern", o.fed === d, o.fed === d ? "" : " <small>(1 🥕)</small>")}${btn("hofbrush", "🪮", "Striegeln", o.brushed === d)}${btn("hofhoof", "🧽", "Hufe pflegen", o.hoof === d)}</div>
      ${treatRow(id)}
      ${own.length ? `<h3>Anziehen</h3><div class="row wrap">${own.map((i) => `<button class="chip ${o.acc[i.id] ? "on" : ""}" data-act="hofwear" data-id="${id}" data-item="${i.id}">${i.emoji} ${esc(i.name)}</button>`).join("")}</div>` : `<p class="muted small">In der 🧰 Sattelkammer gibt es Decken, Halfter und Blumenkränze.</p>`}
      <div class="row">${h.fav === id ? `<span class="pill">⭐ Lieblingspferd</span>` : `<button class="btn ghost" data-act="hoffav" data-id="${id}">⭐ Lieblingspferd</button>`}<button class="btn" data-act="hofclose">Fertig</button></div>`, anim || again ? "noslide" : "");
  }
  function treatRow(id) {
    const h = hs(), have = HORSE_ITEMS.filter((i) => i.kind === "treat" && (h.treats[i.id] || 0) > 0);
    if (!have.length) return "";
    return `<h3>Leckerli geben</h3><div class="row wrap">${have.map((i) => `<button class="chip" data-act="hoftreat" data-id="${id}" data-item="${i.id}">${i.emoji} ${esc(i.name)} <small>×${h.treats[i.id]}</small></button>`).join("")}</div>`;
  }
  function giveTreat(id, item) {
    const h = hs(), it = HORSE_ITEMS.find((i) => i.id === item), b = H.byId(id), o = horseState(id);
    if (!it || !(h.treats[item] > 0)) return;
    h.treats[item]--; o.hearts = Math.min(5, (o.hearts || 3) + (it.hearts || 1)); o.decayed = 0;
    C.saveState(); C.sfx.ok();
    C.toast(`${it.emoji} ${b.name} liebt ${it.name === "Apfel" ? "den Apfel" : it.name === "Pferdemüsli" ? "das Müsli" : it.name === "Zuckerstück" ? "das Zuckerstück" : "den Karottenkuchen"}! *mampf*`);
    horseDialog(id, "happy-jump");
  }
  function wear(id, item) {
    const o = horseState(id), it = HORSE_ITEMS.find((i) => i.id === item), grp = (x) => x.group || x.id;
    if (o.acc[item]) { delete o.acc[item]; return; }
    if (it) HORSE_ITEMS.forEach((x) => { if (x.id !== item && x.kind === "horse" && grp(x) === grp(it)) delete o.acc[x.id]; });
    o.acc[item] = true;
  }
  function care(kind, id) {
    const o = horseState(id), h = hs(), d = C.today(), b = H.byId(id);
    if (kind === "feed") {
      if (o.fed === d) return;
      if (h.carrots < 1) { C.toast("Keine Karotten mehr – rechne eine Runde, dann bekommst du neue! 🥕"); return; }
      h.carrots--; o.fed = d;
    } else if (kind === "brush") { if (o.brushed === d) return; o.brushed = d; }
    else { if (o.hoof === d) return; o.hoof = d; }
    o.hearts = Math.min(5, (o.hearts || 3) + 1); o.decayed = 0;
    C.saveState(); C.sfx.ok();
    const txt = { feed: `Mmmh! ${b.name} knabbert die Karotte. *knusper*`, brush: `${b.name} glänzt jetzt wie frisch gewaschen!`, hoof: `Saubere Hufe – jetzt kann ${b.name} gut laufen!` }[kind];
    C.toast(txt);
    horseDialog(id, "happy-jump");
  }

  function shopHTML() {
    const h = hs();
    const card = (i) => {
      if (i.kind === "treat") return `<button class="shop-item hof-item" data-act="hofbuy" data-id="${i.id}">
        <span class="si-emoji">${i.emoji}</span><b>${esc(i.name)}</b><small class="muted">${"❤️".repeat(i.hearts || 1)} · du hast ${h.treats[i.id] || 0}</small><span class="price">${i.price} 🥕</span></button>`;
      const have = h.items.includes(i.id);
      return `<button class="shop-item hof-item ${have ? "owned" : ""}" data-act="hofbuy" data-id="${i.id}" ${have ? "disabled" : ""}>
        <span class="si-emoji">${i.emoji}</span><b>${esc(i.name)}</b><span class="price">${have ? "✔ gekauft" : `${i.price} 🥕`}</span></button>`;
    };
    return `<p class="muted center">Karotten bekommst du für jede gleich richtige Aufgabe am Reiterhof.</p>
      <h2 class="sec">🍎 Leckerlis</h2><p class="muted small center">Immer wieder kaufen – im Stall verfüttern schenkt deinem Pferd Herzen.</p><div class="shop-grid">${HORSE_ITEMS.filter((i) => i.kind === "treat").map(card).join("")}</div>
      <h2 class="sec">🐴 Für deine Pferde</h2><div class="shop-grid">${HORSE_ITEMS.filter((i) => i.kind === "horse").sort((a, b) => a.price - b.price).map(card).join("")}</div>
      <h2 class="sec">🏠 Für den Stall</h2><div class="shop-grid">${HORSE_ITEMS.filter((i) => i.kind === "stall").sort((a, b) => a.price - b.price).map(card).join("")}</div>`;
  }
  function buy(id) {
    const h = hs(), it = HORSE_ITEMS.find((i) => i.id === id);
    if (!it || (it.kind !== "treat" && h.items.includes(id))) return;
    if (h.carrots < it.price) { C.toast(`Dir fehlen noch ${it.price - h.carrots} 🥕 – auf zur Reitstunde!`); return; }
    h.carrots -= it.price;
    if (it.kind === "treat") { h.treats[id] = (h.treats[id] || 0) + 1; C.saveState(); C.sfx.coin(); C.toast(`${it.emoji} ${it.name} gekauft – verfüttere es im Stall!`); C.render(); return; }
    h.items.push(id);
    if (it.kind === "horse") { const f = favHorse(); if (f) wear(f.id, id); }
    C.saveState(); C.sfx.coin(); C.toast(`${it.emoji} ${it.name} gehört jetzt dir!`); C.render();
  }

  // ------------------------------------------------------------------ Spielansicht
  function gridHTML(t) {
    const rows = [];
    for (let i = 0; i < t.a; i++) rows.push(`<div class="sg-row">${Array.from({ length: t.b }, () => shoeSVG("sg")).join("")}</div>`);
    return `<div class="shoe-grid">${rows.join("")}<p><b>${t.a}</b> Reihen mit je <b>${t.b}</b> Hufeisen = <b>${t.a * t.b}</b></p></div>`;
  }
  function renderGame() {
    const g = G, t = g.tasks[g.idx], b = H.byId(g.horse);
    const pos = (g.idx + (g.feedback === "ok" ? 1 : 0)) / g.tasks.length * 88;
    const progress = g.tasks.map((_, i) => `<i class="${i < g.idx ? (g.results[i] && g.results[i].first ? "ok" : "meh") : i === g.idx ? "now" : ""}"></i>`).join("");
    const box = `<span class="gap ${g.input ? "filled" : ""}">${g.feedback === "ok" || g.feedback === "grid" ? t.answer : esc(g.input)}</span>`;
    const expr = t.parts.map((p) => (p === "?" ? box : `<span>${p}</span>`)).join(" ");
    const keypad = `<div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-act="hofkey" data-k="${d}">${d}</button>`).join("")}
      <button class="del" data-act="hofkey" data-k="del" aria-label="Löschen">⌫</button><button data-act="hofkey" data-k="0">0</button>
      <button class="ok" data-act="hofkey" data-k="ok" ${g.input && !g.locked ? "" : "disabled"}>✔</button></div>`;
    C.app().innerHTML = `<div class="screen game hofgame">
      <header class="game-top"><button class="x" data-act="hofquit" aria-label="Beenden">✕</button>
        <div class="paws shoes">${progress}</div>
        ${g.kind === "blitz" ? `<span class="pill" id="hof-clock">0.0 s</span>` : `<span class="pill carrot">🥕 +${g.carrots}</span>`}</header>
      <div class="arena ${g.kind}">
        <div class="track">${g.tasks.map((_, i) => `<i class="hurdle" style="left:${(i + 0.6) / g.tasks.length * 88 + 4}%"></i>`).join("")}<span class="goal-flag">🏁</span></div>
        ${g.kind === "blitz" ? `<div id="hof-ghost" class="ghost" style="left:0%">${helperSVG("bibi", { cls: "gh" })}<i class="broom"></i></div>` : ""}
        <div class="rider ${g.feedback === "ok" ? "jump" : ""}" style="left:${pos}%">${horseSVG(b, { stage: g.stage, acc: horseState(b.id).acc, cls: "hs", mood: g.feedback === "ok" ? "joy" : "happy" })}</div>
      </div>
      ${helperBubble(g.bubble || { who: "tina", text: "Los geht's!" })}
      <section class="task-card ${g.feedback === "ok" ? "ok" : ""} ${g.shake ? "shake" : ""}">
        <div class="prompt"><span>${t.form === "gap" ? "Welche Zahl fehlt?" : t.form === "div" ? "Teile!" : "Rechne!"}</span><button class="say" data-act="hofsaytask" aria-label="Vorlesen">🔊</button></div>
        <div class="expr">${expr}</div>
        ${g.feedback === "grid" ? gridHTML(t) : ""}
      </section>
      ${g.feedback === "grid" ? `<button class="btn big" data-act="hofnext">Weiter ➜</button>` : `${keypad}${g.kind !== "blitz" && !g.help && !g.locked ? `<button class="btn ghost hof-tip" data-act="hoftip">💡 Tipp von Bibi &amp; Tina</button>` : ""}`}
      <div class="count">Aufgabe ${g.idx + 1} von ${g.tasks.length}</div></div>`;
    g.shake = false;
  }

  function renderResult() {
    const r = R, h = hs();
    let top = "";
    if (r.grow) {
      const b = H.byId(r.grow.id);
      top = `<div class="stars">${[1, 2, 3].map((i) => `<span class="${i <= r.grow.stage ? "on" : ""}">★</span>`).join("")}</div>
        <h1>${r.grow.stage === 1 ? "Ein Fohlen ist da! 🎉" : r.grow.stage === 2 ? "Es wächst! 🌱" : "Ganz groß! 🏆"}</h1>
        <div class="hof-stage grow">${horseSVG(b, { stage: r.grow.stage, acc: horseState(b.id).acc, cls: "hof-xl", mood: "joy" })}</div>
        <p class="big">${esc(growText(r.grow))}</p>`;
    } else if (r.special) {
      const b = H.byId(r.special);
      top = `<h1>Ein Zauberpferd! ✨</h1><div class="hof-stage grow">${horseSVG(b, { stage: 3, cls: "hof-xl", mood: "joy" })}</div><p class="big">${esc(b.name)} ist bei dir eingezogen!</p>`;
    } else if (r.kind === "blitz") {
      top = `<h1>${r.record ? (r.beatBibi ? "Schneller als Bibi! 🏆" : "Erste Bestzeit! ⏱️") : "Gut geritten!"}</h1>
        <div class="hof-time">${r.time.toFixed(1)} s</div>
        <p class="muted">${r.prev ? `Bisherige Bestzeit: ${r.prev.toFixed(1)} s` : "Beim nächsten Mal fliegt Bibi so schnell wie diese Zeit."}${r.record ? "" : " – Bibi war diesmal schneller. Hex-hex!"}</p>`;
    } else {
      const msg = r.kind === "row" && r.firsts < STAR_NEED ? `Noch ${STAR_NEED - r.firsts} mehr gleich richtig, dann gibt's einen Stern!` : r.kind === "row" ? "Schon geschafft – super geritten!" : "Tolle Reitstunde!";
      top = `<h1>${r.firsts >= STAR_NEED ? "Super geritten! 🐴" : "Gut gemacht!"}</h1><p class="big">${esc(msg)}</p>`;
    }
    C.app().innerHTML = `<div class="screen result hof-result">${top}
      <p class="big">${r.firsts} von ${r.n} gleich richtig</p>
      <div class="loot"><span>🥕 +${r.carrots}</span><span>🐟 +${r.fish}</span></div>
      ${r.news.map((m) => `<div class="levelup">${esc(m)}</div>`).join("")}
      ${helperBubble(r.firsts >= STAR_NEED ? { who: "bibi", text: "Hex-hex, hurra! Du bist eine echte Einmaleins-Reiterin!" } : { who: "tina", text: "Übung macht die Meisterin – nochmal eine Runde?" })}
      <div class="row wrap"><button class="btn ghost big" data-act="hofback">Zum Hof</button>
        ${r.grow || r.special ? `<button class="btn big" data-act="hofstall">🏠 Zum Stall</button>` : ""}
        <button class="btn big" data-act="hofagain">Nochmal 🔁</button></div></div>`;
  }

  // ------------------------------------------------------------------ Schnittstelle
  let lastView = null;
  function render() {
    const v = C.view();
    if (v !== lastView) { lastView = v; setTimeout(() => window.scrollTo(0, 0), 0); }
    if (v === "hofgame" && G) return renderGame();
    if (v === "hofresult" && R) return renderResult();
    return renderHof();
  }
  function homeCard() {
    const f = favHorse(), ts = totalStars(), n = ownedHorses().length;
    return `<button class="hof-banner" data-act="nav" data-v="hof">
      <span class="hb-horse">${horseSVG(f || H.byRow(2), { stage: f ? breedStage(f) : 1, silhouette: !f, acc: f ? horseState(f.id).acc : {}, cls: "hs" })}</span>
      <span class="hb-txt"><b>🐴 Reiterhof</b><small>Einmaleins mit Pferden · Bibi &amp; Tina helfen</small><small class="hb-stat">⭐ ${ts}/30 · 🐴 ${n} ${n === 1 ? "Pferd" : "Pferde"} · 🥕 ${hs().carrots}</small></span></button>`;
  }
  async function action(act, d) {
    const h = hs();
    switch (act) {
      case "hoftab": tab = d.k; S_greet = null; C.sfx.tap(); C.render(); break;
      case "hofrow": rowDialog(Number(d.r)); break;
      case "hofgo": C.hideOverlay(); start("row", Number(d.r), Number(d.lv)); break;
      case "hofstart": start(d.kind); break;
      case "hofkey": {
        const g = G; if (!g || g.locked) break;
        if (d.k === "del") g.input = g.input.slice(0, -1);
        else if (d.k === "ok") { submit(); break; }
        else if (g.input.length < 3) g.input = (g.input === "0" ? "" : g.input) + d.k;
        C.sfx.tap(); C.render(); break;
      }
      case "hoftip": useHint(); break;
      case "hofnext": next(); break;
      case "hofsaytask": if (G) C.speak(sayTask(G.tasks[G.idx]) + (G.bubble && G.feedback ? ". " + G.bubble.text : "")); break;
      case "hofsay": {
        const b = d.who ? { who: d.who, text: d.who === "bibi" ? pick(["Hex-hex! Ich bin Bibi. Ich kenne ganz viele Rechen-Zaubertricks!", "Eins, zwei, drei – mit Verdoppeln wird's leicht wie Zauberei!"]) : pick(["Ich bin Tina. Mit mir lernst du das Einmaleins wie Reiten: Schritt, Trab, Galopp!", "Pferde lieben Karotten – und die bekommst du fürs Rechnen!"]) }
          : (G && G.bubble) || (R ? null : S_greet);
        if (b) { if (C.view() === "hof") { S_greet = b; C.render(); } C.speak(b.text); }
        break;
      }
      case "hoftts": h.tts = !h.tts; C.saveState(); C.toast(h.tts ? "🗣️ Vorlesen an" : "🤐 Vorlesen aus"); C.render(); break;
      case "hofquit":
        if (!G || G.idx === 0 || confirm("Ritt wirklich beenden? Die Karotten dieser Runde gehen verloren.")) { stopTimer(); G = null; C.setView("hof"); C.saveState(); }
        break;
      case "hofback": G = null; R = null; stopTimer(); C.setView("hof"); break;
      case "hofstall": tab = "stall"; G = null; R = null; C.setView("hof"); break;
      case "hofagain": if (R) start(R.kind, R.r, R.kind === "row" ? Math.min(3, R.newStar && R.level < 3 ? R.level + 1 : R.level) : undefined); break;
      case "hofhorse": horseDialog(d.id); break;
      case "hoffeed": care("feed", d.id); break;
      case "hofbrush": care("brush", d.id); break;
      case "hofhoof": care("hoof", d.id); break;
      case "hoftreat": giveTreat(d.id, d.item); break;
      case "hofwear": { wear(d.id, d.item); C.saveState(); C.sfx.tap(); horseDialog(d.id, null, true); break; }
      case "hoffav": h.fav = d.id; C.saveState(); horseDialog(d.id, null, true); break;
      case "hofclose": C.hideOverlay(); C.render(); break;
      case "hofbuy": buy(d.id); break;
    }
  }
  function key(ev) {
    if (!G || C.view() !== "hofgame") return;
    if (G.feedback === "grid" && ev.key === "Enter") return next();
    if (G.locked) return;
    if (/^\d$/.test(ev.key) && G.input.length < 3) { G.input = (G.input === "0" ? "" : G.input) + ev.key; C.render(); }
    else if (ev.key === "Backspace") { G.input = G.input.slice(0, -1); C.render(); }
    else if (ev.key === "Enter") submit();
  }

  window.Reiterhof = {
    mount(ctx) { C = ctx; },
    render, homeCard, action, key, stopTimer,
    owns: (act) => typeof act === "string" && act.startsWith("hof"),
    views: ["hof", "hofgame", "hofresult"],
    _test: { makeTasks, hintFor, fact },
  };
})();
