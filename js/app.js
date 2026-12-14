/* Mathe-Kätzchen – App-Logik (Kind: Üben, Kätzchen, Laden · Eltern: Lernzettel, KI, Fortschritt, Einstellungen). */
(function () {
  "use strict";

  const { CATS, ACCESSORIES, SLOTS, WORLDS, TRICKS, catSVG } = window.Cats;
  const R = window.Room;
  const Hof = window.Reiterhof;
  const MILESTONES = [25, 50, 100, 150, 200, 300, 400, 500, 750, 1000];
  const V = window.Visuals;
  const GEN = window.Generators;
  const BASKET_PRICE = 80;     // Adoption eines neuen Kätzchens
  const FIX_FISH = 3;          // Belohnung pro ausgebessertem Fehler
  const FIX_ALL_BONUS = 5;     // Bonus, wenn die Werkstatt leer ist
  const $app = document.getElementById("app");
  const $overlay = document.getElementById("overlay");
  const $toast = document.getElementById("toast");

  const S = {
    boot: null, profile: null, view: "profiles", pin: null, parentTab: "progress", parentProfile: null,
    admin: null, game: null, result: null, files: [], muted: false,
  };

  // ------------------------------------------------------------------ Hilfen
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Testhilfe: localStorage "mk_now" (z.B. "2026-10-20") simuliert ein anderes Datum
  const now = () => { let f = null; try { f = localStorage.getItem("mk_now"); } catch (e) { /* egal */ } return f ? new Date(f + "T12:00:00") : new Date(); };
  const today = () => isoDay(now());
  const yesterday = () => { const d = now(); d.setDate(d.getDate() - 1); return isoDay(d); };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  async function api(path, opts) {
    opts = opts || {};
    const headers = Object.assign({}, opts.headers || {});
    if (S.pin) headers["X-PIN"] = S.pin;
    if (opts.json !== undefined) opts.body = JSON.stringify(opts.json);
    if (saveTimer && !/\/state$/.test(path)) await flushSave();
    return window.LocalAPI(path, { method: opts.method, headers, body: opts.body });
  }

  function toast(msg, ms) {
    $toast.textContent = msg;
    $toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => $toast.classList.add("hidden"), ms || 2600);
  }

  function showOverlay(html, cls) {
    $overlay.innerHTML = `<div class="sheet ${cls || ""}">${html}</div>`;
    $overlay.classList.remove("hidden");
  }
  function hideOverlay() { $overlay.classList.add("hidden"); $overlay.innerHTML = ""; }

  // ------------------------------------------------------------------ Töne & Vorlesen
  let actx = null;
  function tone(freqs, dur, type, gap) {
    if (S.muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      let t = actx.currentTime;
      freqs.forEach((f) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type || "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
        t += gap ?? dur * 0.7;
      });
    } catch (e) { /* kein Audio */ }
  }
  const sfx = {
    ok: () => tone([660, 880, 1320], 0.16, "triangle"),
    bad: () => tone([300, 240], 0.2, "sine"),
    coin: () => tone([1200, 1600], 0.08, "square", 0.06),
    fanfare: () => tone([523, 659, 784, 1046, 784, 1046], 0.18, "triangle", 0.13),
    purr: () => tone([70, 75, 70, 78, 72], 0.18, "sawtooth", 0.12),
    tap: () => tone([520], 0.06, "triangle"),
  };
  // Miau: Sägezahn mit Tonhöhen- und Klangverlauf (Mund öffnet/schließt) + leichtes Vibrato
  function meow(pitch) {
    if (S.muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const t = actx.currentTime, k = pitch || 1;
      const o = actx.createOscillator(), f = actx.createBiquadFilter(), g = actx.createGain(), lfo = actx.createOscillator(), lg = actx.createGain();
      o.type = "sawtooth"; f.type = "bandpass"; f.Q.value = 2.2;
      o.frequency.setValueAtTime(470 * k, t); o.frequency.linearRampToValueAtTime(840 * k, t + 0.18); o.frequency.linearRampToValueAtTime(560 * k, t + 0.62);
      f.frequency.setValueAtTime(650, t); f.frequency.linearRampToValueAtTime(1800, t + 0.2); f.frequency.linearRampToValueAtTime(800, t + 0.62);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.07); g.gain.setValueAtTime(0.32, t + 0.42); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
      lfo.frequency.value = 6.5; lg.gain.value = 14; lfo.connect(lg).connect(o.frequency);
      o.connect(f).connect(g).connect(actx.destination); o.start(t); lfo.start(t); o.stop(t + 0.72); lfo.stop(t + 0.72);
    } catch (e) { /* kein Audio */ }
  }

  let voice = null;
  function pickVoice() {
    if (!("speechSynthesis" in window)) return;
    const vs = speechSynthesis.getVoices();
    voice = vs.find((v) => v.lang === "de-AT") || vs.find((v) => v.lang === "de-DE") || vs.find((v) => (v.lang || "").startsWith("de")) || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

  function speakable(t) {
    let s = t.prompt || "";
    if (t.type === "figure") return s;
    if (t.expr) {
      const e = t.expr.replace(/\?/g, t.type === "compare" ? " Zeichen " : " wie viel ").replace(/\+/g, " plus ").replace(/(\d)\s*-\s*(\d)/g, "$1 minus $2")
        .replace(/ - /g, " minus ").replace(/=/g, " ist ").replace(/·/g, " mal ").replace(/:/g, " geteilt durch ").replace(/ c\b/g, " Cent").replace(/€/g, " Euro");
      s += ". " + e;
    }
    if (t.unit === "c") s = s.replace(/(\d+) c\b/g, "$1 Cent");
    return s.replace(/(\d+) €/g, "$1 Euro").replace(/(\d+) c\b/g, "$1 Cent").replace(/(\d+):(\d\d) Uhr/g, "$1 Uhr $2").replace(/(\d+):(\d\d)/g, "$1 Uhr $2");
  }
  function speak(text) {
    if (!("speechSynthesis" in window) || S.muted) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "de-DE"; u.rate = 0.95;   // Standardstimme des Geräts – keine Spezial-/Spaßstimmen
    speechSynthesis.speak(u);
  }

  // ------------------------------------------------------------------ Profil-Zustand
  function st() { return S.profile.state; }
  function ensureState(p) {
    const s = p.state;
    s.fish = s.fish ?? 0; s.cats = s.cats || []; s.accessories = s.accessories || []; s.levels = s.levels || {};
    s.retry = s.retry || []; s.streak = s.streak || 0; s.best_streak = s.best_streak || 0; s.total_correct = s.total_correct || 0;
    s.packstars = s.packstars || 0; s.fixed_total = s.fixed_total || 0; s.packStats = s.packStats || {};
    s.giftQueue = s.giftQueue || []; s.milestones = s.milestones || []; s.rounds = s.rounds || 0; s.boost = s.boost || 0;
    s.food = s.food ?? 0; s.treats = s.treats || 0; s.sardines = s.sardines || 0; s.playDays = s.playDays || []; s.achieved = s.achieved || [];
    s.perfectL3 = s.perfectL3 || 0; s.grade1 = s.grade1 || 0; s.careWeeks = s.careWeeks || 0; s.careStreak = s.careStreak || 0;
    s.room = s.room || { owned: [], placed: {} }; s.room.owned = s.room.owned || []; s.room.placed = s.room.placed || {};
    s.trophies = s.trophies || []; s.worldsDone = s.worldsDone || []; s.worldNews = s.worldNews || []; s.showGold = s.showGold || 0;
    s.cats.forEach((c) => {
      if (typeof c.acc === "string") { const a = ACCESSORIES.find((x) => x.id === c.acc); c.acc = a ? { [a.slot]: a.id } : {}; }
      else if (!c.acc) c.acc = {};
      c.items = c.items || [];
      if (c.fed === undefined) c.fed = today();
      if (c.brushed === undefined) c.brushed = today();
      if (c.hearts === undefined) c.hearts = 3;
      if (c.growth === undefined) c.growth = 0;
      c.tp = c.tp || 0;
    });
    // v2: Gekaufte Teile gehören einzelnen Kätzchen (vorher: allen gemeinsam)
    if (!s.v2) {
      const fav = s.cats.find((c) => c.id === s.fav) || s.cats[0];
      (s.accessories || []).forEach((id) => {
        const wearers = s.cats.filter((c) => Object.values(c.acc).includes(id));
        (wearers.length ? wearers : fav ? [fav] : []).forEach((c) => { if (!c.items.includes(id)) c.items.push(id); });
      });
      s.accessories = []; if (s.food < 2) s.food = 2; s.joyCheck = today(); s.v2 = true;
    }
    s.cats.forEach((c) => Object.keys(c.acc).forEach((sl) => { if (!c.items.includes(c.acc[sl])) delete c.acc[sl]; }));
    return p;
  }
  let saveTimer = null;
  function saveState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 300);
  }
  function flushSave() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!S.profile) return Promise.resolve();
    return api(`/api/profiles/${S.profile.id}/state`, { json: { state: st() } }).catch(() => toast("Speichern hat nicht geklappt – ist der Handy-Speicher voll?"));
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && saveTimer) flushSave(); });
  window.addEventListener("pagehide", () => { if (saveTimer) flushSave(); });
  // (6) Serie nur zählen, wenn gestern oder heute geübt wurde
  function curStreak() { const s = st(); return s.last_day === today() || s.last_day === yesterday() ? s.streak : 0; }
  function favCat() {
    const s = st();
    const own = s.cats.find((c) => c.id === s.fav) || s.cats[0];
    return own ? { def: Cats.byId(own.id), acc: own.acc, cat: own } : { def: CATS[0], acc: null, cat: null };
  }
  function moduleLevel(key) { return st().levels[key] || 1; }   // empfohlenes Level
  const LEVEL_FISH = { 1: 1, 2: 2, 3: 3 };                        // Fischlein pro richtiger Antwort
  const PACK_FISH = 2;                                            // Schul-Pakete & eigene Übungen
  function mixLevel() {
    const keys = S.boot.settings.modules.length ? S.boot.settings.modules : GEN.MODULES.map((m) => m.key);
    return Math.round(keys.reduce((a, k) => a + moduleLevel(k), 0) / keys.length) || 1;
  }

  function levelPicker(kind, key) {
    const mod = GEN.MODULES.find((m) => m.key === key);
    const keys = S.boot.settings.modules.length ? S.boot.settings.modules : GEN.MODULES.map((m) => m.key);
    const rec = kind === "mix" ? mixLevel() : moduleLevel(key);
    const sample = (lv) => {
      const m = kind === "mix" ? GEN.MODULES.find((x) => x.key === keys[Math.floor(Math.random() * keys.length)]) : mod;
      const t = m.gen(lv);
      if (t.type === "clock") return `🕒 ${t.answer}`;
      if (t.type === "money") return `💶 ${t.prompt}`;
      return t.expr ? t.expr.replace(" = ?", "") : t.prompt;
    };
    const names = { 1: "leicht", 2: "mittel", 3: "schwer" };
    showOverlay(`<h2>${kind === "mix" ? "🌈 Bunte Mischung" : `${mod.emoji} ${esc(mod.name)}`}</h2>
      <p class="muted">Wähle dein Level!</p>
      <div class="levels">${[1, 2, 3].map((lv) => `<button class="lvl lvl${lv} ${lv === rec ? "rec" : ""}" data-act="startlevel" data-kind="${kind}" data-key="${key || ""}" data-lv="${lv}">
        <span class="lv-paws">${"🐾".repeat(lv)}</span>
        <span class="lv-txt"><b>Level ${lv} · ${names[lv]}</b><small>z.B. ${esc(sample(lv))}</small></span>
        <span class="lv-fish">${LEVEL_FISH[lv]} 🐟<small>pro Aufgabe</small></span>
        ${lv === rec ? `<span class="lv-rec">⭐ Empfohlen</span>` : ""}</button>`).join("")}</div>
      <button class="btn ghost" data-act="close">Zurück</button>`);
  }

  // ------------------------------------------------------------------ Laden & Start
  async function boot() {
    S.muted = store("mk_muted") === "1";
    try {
      S.boot = await api("/api/bootstrap");
    } catch (e) {
      $app.innerHTML = `<div class="center-msg">${catSVG(CATS[1], { mood: "sad", cls: "cat-xl" })}<h2>Hoppla!</h2>
        <p>Die gespeicherten Daten konnten nicht geladen werden.</p>
        <button class="btn big" data-act="reload">Nochmal versuchen</button></div>`;
      return;
    }
    const last = Number(store("mk_profile"));
    const p = S.boot.profiles.find((x) => x.id === last) || S.boot.profiles[0];
    if (p) { S.profile = ensureState(p); store("mk_profile", String(p.id)); S.view = "home"; checkUnlocks(); }
    else S.view = "profiles";
    render();
  }

  async function refreshBoot() {
    S.boot = await api("/api/bootstrap");
    if (S.profile) {
      const p = S.boot.profiles.find((x) => x.id === S.profile.id);
      if (p) S.profile = ensureState(p); else { S.profile = null; S.view = "profiles"; }
    }
  }

  // ------------------------------------------------------------------ Render-Weiche
  function render() {
    if (S.view === "profiles") return renderProfiles();
    if (S.view === "home") return renderHome();
    if (S.view === "game") return renderGame();
    if (S.view === "result") return renderResult();
    if (S.view === "cats") return renderCats();
    if (S.view === "shop") return renderShop();
    if (S.view === "room") return renderRoom();
    if (Hof.views.includes(S.view)) return Hof.render();
    if (S.view === "parent") return renderParent();
  }

  function topbar() {
    const s = st();
    return `<header class="topbar">
      <button class="who" data-act="nav" data-v="cats">${catSVG(favCat().def, { cls: "cat-xs" })}<span>${esc(S.profile.name)}</span></button>
      <div class="pills">
        <span class="pill fish" title="Fischlein">🐟 <b>${s.fish}</b></span>
        <span class="pill streak" title="Tage hintereinander">🔥 <b>${curStreak()}</b></span>
        <button class="pill icon" data-act="mute" aria-label="Ton">${S.muted ? "🔇" : "🔊"}</button>
      </div></header>`;
  }
  function bottomnav(active) {
    const items = [["home", "🏠", "Üben"], ["cats", "🐱", "Kätzchen"], ["room", "🛋️", "Zimmer"], ["shop", "🧺", "Laden"], ["parent", "🔒", "Eltern"]];
    return `<nav class="bottomnav">${items.map(([v, i, l]) => `<button class="${active === v ? "on" : ""}" data-act="nav" data-v="${v}"><span>${i}</span>${l}</button>`).join("")}</nav>`;
  }

  // ------------------------------------------------------------------ Begrüßung (ein Kind: Kalea)
  const CHILD_NAME = "Kalea";
  function renderProfiles() {
    const starters = ["mimi", "luna", "felix"];
    $app.innerHTML = `<div class="screen profiles">
      <div class="brand">${catSVG(CATS[0], { mood: "joy", cls: "cat-lg bob" })}<h1>Hallo ${CHILD_NAME}! 👋</h1><p>Willkommen bei Mathe-Kätzchen</p></div>
      <h2 class="sec center">Such dir dein erstes Kätzchen aus:</h2>
      <div class="starter">${starters.map((id, i) => `<button class="starter-cat ${i === 0 ? "on" : ""}" data-act="starter" data-id="${id}">${catSVG(id, { cls: "cat-md" })}<span>${Cats.byId(id).name}</span></button>`).join("")}</div>
      <div class="row"><button class="btn big" data-act="createprofile">Los geht's! 🐾</button></div></div>`;
  }

  async function createProfile() {
    const name = CHILD_NAME;
    const starter = document.querySelector(".starter-cat.on")?.dataset.id || "mimi";
    const p = ensureState(await api("/api/profiles", { json: { name } }));
    p.state.cats = [newCat(starter)]; p.state.fav = starter;
    S.profile = p;
    await api(`/api/profiles/${p.id}/state`, { json: { state: p.state } });
    store("mk_profile", String(p.id));
    hideOverlay();
    await refreshBoot();
    S.view = "home"; render();
    setTimeout(() => speak(`Hallo ${name}! Ich bin ${Cats.byId(starter).name}. Rechne mit mir, dann bekommen wir Fischlein!`), 300);
  }

  // ------------------------------------------------------------------ Startseite
  function greeting() {
    const s = st(), n = S.profile.name, goal = S.boot.settings.daily_goal, done = S.profile.today_correct;
    const fcat = favCat().cat;
    if (fcat) {
      const nd = needs(fcat), nm = Cats.byId(fcat.id).name;
      if (nd.state === "exhausted") return `${nm} ist ganz erschöpft vor Hunger… Bitte füttern! 🍽️`;
      if (nd.hunger >= 1) return `Miau, ${n}! Ich habe Hunger! 🍽️ ${s.food ? "Fütterst du mich?" : "Verdienen wir uns Fischlein für Futter?"}`;
      if (fcat.hearts <= 1) return `Ich bin traurig… Rechnest du eine Runde mit mir? Das macht mich froh! ❤️`;
      if (nd.messy) return `Mein Fell ist ganz zerzaust – bürstest du mich? 🪮`;
    }
    const ev = currentEvent();
    if (ev && Math.random() < 0.5) return ev.greeting;
    if (done >= goal) return `Juhu, ${n}! Tagesziel geschafft! ⭐ Du bist ein Mathe-Profi!`;
    if (done === 0) return pick([`Hallo ${n}! Ich bin noch ganz müde… Rechnest du mit mir?`, `Miau, ${n}! Hast du heute schon geübt?`, `Hallo ${n}! Mein Bauch knurrt – verdienen wir uns Fischlein?`]);
    if (s.fish >= basketPrice() && commonLeft() > 0) return `Du hast ${s.fish} Fischlein! Schau mal in den Laden – ein Kätzchen wartet! 🧺`;
    return pick([`Super, schon ${done} richtig heute! Noch ${goal - done} bis zum Tagesziel.`, `Weiter so, ${n}! Du schaffst das!`]);
  }

  function renderHome() {
    applyDecay(); checkDailyGift(); checkWorlds();
    const s = st(), set = S.boot.settings, goal = set.daily_goal, done = Math.min(S.profile.today_correct, goal);
    const fc = favCat();
    const mood = S.profile.today_correct === 0 ? "sleep" : (S.profile.today_correct >= goal ? "joy" : "happy");
    const packs = S.boot.packs.filter((p) => p.source !== "eigen");
    const own = S.boot.packs.filter((p) => p.source === "eigen");
    const mods = GEN.MODULES.filter((m) => set.modules.includes(m.key));
    $app.innerHTML = `${topbar()}<main class="screen home">
      <section class="hero">
        <div class="hero-cat" data-act="petfav">${fc.cat ? catImg(fc.cat, { cls: "cat-lg " + (needs(fc.cat).state === "exhausted" ? "" : "bob") }) : catSVG(fc.def, { mood, cls: "cat-lg" })}</div>
        <div class="bubble">${esc(greeting())}</div>
      </section>
      <section class="goal">
        <div class="goal-label"><span>Tagesziel</span><b>${done} / ${goal} 🐾</b></div>
        <div class="goal-bar"><i style="width:${Math.round(done / goal * 100)}%"></i></div>
      </section>
      ${(() => { const ev = currentEvent(); return ev ? `<section class="event-banner">${ev.emoji} <b>${ev.name}</b> – im Laden gibt es jetzt besondere Sachen!</section>` : ""; })()}
      ${careCard()}
      ${giftBanner()}
      ${showOpen() ? `<button class="show-banner" data-act="showopen"><span>🎪</span><span><b>Diese Woche ist Katzen-Show!</b><small>Mach ein Kätzchen schick und rechne dich aufs Siegerpodest</small></span></button>` : ""}
      ${packs.length ? `<h2 class="sec">📚 Von der Schule &amp; neu für dich</h2><div class="packs">${packs.map((p) => `
        <button class="pack-card" data-act="packmenu" data-id="${p.id}"><span class="pe">${esc(p.emoji || "⭐")}</span>
          <span class="pt">${esc(p.title)}</span><span class="tag ${p.source}">${p.source === "lernzettel" ? "Lernzettel" : "KI ✨"}</span>${packStatLine(p.id)}</button>`).join("")}</div>` : ""}
      ${own.length ? `<h2 class="sec">✏️ Meine Übungen</h2><div class="packs">${own.map((p) => `
        <button class="pack-card own" data-act="packmenu" data-id="${p.id}"><span class="pe">${esc(p.emoji || "✏️")}</span>
          <span class="pt">${esc(p.title)}</span><span class="tag eigen">${p.count} Aufgaben</span>${packStatLine(p.id)}</button>`).join("")}</div>` : ""}
      ${werkstattHTML()}
      ${Hof.homeCard()}
      <h2 class="sec">🎯 Üben</h2>
      <div class="modules">
        <button class="mod-card mix" data-act="pickmix"><span class="me">🌈</span><span class="mn">Bunte Mischung</span><span class="ml">von allem etwas</span></button>
        ${mods.map((m) => `<button class="mod-card" style="--c:${m.color}" data-act="pickmod" data-key="${m.key}">
          <span class="me">${m.emoji}</span><span class="mn">${m.name}</span><span class="ml">${"🐾".repeat(moduleLevel(m.key))}<span class="dim">${"🐾".repeat(3 - moduleLevel(m.key))}</span></span></button>`).join("")}
      </div></main>${bottomnav("home")}`;
    showWorldNews();
  }

  // ------------------------------------------------------------------ Übungen: Statistik, Test-Modus
  const GRADE_NAMES = { 1: "Sehr gut", 2: "Gut", 3: "Befriedigend", 4: "Genügend", 5: "Noch üben 💪" };
  const GRADE_BONUS = { 1: 6, 2: 4, 3: 2, 4: 1, 5: 0 };
  const gradeOf = (c, n) => { const p = n ? c / n : 0; return p >= 0.9 ? 1 : p >= 0.8 ? 2 : p >= 0.65 ? 3 : p >= 0.5 ? 4 : 5; };
  function pstat(id, state) {
    const s = state || st(); s.packStats = s.packStats || {};
    return s.packStats[id] || (s.packStats[id] = { plays: 0, tests: 0, best: null, bestTest: null, history: [], tasks: {} });
  }
  function packStatLine(id) {
    const ps = (st().packStats || {})[id];
    if (!ps || (!ps.plays && !ps.tests)) return `<span class="pstat muted">noch nicht geübt</span>`;
    const parts = [];
    if (ps.plays) parts.push(`${ps.plays}× geübt${ps.best ? ` · Bestwert ${ps.best.c}/${ps.best.n}` : ""}`);
    if (ps.bestTest) parts.push(`📝 beste Note ${ps.bestTest.grade}`);
    return `<span class="pstat">${parts.join("<br>")}</span>`;
  }
  function packMenu(id) {
    const p = S.boot.packs.find((x) => x.id === id);
    if (!p) return;
    const n = p.source === "eigen" ? p.count : Math.min(p.count, S.boot.settings.session_len || 10);
    showOverlay(`<h2>${esc(p.emoji || "⭐")} ${esc(p.title)}</h2>
      <p class="muted">${n} Aufgaben pro Runde</p>
      ${packStatLine(id).replace('class="pstat', 'class="pstat big-stat')}
      <div class="levels">
        <button class="lvl lvl1" data-act="packplay" data-id="${id}" data-test="0"><span class="lv-paws">🎯</span>
          <span class="lv-txt"><b>Üben</b><small>mit Tipps und zweitem Versuch</small></span>
          <span class="lv-fish">${PACK_FISH} 🐟<small>pro Aufgabe</small></span></button>
        <button class="lvl lvl3" data-act="packplay" data-id="${id}" data-test="1"><span class="lv-paws">📝</span>
          <span class="lv-txt"><b>Test-Modus</b><small>wie bei der Schularbeit: keine Tipps, nur ein Versuch, am Ende gibt's eine Note</small></span>
          <span class="lv-fish">${PACK_FISH} 🐟<small>+ Noten-Bonus</small></span></button>
      </div>
      <button class="btn ghost" data-act="close">Zurück</button>`);
  }

  // ------------------------------------------------------------------ Fehler-Werkstatt
  function werkstattHTML() {
    const s = st(), open = s.retry.length;
    if (!open && !s.fixed_total) return "";
    if (!open) return `<h2 class="sec">🔧 Fehler-Werkstatt</h2><div class="fix-card done"><span class="fe">✨</span>
      <span><b>Alles ausgebessert!</b><br><span class="muted">Schon ${s.fixed_total} Fehler repariert. Super, Detektiv!</span></span></div>`;
    return `<h2 class="sec">🔧 Fehler-Werkstatt</h2>
      <button class="fix-card" data-act="playretry"><span class="fe">🔍</span>
        <span class="ft"><b>${open} ${open === 1 ? "Aufgabe wartet" : "Aufgaben warten"} aufs Ausbessern</b>
        <span>Jede reparierte Aufgabe bringt <b>${FIX_FISH} 🐟</b>${s.fixed_total ? ` · schon ${s.fixed_total} repariert` : ""}</span></span>
        <span class="badge-n">${open}</span></button>`;
  }

  // ------------------------------------------------------------------ Spiel
  function startGame(mode) {
    const n = S.boot.settings.session_len || 10;
    let tasks = [];
    if (mode.kind === "module") tasks = GEN.makeSession([mode.key], mode.level || moduleLevel(mode.key), n);
    else if (mode.kind === "mix") {
      const keys = S.boot.settings.modules.length ? S.boot.settings.modules : GEN.MODULES.map((m) => m.key);
      tasks = GEN.makeSession(keys, mode.level || 1, mode.n || n);
    } else if (mode.kind === "pack") {
      const p = mode.pack;
      tasks = GEN.shuffle(p.tasks).slice(0, p.source === "eigen" ? 200 : n).map((t) => Object.assign({}, t, { module: t.skill || "sonstiges", pack: p.id }));
    } else if (mode.kind === "retry") {
      tasks = GEN.shuffle(st().retry).slice(0, n).map((t) => Object.assign({}, t, { fromRetry: true }));
    }
    if (!tasks.length) { toast("Keine Aufgaben gefunden."); return; }
    const sNow = st();
    const boost = !mode.trial && !mode.test && sNow.boost > 0;
    if (!mode.trial && !mode.test && tasks.length >= 4 && Math.random() < 0.45) {
      const gi = Math.floor(Math.random() * tasks.length); tasks[gi] = Object.assign({}, tasks[gi], { golden: true });
    }
    S.game = { boost, mode, tasks, idx: 0, tries: 0, input: "", results: [], fish: 0, combo: 0, locked: false, wrongChoices: [], feedback: null, mood: "happy", fixed: 0, testLog: [] };
    S.view = "game"; render();
    if (S.boot.settings.tts_auto) setTimeout(() => speak(speakable(tasks[0])), 350);
  }

  function gameVisual(t) {
    if (t.type === "clock" && t.clock) return `<div class="visual">${V.clockSVG(t.clock.h, t.clock.m)}</div>`;
    if (t.money && t.money.length) return `<div class="visual">${V.moneyHTML(t.money)}</div>`;
    if (t.type === "numberline" && t.numberline) return `<div class="visual">${V.numberlineSVG(t.numberline.min, t.numberline.max, t.numberline.marker)}</div>`;
    if (t.type === "blocks" && t.blocks) return `<div class="visual">${V.blocksSVG(t.blocks.tens, t.blocks.ones)}</div>`;
    const v = t.visual;
    if (v && v.kind === "dots") return `<div class="visual">${V.dotsSVG(v.rows, v.cols)}</div>`;
    if (v && v.kind === "ruler") return `<div class="visual">${V.rulerSVG(v.len, v.max, v.item)}</div>`;
    if (v && v.kind === "shape") return `<div class="visual">${V.shapeSVG(v.name)}</div>`;
    if (v && v.kind === "body") return `<div class="visual">${V.bodySVG(v.name)}</div>`;
    if (v && v.kind === "sym") return `<div class="visual">${V.symSVG(v.sym, v.k || 0)}</div>`;
    if (v && v.kind === "weights") return `<div class="visual">${V.weightsHTML(v.values)}</div>`;
    if (v && v.kind === "liters") return `<div class="visual">${V.litersHTML(v.n)}</div>`;
    if (v && v.kind === "row") return `<div class="visual">${V.rowHTML(v.n, v.mark)}</div>`;
    if (v && v.kind === "crypto") return `<div class="visual">${V.cryptoHTML(v.lines)}</div>`;
    if (v && v.kind === "tri") return `<div class="visual">${V.triDotsSVG(v.n)}</div>`;
    return "";
  }

  // ------------------------------------------------------------------ Figuren (Dreieck, Mauer, Haus, Familie, Tabelle, Päckchen)
  function figState(g, t) {
    if (!g.fig || g.fig.idx !== g.idx) {
      const bl = Figures.blanks(t.figure);
      g.fig = { idx: g.idx, inputs: t.figure.cells.map((c) => (c.given ? String(c.v) : "")), active: bl[0] ?? null, wrong: [], solved: false, reveal: false, fresh: true };
    }
    return g.fig;
  }
  const figFilled = (t, fs) => Figures.blanks(t.figure).every((i) => fs.inputs[i] !== "");
  const figGiven = (t, fs) => Figures.blanks(t.figure).map((i) => fs.inputs[i] || "_").join(",");
  function figKey(k) {
    const g = S.game; if (!g || g.locked) return;
    const t = g.tasks[g.idx]; if (t.type !== "figure") return;
    const fs = figState(g, t), bl = Figures.blanks(t.figure);
    if (k === "ok") { if (figFilled(t, fs)) submit(figGiven(t, fs)); return; }
    if (k === "next") {
      const order = bl.filter((i) => i !== fs.active);
      const after = bl.filter((i) => i > (fs.active ?? -1));
      fs.active = (after.find((i) => fs.inputs[i] === "") ?? bl.find((i) => fs.inputs[i] === "") ?? after[0] ?? order[0] ?? fs.active);
      fs.fresh = true;
    } else if (fs.active !== null && fs.active !== undefined) {
      // neu angetipptes Feld: die erste Ziffer ersetzt den alten Wert
      const cur = fs.fresh && k !== "del" ? "" : fs.inputs[fs.active] || "";
      fs.fresh = false;
      if (k === "del") fs.inputs[fs.active] = cur.slice(0, -1);
      else if (cur.length < 3) fs.inputs[fs.active] = (cur === "0" ? "" : cur) + k;
      fs.wrong = fs.wrong.filter((i) => i !== fs.active);
    }
    sfx.tap(); render();
  }

  const usesKeypad = (t) => !(t.type === "compare" || t.type === "clock" || t.type === "choice" || (t.choices && t.choices.length >= 2));

  function exprHTML(t, g) {
    const box = `<span class="gap ${g.input ? "filled" : ""}">${usesKeypad(t) ? esc(g.input || "") : (g.feedback === "ok" ? esc(t.answer) : "?")}</span>`;
    if (t.expr) {
      if (t.expr.includes("?")) return `<div class="expr">${t.expr.split("?").map(esc).join(box)}</div>`;
      return `<div class="expr">${esc(t.expr)} ${usesKeypad(t) ? box : ""}</div>`;
    }
    if (usesKeypad(t)) return `<div class="expr answer-only">${box}${t.unit ? `<span class="unit">${esc(t.unit)}</span>` : ""}</div>`;
    return "";
  }

  function renderGame() {
    const g = S.game, t = g.tasks[g.idx], total = g.tasks.length;
    const fc = favCat();
    const paws = g.tasks.map((_, i) => `<i class="${i < g.idx ? (g.mode.test ? "done" : g.results[i] && g.results[i].first_try ? "ok" : "meh") : i === g.idx ? "now" : ""}"></i>`).join("");
    let answer = "";
    const isFig = t.type === "figure", fs = isFig ? figState(g, t) : null;
    if (isFig) {
      answer = `<div class="keypad fig-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-act="fkey" data-k="${d}">${d}</button>`).join("")}
        <button class="del" data-act="fkey" data-k="del" aria-label="Löschen">⌫</button><button data-act="fkey" data-k="0">0</button>
        <button class="next" data-act="fkey" data-k="next" aria-label="Nächstes Feld">➜</button></div>
        <button class="btn big fig-check" data-act="fkey" data-k="ok" ${figFilled(t, fs) && !g.locked ? "" : "disabled"}>✔ Prüfen</button>`;
    } else if (usesKeypad(t)) {
      answer = `<div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-act="key" data-k="${d}">${d}</button>`).join("")}
        <button class="del" data-act="key" data-k="del" aria-label="Löschen">⌫</button><button data-act="key" data-k="0">0</button>
        ${t.decimal ? `<button class="comma" data-act="key" data-k=",">,</button></div><button class="btn big fig-check" data-act="key" data-k="ok" ${g.input ? "" : "disabled"}>✔ Fertig</button>`
          : `<button class="ok" data-act="key" data-k="ok" ${g.input ? "" : "disabled"}>✔</button></div>`}`;
    } else {
      const choices = t.type === "compare" ? ["<", "=", ">"] : t.choices;
      const label = { "<": "kleiner", ">": "größer", "=": "gleich" };
      answer = `<div class="choices ${t.type === "compare" ? "cmp" : ""} n${choices.length}">${choices.map((c) => `<button data-act="choice" data-c="${esc(c)}"
        class="${g.wrongChoices.includes(c) ? "wrong" : ""} ${g.feedback === "ok" && c === t.answer ? "right" : ""}" ${g.wrongChoices.includes(c) || g.locked ? "disabled" : ""}>
        <b>${esc(c)}</b>${t.type === "compare" ? `<small>${label[c]}</small>` : ""}</button>`).join("")}</div>`;
    }
    const solution = g.feedback === "solution" ? `<div class="solution">${isFig ? "<div>So ist es richtig – schau dir die Zahlen oben an:</div>" : `<div>Richtig ist: <b>${esc(t.answer)}${t.unit && usesKeypad(t) ? " " + esc(t.unit) : ""}</b></div>`}
      ${t.explain ? `<div class="explain">${esc(t.explain)}</div>` : ""}<button class="btn big" data-act="next">Weiter ➜</button></div>` : "";
    $app.innerHTML = `<div class="screen game">
      <header class="game-top"><button class="x" data-act="quit" aria-label="Beenden">✕</button>
        <div class="paws">${paws}</div>${g.mode.test ? `<span class="pill test">📝 Test</span>` : `${g.boost ? `<span class="pill boost">🍀 ×2</span>` : ""}<span class="pill fish">🐟 +${g.fish}</span>`}</header>
      <div class="mascot"><div class="m-cat">${catSVG(fc.def, { mood: g.mood, acc: fc.acc, cls: "cat-sm " + (g.feedback === "ok" ? "jump" : "") })}</div>
        <div class="bubble small">${esc(g.bubble || (g.mode.test ? pick(["Test läuft – lies genau!", "Ganz in Ruhe rechnen.", "Du hast das geübt – los!"]) : t.fromRetry ? pick(["Die war letztes Mal knifflig – jetzt schaffst du's!", "Rechne ganz in Ruhe nach.", "Detektiv-Zeit! 🔍"]) : pick(["Du schaffst das!", "Los geht's!", "Ich glaub an dich!"])))}</div></div>
      <section class="task-card ${g.feedback === "ok" ? "ok" : ""} ${g.shake ? "shake" : ""} ${t.golden ? "golden" : ""}">
        ${t.golden ? `<div class="golden-badge">⭐ Goldene Aufgabe – dreifach Fischlein!</div>` : ""}
        <div class="prompt"><span>${esc(t.prompt)}</span><button class="say" data-act="say" aria-label="Vorlesen">🔊</button></div>
        ${t.fromRetry ? `<div class="lastwrong">🔧 Fehler-Werkstatt${t.lastWrong ? ` · letztes Mal: <s>${esc(t.lastWrong)}</s>` : ""}</div>` : ""}
        ${isFig ? Figures.html(t, fs) : gameVisual(t) + exprHTML(t, g)}
        ${g.feedback === "hint" && t.hint ? `<div class="hint">💡 ${esc(t.hint)}</div>` : ""}
      </section>
      ${solution || answer}
      <div class="count">Aufgabe ${g.idx + 1} von ${total}</div>
    </div>`;
    g.shake = false;
  }

  function normalize(x) { return String(x).trim().replace(",", ".").replace(/\s+/g, " ").toLowerCase(); }
  function isCorrect(t, given) {
    const a = normalize(t.answer), b = normalize(given);
    if (a === b) return true;
    const na = parseFloat(a), nb = parseFloat(b);
    return !isNaN(na) && !isNaN(nb) && /^-?[\d.]+$/.test(b) && Math.abs(na - nb) < 1e-9;
  }

  function submit(given) {
    const g = S.game, t = g.tasks[g.idx];
    if (g.locked) return;
    const isFig = t.type === "figure";
    const figWrong = isFig ? Figures.check(t.figure, figState(g, t).inputs) : null;
    const correct = isFig ? figWrong.length === 0 : isCorrect(t, given);
    if (g.mode.test) {
      const ok = correct;
      // Im Test wird nicht verraten, welche Felder stimmen
      g.locked = true; g.feedback = "saved"; g.mood = "happy";
      g.testLog.push({ t, given, ok });
      record(t, ok, ok, given);
      if (!ok) addRetry(t, given);
      g.bubble = pick(["Gespeichert ✓", "Weiter geht's!", "Gut – nächste!"]);
      sfx.tap(); render();
      setTimeout(() => nextTask(g), 650);
      return;
    }
    if (correct) {
      const first = g.tries === 0;
      if (isFig) { g.fig.solved = true; g.fig.wrong = []; }
      g.locked = true; g.feedback = "ok"; g.mood = "joy";
      g.combo = first ? g.combo + 1 : 0;
      let earned = first ? (t.fromRetry ? FIX_FISH : (g.mode.level ? LEVEL_FISH[g.mode.level] : PACK_FISH)) : 0;
      if (first && g.combo > 0 && g.combo % 5 === 0) { earned += 2; }
      if (first && isFig) earned *= 2;      // Figuren sind mehr Arbeit
      if (first && t.golden) earned *= 3;
      if (g.boost) earned *= 2;
      g.fish += earned;
      const comboHit = first && g.combo > 0 && g.combo % 5 === 0;
      g.bubble = first && t.golden ? `⭐ Goldene Aufgabe geschafft! +${earned} 🐟`
        : first && t.fromRetry ? pick(["Repariert! 🔧", "Fehler ausgebessert! 🎉", "Jetzt sitzt es!"]) + ` +${earned} 🐟`
        : comboHit ? `${g.combo} richtig hintereinander! +${earned} 🐟` : first ? pick(["Super!", "Richtig! 🎉", "Toll gemacht!", "Spitze!", "Miau, genau!", "Wow, richtig!"]) : "Jetzt stimmt's! Gut gemacht!";
      sfx.ok(); if (earned) setTimeout(sfx.coin, 250);
      record(t, true, first, given);
      render();
      if (earned) floatFish(earned);
      setTimeout(() => nextTask(g), first ? 1150 : 1400);
      return;
    }
    g.tries++; g.shake = true; g.combo = 0; sfx.bad();
    if (g.tries === 1) {
      g.feedback = "hint"; g.mood = "wow"; g.input = ""; g.firstWrong = given;
      if (isFig) { g.fig.wrong = figWrong; figWrong.forEach((i) => { g.fig.inputs[i] = ""; }); g.fig.active = figWrong[0]; g.fig.fresh = true; }
      addRetry(t, given);
      if (!usesKeypad(t)) g.wrongChoices.push(given);
      g.bubble = pick(["Fast! Versuch es nochmal.", "Hmm, schau nochmal genau.", "Nicht ganz – du schaffst das!"]);
      render();
      if (S.boot.settings.tts_auto && t.hint) speak(t.hint);
    } else {
      g.feedback = "solution"; g.mood = "happy"; g.locked = true;
      if (isFig) { g.fig.reveal = true; g.fig.wrong = []; }
      g.bubble = "Macht nichts! So geht's:";
      record(t, false, false, given);
      render();
    }
  }

  function floatFish(n) {
    const el = document.createElement("div");
    el.className = "float-fish"; el.textContent = `+${n} 🐟`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  function record(t, correct, first, given) {
    const g = S.game, s = st();
    g.results[g.idx] = { correct, first_try: first, module: t.module || t.skill };
    if (g.mode.trial) return;
    if (t.pack && !t.fromRetry) {
      const ps = pstat(t.pack), k = sig(t);
      const label = t.type === "figure" ? `${t.prompt} (${Figures.solutionText(t.figure)})` : t.type === "clock" ? `Uhr ${t.clock.h}:${String(t.clock.m).padStart(2, "0")}` : t.type === "money" ? `${t.prompt} (${t.answer} ${t.unit || ""})` : (t.expr || t.prompt);
      const ts = ps.tasks[k] || (ps.tasks[k] = { label, r: 0, w: 0 });
      if (first) ts.r++; else ts.w++;
    }
    if (correct) {
      s.total_correct++;
      S.profile.today_correct++;
      if (s.last_day !== today()) {
        s.streak = s.last_day === yesterday() ? s.streak + 1 : 1;
        s.last_day = today();
        s.best_streak = Math.max(s.best_streak, s.streak);
        saveState();
      }
      if (t.fromRetry && first) { s.retry = s.retry.filter((r) => sig(r) !== sig(t)); s.fixed_total++; g.fixed++; saveState(); }
    }
    api("/api/attempts", { json: { profile_id: S.profile.id, items: [{ module: t.module || t.skill, skill: t.pack ? "pack:" + t.pack : t.skill,
      correct, first_try: first, question: [t.prompt, t.expr].filter(Boolean).join(" "), answer: t.answer, given: g.firstWrong ?? given }] } }).catch(() => {});
  }

  const sig = (t) => [t.type, t.prompt, t.expr, t.answer, JSON.stringify(t.clock || t.money || t.numberline || t.blocks || t.figure || t.visual || "")].join("|");
  function addRetry(t, given) {
    const s = st();
    if (S.game && S.game.mode.trial) return;
    const clean = Object.assign({}, t, { lastWrong: given }); delete clean.fromRetry; delete clean.golden;
    const old = s.retry.find((r) => sig(r) === sig(clean));
    if (old) old.lastWrong = given; else s.retry.push(clean);
    if (s.retry.length > 40) s.retry.shift();
    saveState();
  }

  function nextTask(expected) {
    const g = S.game;
    if (!g || S.view !== "game" || (expected && expected !== g)) return;
    g.idx++; g.tries = 0; g.input = ""; g.locked = false; g.feedback = null; g.wrongChoices = []; g.mood = "happy"; g.bubble = null; g.firstWrong = null;
    if (g.idx >= g.tasks.length) return finishGame();
    render();
    if (S.boot.settings.tts_auto) speak(speakable(g.tasks[g.idx]));
  }

  function finishGame() {
    const g = S.game, s = st();
    if (g.mode.trial) { S.game = null; S.view = "parent"; toast("Probespiel beendet"); askPinAgain(); return; }
    if (g.mode.test) return finishTest();
    const n = g.results.length, firsts = g.results.filter((r) => r && r.first_try).length;
    const rate = n ? firsts / n : 0;
    const stars = rate >= 0.9 ? 3 : rate >= 0.7 ? 2 : 1;
    const bonus = [0, 1, 2, 3][stars] * (g.mode.level || (g.mode.kind === "retry" ? 1 : PACK_FISH));
    let goalBonus = 0, fixAllBonus = 0;
    if (g.mode.kind === "retry" && g.fixed > 0 && s.retry.length === 0) fixAllBonus = FIX_ALL_BONUS;
    if (S.profile.today_correct >= S.boot.settings.daily_goal && s.goal_day !== today()) { goalBonus = 5; s.goal_day = today(); }
    s.fish += g.fish + bonus + goalBonus + fixAllBonus;
    // Stufen anpassen (pro Modul)
    const levelMsgs = [];
    const byMod = {};
    g.results.forEach((r) => { if (!r) return; (byMod[r.module] = byMod[r.module] || []).push(r.first_try ? 1 : 0); });
    if (g.mode.kind === "module" || g.mode.kind === "mix") {
      const played = g.mode.level || 1;
      Object.entries(byMod).forEach(([k, arr]) => {
        const min = g.mode.kind === "module" ? 4 : 3;
        if (arr.length < min || !GEN.MODULES.find((m) => m.key === k)) return;
        const r = arr.reduce((a, b) => a + b, 0) / arr.length, rec = s.levels[k] || 1;
        if (r >= 0.9 && played >= rec && played < 3) { s.levels[k] = played + 1; levelMsgs.push(`${GEN.MODULES.find((m) => m.key === k).name}: Level ${played} geschafft! Probier mal Level ${played + 1} 🐾`); }
        else if (r < 0.5 && played <= rec && played > 1) s.levels[k] = played - 1;
      });
    }
    const joy = joyAfterRound(rate);
    // Tricks: das Trainings-Kätzchen bekommt jede gleich richtige Aufgabe als Trainingspunkt
    let trick = null, train = null;
    const tc = trainee();
    if (tc) {
      const before = tricksOf(tc).length;
      tc.tp = (tc.tp || 0) + firsts;
      const learned = tricksOf(tc);
      train = { cat: tc.id, plus: firsts };
      if (learned.length > before) trick = { cat: tc.id, trick: learned[learned.length - 1].id };
    }
    // Katzen-Show
    let show = null;
    if (g.mode.show) {
      const sc = s.cats.find((c) => c.id === g.mode.show) || favOwn();
      const scores = showScores(sc, rate), tot = scores.reduce((a, b) => a + b, 0);
      const place = tot >= 13 ? "gold" : tot >= 10 ? "silver" : tot >= 7 ? "bronze" : "ribbon";
      s.fish += PLACES[place].fish; s.showWeek = weekId();
      s.trophies.push({ w: weekId(), cat: sc.id, place, icon: PLACES[place].icon });
      if (place === "gold") s.showGold++;
      show = { cat: sc.id, scores, place };
    }
    if (g.mode.level === 3 && n >= 5 && firsts === n) s.perfectL3++;
    if (g.boost) s.boost = Math.max(0, (s.boost || 0) - 1);
    if (g.mode.kind === "pack" && stars === 3) s.packstars++;
    if (g.mode.kind === "pack") {
      const ps = pstat(g.mode.pack.id);
      ps.plays++;
      if (!ps.best || firsts / n > ps.best.c / ps.best.n) ps.best = { c: firsts, n };
      ps.history.push({ d: today(), m: "ueben", c: firsts, n }); if (ps.history.length > 30) ps.history.shift();
    }
    const giftsNew = roundGifts() + checkAchievements();
    const unlocked = checkUnlocks(true);
    saveState();
    S.result = { joy, giftsNew, stars, fish: g.fish, bonus, goalBonus, fixAllBonus, fixed: g.fixed, openLeft: s.retry.length, firsts, n, levelMsgs, unlocked, mode: g.mode, trick, train, show };
    S.game = null; S.view = "result"; render();
    sfx.fanfare(); confetti();
  }

  function finishTest() {
    const g = S.game, s = st();
    const n = g.testLog.length, c = g.testLog.filter((x) => x.ok).length, grade = gradeOf(c, n);
    const fish = c * PACK_FISH, gradeBonus = GRADE_BONUS[grade];
    let goalBonus = 0;
    if (S.profile.today_correct >= S.boot.settings.daily_goal && s.goal_day !== today()) { goalBonus = 5; s.goal_day = today(); }
    s.fish += fish + gradeBonus + goalBonus;
    const ps = pstat(g.mode.pack.id);
    const prev = ps.bestTest;
    ps.tests++;
    if (!prev || grade < prev.grade || (grade === prev.grade && c / n > prev.c / prev.n)) ps.bestTest = { c, n, grade };
    ps.history.push({ d: today(), m: "test", c, n, grade }); if (ps.history.length > 30) ps.history.shift();
    if (grade === 1) { s.packstars++; s.grade1++; }
    const joy = joyAfterRound(c / n);
    const giftsNew = roundGifts() + checkAchievements();
    const unlocked = checkUnlocks(true);
    saveState();
    S.result = { joy, giftsNew, test: true, c, n, grade, fish, gradeBonus, goalBonus, improved: !!prev && grade < prev.grade, prevGrade: prev && prev.grade,
      wrong: g.testLog.filter((x) => !x.ok), unlocked, mode: g.mode, levelMsgs: [] };
    S.game = null; S.view = "result"; render();
    if (grade <= 3) { sfx.fanfare(); confetti(); }
  }

  function renderTestResult() {
    const r = S.result, fc = favCat();
    const label = (t) => t.type === "clock" ? `🕒 ${t.clock.h}:${String(t.clock.m).padStart(2, "0")}` : t.type === "money" ? `💶 ${t.prompt}` : (t.expr || t.prompt);
    $app.innerHTML = `<div class="screen result">
      <div class="grade g${r.grade}"><small>Note</small><b>${r.grade}</b></div>
      <h1>${esc(GRADE_NAMES[r.grade])}${r.grade <= 2 ? " 🎉" : ""}</h1>
      <p class="big"><b>${r.c} von ${r.n} Punkten</b></p>
      ${r.improved ? `<div class="levelup">⬆️ Besser als beim letzten Bestwert (Note ${r.prevGrade})!</div>` : ""}
      ${catSVG(fc.def, { mood: r.grade <= 3 ? "joy" : "happy", acc: fc.acc, cls: "cat-md " + (r.grade <= 3 ? "jump" : "") })}
      <div class="loot"><span>🐟 +${r.fish}</span>${r.gradeBonus ? `<span>📝 Noten-Bonus +${r.gradeBonus}</span>` : ""}${r.goalBonus ? `<span>🎯 Tagesziel +${r.goalBonus}</span>` : ""}</div>
      ${r.joy ? `<div class="levelup joy">❤️ +${r.joy} für alle Kätzchen</div>` : ""}
      ${trainHTML(r)}
      ${careReminder()}
      ${giftButton(r)}
      ${r.wrong.length ? `<div class="review"><h3>Das schauen wir uns nochmal an:</h3>
        <ul>${r.wrong.map((x) => `<li><span>${esc(label(x.t))}</span><span>du: <s>${esc(x.given)}</s> · richtig: <b>${esc(x.t.answer)}${x.t.unit && !["clock"].includes(x.t.type) ? " " + esc(x.t.unit) : ""}</b></span></li>`).join("")}</ul>
        <p class="muted small">Diese Aufgaben liegen jetzt auch in der 🔧 Fehler-Werkstatt.</p></div>` : `<p class="big">Alles richtig – perfekt vorbereitet! 🌟</p>`}
      <div class="row wrap"><button class="btn ghost big" data-act="nav" data-v="home">Fertig</button>
        <button class="btn big" data-act="packplay" data-id="${r.mode.pack.id}" data-test="0">🎯 Üben</button>
        <button class="btn big" data-act="again">📝 Nochmal testen</button></div>
    </div>`;
    revealPending(r);
    if (r.trick) setTimeout(() => { performTrick(document.getElementById("trickcat"), r.trick.trick); }, 900);
  }

  function renderResult() {
    if (S.result.test) return renderTestResult();
    const r = S.result, fc = favCat();
    const msg = r.mode.kind === "retry" ? (r.fixed ? `${r.fixed} ${r.fixed === 1 ? "Fehler" : "Fehler"} repariert! 🔧` : "Weiter üben – das wird!")
      : r.stars === 3 ? "Fantastisch!" : r.stars === 2 ? "Sehr gut!" : "Gut gemacht – üben macht stark!";
    $app.innerHTML = `<div class="screen result">
      ${r.show ? showResultHTML(r) : `<div class="stars">${[1, 2, 3].map((i) => `<span class="${i <= r.stars ? "on" : ""}" style="animation-delay:${i * 0.25}s"><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill="currentColor" stroke="rgba(0,0,0,.12)" stroke-width="1" stroke-linejoin="round"/></svg></span>`).join("")}</div>
      <h1>${msg}</h1>
      ${catSVG(fc.def, { mood: "joy", acc: fc.acc, cls: "cat-lg jump" })}`}
      <p class="big">${r.firsts} von ${r.n} gleich richtig</p>
      ${r.mode.level ? `<p class="muted">Level ${r.mode.level} ${"🐾".repeat(r.mode.level)} · ${LEVEL_FISH[r.mode.level]} 🐟 pro Aufgabe</p>` : ""}
      <div class="loot"><span>🐟 +${r.fish}</span>${r.bonus ? `<span>⭐ Sterne-Bonus +${r.bonus}</span>` : ""}${r.goalBonus ? `<span>🎯 Tagesziel +${r.goalBonus}</span>` : ""}${r.fixAllBonus ? `<span>🧹 Werkstatt leer +${r.fixAllBonus}</span>` : ""}</div>
      ${r.joy ? `<div class="levelup joy">❤️ +${r.joy} für alle Kätzchen</div>` : ""}
      ${trainHTML(r)}
      ${careReminder()}
      ${r.mode.kind === "retry" && r.openLeft ? `<p class="muted">Noch ${r.openLeft} in der Fehler-Werkstatt.</p>` : ""}
      ${r.levelMsgs.map((m) => `<div class="levelup">⬆️ ${esc(m)}</div>`).join("")}
      ${giftButton(r)}
      ${st().fish >= basketPrice() && commonLeft() > 0 ? `<button class="btn big pulse" data-act="nav" data-v="shop">🧺 Kätzchen-Körbchen öffnen!</button>` : ""}
      <div class="row"><button class="btn ghost big" data-act="nav" data-v="home">Fertig</button>${(r.mode.kind === "retry" && !r.openLeft) || r.mode.show ? "" : `<button class="btn big" data-act="again">Nochmal 🔁</button>`}</div>
    </div>`;
    revealPending(r);
    if (r.trick) setTimeout(() => { performTrick(document.getElementById("trickcat"), r.trick.trick); }, 900);
  }

  function revealPending(r) {
    if (!r.unlocked || !r.unlocked.length) return;
    setTimeout(() => {
      if (S.result !== r || S.view !== "result" || !$overlay.classList.contains("hidden") || !r.unlocked.length) return;
      revealCat(r.unlocked.shift(), true);
    }, 900);
  }

  function confetti() {
    const box = document.createElement("div"); box.className = "confetti";
    const colors = ["#f472b6", "#fbbf24", "#34d399", "#60a5fa", "#a78bfa", "#fb923c"];
    for (let i = 0; i < 60; i++) {
      const p = document.createElement("i");
      p.style.left = Math.random() * 100 + "%"; p.style.background = pick(colors);
      p.style.animationDelay = Math.random() * 0.6 + "s"; p.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(p);
    }
    document.body.appendChild(box); setTimeout(() => box.remove(), 3200);
  }

  // ------------------------------------------------------------------ Kätzchen & Freischaltungen
  const owned = (id) => st().cats.some((c) => c.id === id);
  const commonLeft = () => adoptPool().length;

  function checkUnlocks(returnList) {
    const s = st(), out = [];
    CATS.filter((c) => c.rare && !owned(c.id)).forEach((c) => {
      const u = c.unlock;
      const ok = (u.type === "streak" && s.best_streak >= u.n) || (u.type === "total" && s.total_correct >= u.n) || (u.type === "packstar" && s.packstars >= u.n) || (u.type === "fixed" && s.fixed_total >= u.n);
      if (ok) { s.cats.push(newCat(c.id)); out.push(c.id); }
    });
    if (out.length && !returnList) { saveState(); setTimeout(() => revealCat(out[0], true), 600); }
    return out;
  }

  function renderCats() {
    checkWorlds();
    const s = st();
    const open = WORLDS.filter((w, i) => worldOpen(i));
    const tab = S.catTab && (S.catTab === "rare" || open.some((w) => w.id === S.catTab)) ? S.catTab : (curWorld() || open[open.length - 1]).id;
    const list = tab === "rare" ? CATS.filter((c) => c.rare) : worldCats(tab);
    const w = WORLDS.find((x) => x.id === tab);
    $app.innerHTML = `${topbar()}<main class="screen cats">
      <h1 class="title">Meine Kätzchen <small>${s.cats.length} / ${CATS.length}</small></h1>
      ${careCard()}
      <div class="world-tabs">${WORLDS.map((x, i) => {
        const have = worldCats(x.id).filter((c) => owned(c.id)).length, tot = worldCats(x.id).length;
        return worldOpen(i) ? `<button class="world-tab ${tab === x.id ? "on" : ""}" style="--wc:${x.color}" data-act="cattab" data-k="${x.id}"><span>${x.emoji}</span><b>${esc(x.name)}</b><small>${have === tot ? "✔ komplett" : `${have} / ${tot}`}</small></button>`
          : `<div class="world-tab locked"><span>🔒</span><b>???</b><small>Welt ${i + 1}</small></div>`;
      }).join("")}
        <button class="world-tab ${tab === "rare" ? "on" : ""}" style="--wc:#fef3c7" data-act="cattab" data-k="rare"><span>⭐</span><b>Seltene</b><small>${CATS.filter((c) => c.rare && owned(c.id)).length} / ${CATS.filter((c) => c.rare).length}</small></button></div>
      <div class="world-head" style="--wc:${w ? w.color : "#fef3c7"}">${w ? `${w.emoji} <b>${esc(w.name)}</b> – ${worldFull(w.id) ? "alle gesammelt! 🎉" : "sammle alle, dann öffnet sich eine neue Welt!"}` : "⭐ Seltene Kätzchen gibt es nur für besondere Leistungen."}</div>
      <div class="cat-grid">${list.map((c) => {
        const o = s.cats.find((x) => x.id === c.id);
        if (o) {
          const stg = stageOf(o);
          return `<button class="cat-tile ${s.fav === c.id ? "fav" : ""} ${c.rare ? "rare" : ""} st-${needs(o).state}" data-act="opencat" data-id="${c.id}">
          ${catImg(o, { cls: "cat-md" })}<span>${esc(c.name)}${s.fav === c.id ? " 💖" : ""}</span>
          <span class="tile-status">${statusIcon(o)} ${heartsHTML(o)}</span><span class="tile-stage">${stg.name}${stg.stars ? " " + "⭐".repeat(stg.stars) : ""}</span></button>`;
        }
        return `<div class="cat-tile locked ${c.rare ? "rare" : ""}">${catSVG(c, { silhouette: true, cls: "cat-md" })}
          <span>${c.rare ? "⭐ " + esc(c.unlock.text) : "🏆 Erfolg oder 🧺 Adoption"}</span></div>`;
      }).join("")}</div>
      ${showCard()}
      ${achievementsHTML()}</main>${bottomnav("cats")}`;
    showWorldNews();
  }

  function openCat(id) {
    const s = st(), o = s.cats.find((x) => x.id === id), c = Cats.byId(id);
    if (!o) return;
    o.acc = o.acc || {}; o.items = o.items || [];
    const n = needs(o), stg = stageOf(o);
    const wear = SLOTS.map((sl) => ({ sl, items: ACCESSORIES.filter((a) => a.slot === sl.id && o.items.includes(a.id)) })).filter((x) => x.items.length);
    const home = HOME_ITEMS.filter((h) => o.items.includes(h.id));
    showOverlay(`<div class="cat-detail">
      <div class="cat-scene">${hasItem(o, "tree") ? `<span class="scene-tree">${TREE_SVG}</span>` : ""}${hasItem(o, "hut") ? `<span class="scene-hut">${HUT_SVG}</span>` : ""}${hasItem(o, "bed") ? `<span class="scene-bed">${BED_SVG}</span>` : ""}
        <button class="pet trick-wrap" data-act="pet" data-id="${id}">${catImg(o, { cls: "cat-xl" })}</button></div>
      <h2>${esc(c.name)}${c.rare ? " ⭐" : ""}</h2>
      <p class="stage">${stg.name}${stg.stars ? " " + "⭐".repeat(stg.stars) : ""} · ${heartsHTML(o)}</p>
      <div class="grow-bar" title="Wachstum"><i style="width:${growPct(o)}%"></i></div>
      <p class="status">${statusLine(o)}</p>
      <div class="care-row">
        <button class="care ${n.fedToday ? "done" : n.hunger ? "need" : ""}" data-act="feed" data-id="${id}"><span>🍽️</span><small>${n.fedToday ? "satt" : "Füttern"}</small><em>🥫 ${s.food}</em></button>
        <button class="care ${n.fedToday ? "done" : ""}" data-act="sardine" data-id="${id}"><span>🐟</span><small>Sardinen</small><em>${s.sardines}</em></button>
        <button class="care ${n.brushedToday ? "done" : n.messy ? "need" : ""}" data-act="brush" data-id="${id}"><span>🪮</span><small>${hasItem(o, "brush") ? (n.brushedToday ? "gebürstet" : "Bürsten") : "keine Bürste"}</small></button>
        <button class="care" data-act="treat" data-id="${id}"><span>🍪</span><small>Leckerli</small><em>${s.treats}</em></button>
      </div>
      ${tricksHTML(o)}
      ${home.length ? `<p class="small muted">Gehört ${esc(c.name)}: ${home.map((h) => h.emoji + " " + h.name).join(" · ")}</p>` : ""}
      ${wear.length ? `<h3>Anziehen</h3>${wear.map(({ sl, items }) => `<div class="slot-row"><span class="slot-name">${sl.emoji} ${sl.name}</span>
        <div class="acc-row"><button class="acc ${!o.acc[sl.id] ? "on" : ""}" data-act="wear" data-id="${id}" data-slot="${sl.id}" data-acc="">✖️</button>
        ${items.map((a) => `<button class="acc ${o.acc[sl.id] === a.id ? "on" : ""}" data-act="wear" data-id="${id}" data-slot="${sl.id}" data-acc="${a.id}" title="${esc(a.name)}">${a.emoji}</button>`).join("")}</div></div>`).join("")}`
        : `<p class="muted small">Im Laden kannst du ${esc(c.name)} Mäntelchen, Hüte und noch viel mehr kaufen.</p>`}
      <div class="row"><button class="btn ghost" data-act="close">Zurück</button>
      ${s.fav === id ? `<span class="badge">💖 Liebling</span>` : `<button class="btn" data-act="setfav" data-id="${id}">💖 Mein Liebling</button>`}</div></div>`);
  }

  function pet(btn) {
    const id = btn.dataset.id, o = st().cats.find((x) => x.id === id);
    catTap(id);
    btn.innerHTML = catImg(o, { mood: "joy", cls: "cat-xl jump" });
    for (let i = 0; i < 5; i++) {
      const h = document.createElement("span"); h.className = "heart"; h.textContent = pick(["💖", "💕", "💗", "✨"]);
      h.style.left = 30 + Math.random() * 40 + "%"; h.style.animationDelay = i * 0.12 + "s";
      btn.appendChild(h); setTimeout(() => h.remove(), 1500);
    }
    clearTimeout(pet._t);
    pet._t = setTimeout(() => { if (btn.isConnected) btn.innerHTML = catImg(o, { cls: "cat-xl" }); }, 1400);
  }

  function revealCat(id, rare) {
    const c = Cats.byId(id);
    showOverlay(`<div class="reveal">
      <div class="basket">🧺</div>
      <div class="reveal-cat">${catSVG(c, { mood: "joy", cls: "cat-xl" })}</div>
      <h2>${rare ? "Seltenes Kätzchen! ⭐" : "Neues Kätzchen!"}</h2>
      <p class="big"><b>${esc(c.name)}</b> zieht bei dir ein!</p>
      <button class="btn big" data-act="close">Hallo ${esc(c.name)}! 👋</button></div>`, "reveal-sheet");
    setTimeout(() => { $overlay.querySelector(".reveal")?.classList.add("open"); sfx.fanfare(); confetti(); speak(`${c.name} zieht bei dir ein!`); }, 1100);
  }

  // ------------------------------------------------------------------ Kätzchen-Welten
  const worldOf = (c) => c.world || "home";
  const worldCats = (wid) => CATS.filter((c) => !c.rare && worldOf(c) === wid);
  const worldFull = (wid) => worldCats(wid).every((c) => owned(c.id));
  function worldOpen(i) { for (let k = 0; k < i; k++) if (!worldFull(WORLDS[k].id)) return false; return true; }
  function curWorld() { return WORLDS.find((w, i) => worldOpen(i) && !worldFull(w.id)) || null; }
  function adoptPool() { const w = curWorld(); return w ? worldCats(w.id).filter((c) => !owned(c.id)) : []; }
  const basketPrice = () => (curWorld() || WORLDS[WORLDS.length - 1]).price;
  function checkWorlds() {
    const s = st(); let n = 0;
    WORLDS.forEach((w) => {
      if (s.worldsDone.includes(w.id) || !worldFull(w.id)) return;
      s.worldsDone.push(w.id); s.worldNews.push(w.id); n++;
      const rwd = w.reward && R.ROOM_ITEMS.find((x) => x.id === w.reward);
      if (rwd && !s.room.owned.includes(rwd.id)) { s.room.owned.push(rwd.id); if (!s.room.placed[rwd.spot]) s.room.placed[rwd.spot] = rwd.id; }
      s.fish += 20;
    });
    if (n) saveState();
    return n;
  }
  function showWorldNews() {
    const s = st();
    if (!s.worldNews.length || !$overlay.classList.contains("hidden")) return;
    clearTimeout(showWorldNews._t);
    showWorldNews._t = setTimeout(() => {
      const s = st();
      if (!s.worldNews.length || !$overlay.classList.contains("hidden") || !["home", "cats", "room", "shop"].includes(S.view)) return;
      const wid = s.worldNews.shift(); saveState();
      const w = WORLDS.find((x) => x.id === wid), next = WORLDS[WORLDS.indexOf(w) + 1];
      const rw = R.ROOM_ITEMS.find((x) => x.id === w.reward);
      showOverlay(`<div class="reveal open world-news" style="--wc:${(next || w).color}">
        <div class="wn-emoji">${w.emoji}</div>
        <h2>Alle ${esc(w.name)}-Kätzchen gesammelt! 🎉</h2>
        <p>+20 🐟${rw ? ` und fürs Katzenzimmer: <b>${rw.emoji} ${esc(rw.name)}</b>` : ""}</p>
        ${next ? `<div class="wn-next"><span>${next.emoji}</span><p>Neue Welt entdeckt:<br><b>${esc(next.name)}</b></p></div>
          <div class="wn-cats">${worldCats(next.id).slice(0, 4).map((c) => catSVG(c, { silhouette: true, cls: "cat-sm" })).join("")}</div>
          <p class="muted">${worldCats(next.id).length} neue Kätzchen warten auf dich – durch Erfolge 🏆 oder Adoption 🧺.</p>`
          : `<p class="big">Du hast ALLE Kätzchen-Welten gesammelt! 👑</p>`}
        <div class="row">${rw ? `<button class="btn ghost big" data-act="nav" data-v="room">🛋️ Ins Zimmer</button>` : ""}<button class="btn big" data-act="close">${next ? "Los geht's! 🐾" : "Juhu! 🎉"}</button></div></div>`, "reveal-sheet");
      sfx.fanfare(); confetti(); speak(next ? `Neue Welt entdeckt: ${next.name}!` : "Du hast alle Kätzchen gesammelt!");
    }, 700);
  }

  // ------------------------------------------------------------------ Tricks
  function trainee() { const s = st(); return s.cats.find((c) => c.id === s.trainee) || favOwn(); }
  const tricksOf = (c) => TRICKS.filter((t) => (c.tp || 0) >= t.tp);
  const nextTrick = (c) => TRICKS.find((t) => (c.tp || 0) < t.tp) || null;
  function performTrick(el, id) {
    if (!el) return;
    TRICKS.forEach((t) => el.classList.remove("t-" + t.id));
    void el.offsetWidth;
    el.classList.add("t-" + id);
    clearTimeout(el._tt); el._tt = setTimeout(() => el.classList.remove("t-" + id), 1800);
  }
  function tricksHTML(o) {
    const s = st(), learned = tricksOf(o), nt = nextTrick(o), isT = trainee() && trainee().id === o.id, name = Cats.byId(o.id).name;
    return `<div class="tricks"><h3>🎓 Tricks <small>${learned.length} / ${TRICKS.length}</small></h3>
      ${learned.length ? `<div class="trick-row">${learned.map((t) => `<button class="trick-btn" data-act="trick" data-id="${o.id}" data-t="${t.id}"><span>${t.emoji}</span><small>${t.name}</small></button>`).join("")}</div>`
        : `<p class="small muted">${esc(name)} kann noch keine Tricks.</p>`}
      ${nt ? `<p class="small">Nächster Trick: <b>${nt.emoji} ${nt.name}</b></p><div class="grow-bar train-bar"><i style="width:${Math.round((o.tp || 0) / nt.tp * 100)}%"></i></div><p class="small muted">${o.tp || 0} / ${nt.tp} Trainingspunkte</p>`
        : `<p class="small">${esc(name)} kann schon alle Tricks! 🌟</p>`}
      ${isT ? `<p class="badge">🎓 Wird gerade trainiert – jede gleich richtige Aufgabe = 1 Trainingspunkt</p>`
        : `<button class="btn small" data-act="train" data-id="${o.id}">🎓 ${esc(name)} trainieren</button>`}</div>`;
  }
  function trainHTML(r) {
    if (!r.train) return "";
    const c = st().cats.find((x) => x.id === r.train.cat); if (!c) return "";
    const name = Cats.byId(c.id).name;
    if (r.trick) {
      const t = TRICKS.find((x) => x.id === r.trick.trick);
      return `<div class="trick-learned"><span class="trick-wrap" id="trickcat">${catImg(c, { cls: "cat-md", mood: "joy" })}</span>
        <div><b>🎓 ${esc(name)} hat einen neuen Trick gelernt:</b><p class="big">${t.emoji} ${t.name}!</p>
        <button class="btn small" data-act="trick" data-id="${c.id}" data-t="${t.id}" data-target="trickcat">Nochmal zeigen!</button></div></div>`;
    }
    if (!r.train.plus) return "";
    const nt = nextTrick(c);
    return `<div class="levelup train">🎓 ${esc(name)}: +${r.train.plus} ${r.train.plus === 1 ? "Trainingspunkt" : "Trainingspunkte"}${nt ? ` · ${nt.emoji} ${nt.name}: ${c.tp} / ${nt.tp}` : ""}</div>`;
  }

  // ------------------------------------------------------------------ Katzen-Show (einmal pro Woche)
  const weekId = () => { const m = now(); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return isoDay(m); };
  const showOpen = () => !!st().cats.length && st().showWeek !== weekId();
  const JUDGES = [{ e: "🦉", n: "Frau Eule", k: "Pflege" }, { e: "🐶", n: "Herr Bello", k: "Outfit & Tricks" }, { e: "🐰", n: "Hoppel", k: "Rechnen" }];
  const PLACES = { gold: { icon: "🥇", name: "Gold", fish: 30 }, silver: { icon: "🥈", name: "Silber", fish: 20 }, bronze: { icon: "🥉", name: "Bronze", fish: 12 }, ribbon: { icon: "🎀", name: "Schleife", fish: 6 } };
  function showScores(c, rate) {
    const n = needs(c), outfit = Math.min(4, Object.keys(c.acc || {}).length), tricks = tricksOf(c).length;
    const clamp = (x) => Math.max(1, Math.min(5, Math.round(x)));
    const care = clamp(c.hearts + (n.hunger ? -1 : 0) + (n.messy ? -1 : 0) + ((c.growth || 0) >= 25 ? 1 : 0));
    const trickStars = tricks >= 6 ? 5 : tricks >= 4 ? 4 : tricks >= 2 ? 3 : tricks >= 1 ? 2 : 1;
    const style = clamp(Math.ceil((outfit + 1 + trickStars) / 2));
    const math = rate >= 0.9 ? 5 : rate >= 0.75 ? 4 : rate >= 0.6 ? 3 : rate >= 0.4 ? 2 : 1;
    return [care, style, math];
  }
  function showCard() {
    const s = st(); if (!s.cats.length) return "";
    const open = showOpen(), last = s.trophies[s.trophies.length - 1];
    return `<section class="show-card ${open ? "open" : ""}"><span class="sc-e">🎪</span>
      <div><b>Katzen-Show</b><small>${open ? "Diese Woche ist Show! Mach dein Kätzchen schick und zeig, was ihr könnt." : `Nächste Show ab Montag.${last ? ` Zuletzt: ${last.icon} mit ${esc(Cats.byId(last.cat).name)}` : ""}`}</small>
      ${s.trophies.length ? `<small class="trophies">Pokale: ${s.trophies.slice(-12).map((t) => t.icon).join("")}</small>` : ""}</div>
      ${open ? `<button class="btn small" data-act="showopen">Mitmachen!</button>` : ""}</section>`;
  }
  function showDialog() {
    const s = st();
    if (!showOpen()) { toast("Die Show war diese Woche schon – die nächste gibt es ab Montag! 🎪", 3500); return; }
    const score = (c) => c.hearts + Object.keys(c.acc || {}).length + tricksOf(c).length;
    const cats = s.cats.slice().sort((a, b) => score(b) - score(a));
    showOverlay(`<h2>🎪 Katzen-Show</h2>
      <div class="jury">${JUDGES.map((j) => `<span><i>${j.e}</i><b>${j.n}</b><small>${j.k}</small></span>`).join("")}</div>
      <p class="small">Satt, gebürstet und glücklich? Schick angezogen? Tricks gelernt? Dann zeigt ihr bei <b>8 Rechenaufgaben</b> euren Auftritt!</p>
      <h3>Wer tritt auf?</h3>
      <div class="pick-cats">${cats.map((c) => `<button class="pick-cat" data-act="showstart" data-id="${c.id}">${catImg(c, { cls: "cat-sm" })}
        <span>${esc(Cats.byId(c.id).name)}</span><small>❤️${c.hearts} · 🎀${Object.keys(c.acc || {}).length} · 🎓${tricksOf(c).length}</small></button>`).join("")}</div>
      <button class="btn ghost" data-act="close">Später</button>`);
  }
  function showResultHTML(r) {
    const c = st().cats.find((x) => x.id === r.show.cat), P = PLACES[r.show.place], name = Cats.byId(r.show.cat).name;
    return `<div class="show-stage"><h1>🎪 Katzen-Show</h1>
      <div class="show-cat">${c ? catImg(c, { mood: "joy", cls: "cat-lg jump" }) : ""}<p><b>${esc(name)}</b> auf der Bühne</p></div>
      <div class="judges">${JUDGES.map((j, i) => `<div class="judge" style="animation-delay:${0.5 + i * 0.7}s"><span class="je">${j.e}</span><small>${j.n}</small>
        <b>${"⭐".repeat(r.show.scores[i])}<span class="dim">${"⭐".repeat(5 - r.show.scores[i])}</span></b><small class="muted">${j.k}</small></div>`).join("")}</div>
      <div class="medal" style="animation-delay:2.7s"><span>${P.icon}</span><b>${P.name}!</b><small>+${P.fish} 🐟 · Pokal fürs Zimmer</small></div></div>`;
  }

  // ------------------------------------------------------------------ Katzenzimmer
  const ROOM_POS = [{ l: 42, b: 3 }, { l: 9, b: 2 }, { l: 62, b: 5 }, { l: 25, b: 15 }, { l: 49, b: 19 }, { l: 71, b: 17 }, { l: 8, b: 18 }, { l: 77, b: 1 }];
  function roomCats() {
    const s = st(), has = (id) => s.cats.some((c) => c.id === id);
    S.roomPick = (S.roomPick || []).filter(has);
    if (!S.roomPick.length) S.roomPick = (has(s.fav) ? [s.fav] : []).concat(GEN.shuffle(s.cats.filter((c) => c.id !== s.fav).map((c) => c.id))).slice(0, 8);
    return S.roomPick.map((id) => s.cats.find((c) => c.id === id));
  }
  function renderRoom() {
    checkWorlds();
    const s = st(), d = now(), part = R.dayPart(d), p = s.room.placed, night = part === "night";
    const pos = ROOM_POS.map((x) => Object.assign({}, x));
    if (["sofa", "hay", "throne"].includes(p.left)) pos[6] = { l: 7, b: p.left === "throne" ? 34 : 27, seat: true };
    const hello = { morning: "Guten Morgen! ☀️", day: "Die Kätzchen spielen 🧶", evening: "Guten Abend! 🌇", night: "Psst… alle schlafen 🌙" }[part];
    $app.innerHTML = `${topbar()}<main class="screen room">
      <h1 class="title">Katzenzimmer <small>${hello}</small></h1>
      <div class="room-box">${R.roomSVG(s.room, s.trophies, d)}
        ${roomCats().map((c, i) => { const q = pos[i % pos.length];
          return `<button class="room-cat ${night || q.seat ? "" : "wander"}" style="left:${q.l}%;bottom:${q.b}%;z-index:${100 - Math.round(q.b)};animation-duration:${(6 + (i * 1.7) % 5).toFixed(1)}s;animation-delay:-${(i * 1.3).toFixed(1)}s" data-act="roomcat" data-id="${c.id}">
            <span class="trick-wrap">${catImg(c, night ? { cls: "cat-room", mood: "sleep" } : { cls: "cat-room" })}</span><i>${esc(Cats.byId(c.id).name)}</i></button>`; }).join("")}
      </div>
      <p class="small muted center">Tippe ein Kätzchen an – es zeigt dir einen Trick!</p>
      <div class="row room-actions">${s.cats.length > 8 ? `<button class="btn ghost small" data-act="roomshuffle">🔀 Andere Kätzchen</button>` : ""}<button class="btn small ${S.roomEdit ? "ghost" : ""}" data-act="roomedit">${S.roomEdit ? "✔ Fertig" : "🎨 Einrichten"}</button></div>
      ${S.roomEdit ? roomEditor() : ""}
      ${showCard()}
    </main>${bottomnav("room")}`;
    showWorldNews();
  }
  function roomEditor() {
    const s = st(), tab = S.roomTab || "left", cur = s.room.placed[tab];
    const items = R.ROOM_ITEMS.filter((x) => x.spot === tab && (!x.world || s.room.owned.includes(x.id)));
    const missingReward = R.ROOM_ITEMS.some((x) => x.spot === tab && x.world && !s.room.owned.includes(x.id));
    return `<section class="room-edit">
      <div class="chips">${R.SPOTS.map((sp) => `<button class="chip ${tab === sp.id ? "on" : ""}" data-act="roomtab" data-k="${sp.id}">${sp.emoji} ${sp.name}</button>`).join("")}</div>
      <div class="room-items">
        <button class="room-item ${!cur ? "on" : ""}" data-act="roomplace" data-spot="${tab}" data-id=""><span>${tab === "wall" || tab === "floor" ? "🏠" : "✖️"}</span><small>${tab === "wall" || tab === "floor" ? "Standard" : "Nichts"}</small></button>
        ${items.map((x) => { const has = s.room.owned.includes(x.id);
          return `<button class="room-item ${cur === x.id ? "on" : ""} ${has ? "" : "buy"}" data-act="${has ? "roomplace" : "roombuy"}" data-spot="${tab}" data-id="${x.id}" ${!has && s.fish < x.price ? "disabled" : ""}>
            <span>${x.emoji}</span><small>${esc(x.name)}</small>${has ? (x.world ? `<em>🏆</em>` : "") : `<em>${x.price} 🐟</em>`}</button>`; }).join("")}
      </div>
      ${missingReward ? `<p class="small muted">🏆 Hier gibt es noch etwas Besonderes – als Belohnung für eine vollständige Kätzchen-Welt.</p>` : ""}
    </section>`;
  }
  function roomBuy(id) {
    const s = st(), x = R.ROOM_ITEMS.find((i) => i.id === id);
    if (!x || x.world || s.room.owned.includes(id) || s.fish < x.price) return;
    s.fish -= x.price; s.room.owned.push(id); s.room.placed[x.spot] = id;
    sfx.coin(); saveState(); render(); confetti(); toast(`${x.emoji} ${x.name} steht jetzt im Katzenzimmer! 😻`, 3000);
  }
  function roomCatTap(el, id) {
    const c = st().cats.find((x) => x.id === id); if (!c) return;
    const name = Cats.byId(id).name;
    if (R.dayPart(now()) === "night") { meow(0.8); toast(`Psst… ${name} schläft 😴`); return; }
    const learned = tricksOf(c);
    performTrick(el.querySelector(".trick-wrap"), learned.length ? pick(learned).id : "jump");
    catTap(id);
    if (!learned.length) setTimeout(() => toast(`${name} kann noch keine Tricks – trainiere ${name} im Kätzchen-Menü 🎓`, 3200), 400);
  }

  // ------------------------------------------------------------------ Kätzchen-Leben (Tamagotchi)
  const FOOD = [
    { id: "food", name: "Futterdose", emoji: "🥫", price: 3, food: 1, desc: "1 Mahlzeit für 1 Kätzchen" },
    { id: "foodpack", name: "Vorratspaket", emoji: "📦", price: 13, food: 5, desc: "5 Futterdosen – 2 🐟 gespart" },
    { id: "foodsack", name: "Großer Futtersack", emoji: "🛍️", price: 30, food: 20, desc: "20 Futterdosen – 30 🐟 gespart" },
    { id: "treat", name: "Leckerli", emoji: "🍪", price: 2, treat: 1, desc: "+1 ❤️ für ein Kätzchen" },
    { id: "sardines", name: "Sardinen", emoji: "🐟", price: 5, sardine: 1, desc: "Festmahl: macht satt und +1 ❤️" },
  ];
  const HOME_ITEMS = [
    { id: "brush", name: "Bürste", emoji: "🪮", price: 10, desc: "Damit bürstest du dein Kätzchen (alle paar Tage)" },
    { id: "tree", name: "Kratzbaum", emoji: "🌳", price: 25, desc: "Spielen! Die Laune sinkt nur halb so schnell" },
    { id: "bed", name: "Schlafkörbchen", emoji: "🛏️", price: 20, desc: "Gut geschlafen wächst man doppelt so schnell" },
    { id: "hut", name: "Katzenhütte", emoji: "🏡", price: 25, desc: "Gemütliches Zuhause: jeden Montag +1 ❤️" },
  ];
  const TREE_SVG = `<svg viewBox="0 0 60 130" class="tree-svg"><rect x="26" y="18" width="9" height="100" fill="#d6b48a" stroke="#a16207"/>
    <rect x="6" y="114" width="48" height="12" rx="5" fill="#a78bfa"/><rect x="2" y="60" width="36" height="9" rx="4" fill="#a78bfa"/>
    <rect x="22" y="10" width="36" height="9" rx="4" fill="#a78bfa"/><path d="M50 19 L50 34" stroke="#9ca3af" stroke-width="1.5"/><circle cx="50" cy="38" r="5" fill="#f472b6"/></svg>`;
  const BED_SVG = `<svg viewBox="0 0 200 54" class="bed-svg"><ellipse cx="100" cy="32" rx="97" ry="20" fill="#b45309"/>
    <ellipse cx="100" cy="25" rx="85" ry="13" fill="#f9a8d4"/><path d="M6 30 Q100 66 194 30" stroke="#92400e" stroke-width="4" fill="none"/></svg>`;
  const HUT_SVG = `<svg viewBox="0 0 90 90" class="hut-svg"><polygon points="45,4 86,40 4,40" fill="#ef4444" stroke="#991b1b" stroke-width="2"/>
    <rect x="12" y="38" width="66" height="48" fill="#fde68a" stroke="#b45309" stroke-width="2"/><path d="M33 86 L33 64 Q45 50 57 64 L57 86 Z" fill="#7c2d12"/>
    <circle cx="62" cy="52" r="5" fill="#93c5fd" stroke="#1d4ed8"/><text x="45" y="34" text-anchor="middle" font-size="12">🐾</text></svg>`;
  const STAGES = [{ min: 0, name: "Baby", cls: "stage-baby" }, { min: 8, name: "Jungkatze", cls: "stage-young" }, { min: 25, name: "Große Katze", cls: "stage-big" }];

  const D = (iso) => { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, m - 1, d, 12); };
  function schoolDaysSince(iso) {                 // Schultage (Mo–Fr) nach iso bis heute
    if (!iso) return 0;
    const d = D(iso), end = D(today()); let n = 0, guard = 0;
    while (d < end && guard++ < 400) { d.setDate(d.getDate() + 1); const wd = d.getDay(); if (wd >= 1 && wd <= 5) n++; }
    return n;
  }
  const isWeekend = () => { const wd = now().getDay(); return wd === 0 || wd === 6; };
  const hasItem = (c, id) => !!c && (c.items || []).includes(id);
  function newCat(id) { return { id, acc: {}, items: [], fed: today(), brushed: today(), hearts: 3, growth: 0 }; }
  function needs(c) {
    const hunger = schoolDaysSince(c.fed), messy = schoolDaysSince(c.brushed) >= 3;
    let state = "ok";
    if (hunger >= 3) state = "exhausted"; else if (hunger >= 2 || c.hearts <= 1) state = "sad"; else if (hunger >= 1) state = "hungry";
    const mood = state === "exhausted" ? "sleep" : state === "sad" ? "sad" : state === "hungry" ? "wow" : c.hearts >= 4 ? "joy" : "happy";
    return { hunger, messy, state, mood, fedToday: c.fed === today(), brushedToday: c.brushed === today() };
  }
  function stageOf(c) {
    let x = STAGES[0];
    STAGES.forEach((t) => { if ((c.growth || 0) >= t.min) x = t; });
    const stars = c.growth >= 25 ? Math.min(3, Math.floor((c.growth - 25) / 25)) : 0;
    return Object.assign({ stars }, x);
  }
  function growPct(c) {
    const g = c.growth || 0;
    const [a, b] = g < 8 ? [0, 8] : g < 25 ? [8, 25] : [25 + 25 * Math.floor((g - 25) / 25), 50 + 25 * Math.floor((g - 25) / 25)];
    return Math.min(100, Math.round((g - a) / (b - a) * 100));
  }
  function catImg(c, opts) {
    const n = needs(c), stg = stageOf(c);
    return catSVG(c.id, Object.assign({ acc: c.acc, mood: n.mood, messy: n.messy }, opts, { cls: `${(opts && opts.cls) || ""} ${stg.cls}` }));
  }
  const heartsHTML = (c) => `<span class="hearts">${"❤️".repeat(c.hearts)}${"🤍".repeat(Math.max(0, 5 - c.hearts))}</span>`;
  function statusLine(c) {
    const n = needs(c);
    if (n.state === "exhausted") return "💤 ganz erschöpft – braucht dringend Futter!";
    if (n.state === "sad") return n.hunger >= 2 ? "😢 sehr hungrig und traurig" : "😢 traurig – rechne eine Runde mit mir!";
    if (n.state === "hungry") return "🍽️ hungrig";
    if (n.messy) return "🪮 Fell ganz zerzaust";
    return c.hearts >= 4 ? "😻 überglücklich" : "😺 zufrieden";
  }
  function statusIcon(c) { const n = needs(c); return n.state === "exhausted" ? "💤" : n.state === "sad" ? "😢" : n.state === "hungry" ? "🍽️" : n.messy ? "🪮" : "😺"; }

  // Laune: an Schultagen ohne gerechnete Runde -1 ❤️ (Kratzbaum: nur jeden 2. Tag)
  function applyDecay() {
    const s = st();
    if (!s.joyCheck) { s.joyCheck = today(); return; }
    const d = D(s.joyCheck), end = D(yesterday()); let changed = false, guard = 0;
    while (d < end && guard++ < 400) {
      d.setDate(d.getDate() + 1);
      const iso = isoDay(d), wd = d.getDay();
      if (wd >= 1 && wd <= 5 && !s.playDays.includes(iso)) {
        s.cats.forEach((c) => { if (hasItem(c, "tree") && (c.treeSkip = !c.treeSkip)) return; c.hearts = Math.max(0, c.hearts - 1); });
      }
      changed = true;
    }
    if (changed) { s.joyCheck = yesterday(); saveState(); }
    const mon = now(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7)); const monIso = isoDay(mon);
    if (s.hutWeek !== monIso) {
      s.hutWeek = monIso;
      const cats = s.cats.filter((c) => hasItem(c, "hut"));
      cats.forEach((c) => { c.hearts = Math.min(5, c.hearts + 1); });
      saveState();
      if (cats.length) setTimeout(() => toast(`🏡 Neue Woche! ${cats.length === 1 ? Cats.byId(cats[0].id).name + " fühlt" : cats.length + " Kätzchen fühlen"} sich in der Hütte pudelwohl: +1 ❤️`, 3500), 800);
    }
  }
  function joyAfterRound(rate) {
    const s = st(), plus = rate >= 0.9 ? 2 : 1;
    s.cats.forEach((c) => { c.hearts = Math.min(5, (c.hearts || 0) + plus); });
    if (!s.playDays.includes(today())) { s.playDays.push(today()); if (s.playDays.length > 120) s.playDays.shift(); }
    return plus;
  }
  function careCheck() {
    const s = st();
    if (isWeekend() || s.careLast === today() || !s.cats.length || !s.cats.every((c) => c.fed === today())) return;
    s.careStreak = s.careLast && schoolDaysSince(s.careLast) <= 1 ? s.careStreak + 1 : 1;
    s.careLast = today();
    if (s.careStreak >= 5) { s.careWeeks++; s.careStreak = 0; }
  }
  function feedCat(id, quiet, sardine) {
    const s = st(), c = s.cats.find((x) => x.id === id); if (!c) return false;
    const n = needs(c), name = Cats.byId(id).name;
    if (n.fedToday) { if (!quiet) toast(`${name} ist schon satt 😊`); return false; }
    if (sardine) {
      if (s.sardines < 1) { if (!quiet) toast("Keine Sardinen mehr – im Laden gibt es welche 🐟"); return false; }
      s.sardines--; c.hearts = Math.min(5, c.hearts + 1);
    } else {
      if (s.food < 1) { if (!quiet) toast("Kein Futter mehr – im Laden gibt es Futterdosen 🥫"); return false; }
      s.food--;
    }
    c.fed = today();
    const before = stageOf(c);
    if (c.hearts >= 3 && !n.messy && c.lastGrow !== today()) { c.growth = (c.growth || 0) + 1 + (hasItem(c, "bed") ? 1 : 0); c.lastGrow = today(); }
    const after = stageOf(c);
    careCheck(); saveState();
    if (before.name !== after.name || before.stars !== after.stars) celebrateGrowth(c);
    else if (!quiet) { meow(1.15); toast(sardine ? `🐟 Ein Festmahl für ${name}! +1 ❤️` : `🍽️ ${name}: Mmmh, lecker! Danke!`); setTimeout(() => speak(sardine ? "Sardinen! Mein Lieblingsessen!" : "Mmmh, lecker! Danke!"), 600); }
    return true;
  }
  function feedAll() {
    const s = st(); let fed = 0;
    for (const c of s.cats) {
      if (needs(c).hunger < 1) continue;
      if ((s.food > 0 && feedCat(c.id, true)) || (s.sardines > 0 && feedCat(c.id, true, true))) fed++;
    }
    if (!fed) { toast(s.food + s.sardines < 1 ? "Kein Futter mehr – im Laden gibt es Futterdosen 🥫" : "Alle Kätzchen sind satt 😊"); return; }
    meow(1.1); toast(`🍽️ ${fed} ${fed === 1 ? "Kätzchen" : "Kätzchen"} gefüttert – mmmh, lecker!`); setTimeout(() => speak("Mmmh, lecker! Danke!"), 600);
    checkAchievements(); render();
  }
  function brushCat(id) {
    const s = st(), c = s.cats.find((x) => x.id === id); if (!c) return;
    const name = Cats.byId(id).name;
    if (!hasItem(c, "brush")) { toast(`${name} braucht zuerst eine eigene Bürste 🪮 – die gibt es im Laden.`, 3500); return; }
    if (c.brushed === today()) { toast("Heute schon gebürstet – so schön flauschig! ✨"); return; }
    c.brushed = today(); c.hearts = Math.min(5, c.hearts + 1); saveState();
    sfx.purr(); toast(`✨ ${name} ist jetzt ganz flauschig! +1 ❤️`); openCat(id);
  }
  function treatCat(id) {
    const s = st(), c = s.cats.find((x) => x.id === id); if (!c) return;
    const name = Cats.byId(id).name;
    if (s.treats < 1) { toast("Keine Leckerli mehr – im Laden gibt es welche 🍪"); return; }
    if (c.hearts >= 5) { toast(`${name} ist schon überglücklich 😻`); return; }
    s.treats--; c.hearts = Math.min(5, c.hearts + 1); saveState(); meow(1.25);
    toast(`🍪 Mmmh! +1 ❤️ für ${name}`); openCat(id);
  }
  function celebrateGrowth(c) {
    const stg = stageOf(c), name = Cats.byId(c.id).name;
    st().fish += 10; saveState();
    setTimeout(() => {
      showOverlay(`<div class="reveal open"><div class="reveal-cat">${catImg(c, { cls: "cat-xl jump", mood: "joy" })}</div>
        <h2>${esc(name)} ist gewachsen! 🎉</h2><p class="big">Jetzt: <b>${stg.name}</b>${stg.stars ? " " + "⭐".repeat(stg.stars) : ""}</p><p>+10 🐟 Belohnung</p>
        <button class="btn big" data-act="close">Toll! 🐾</button></div>`, "reveal-sheet");
      sfx.fanfare(); confetti(); speak(`${name} ist gewachsen!`);
    }, 300);
  }
  function catSpeech(c) {
    const n = needs(c), name = Cats.byId(c.id).name;
    if (n.state === "exhausted") return "Miau… ich bin so müde. Ich habe großen Hunger!";
    if (n.hunger >= 1) return `Ich bin ${name}! Ich habe Hunger!`;
    if (n.state === "sad") return `Ich bin ${name}. Ich bin ein bisschen traurig. Rechnest du mit mir?`;
    if (n.messy) return `Ich bin ${name}! Bürstest du mich?`;
    return pick([`Ich bin ${name}!`, `Ich bin ${name}! Ich hab dich lieb!`, `Hallo, ich bin ${name}!`]);
  }
  function catTap(id) {
    const c = st().cats.find((x) => x.id === id); if (!c) return;
    meow(0.9 + Math.random() * 0.35);
    setTimeout(() => speak(catSpeech(c)), 700);
  }
  function careCard() {
    const s = st(); if (!s.cats.length) return "";
    const hungry = s.cats.filter((c) => needs(c).hunger >= 1), messy = s.cats.filter((c) => needs(c).messy), sad = s.cats.filter((c) => c.hearts <= 1);
    let msg;
    if (hungry.length) msg = `<b>${hungry.length === 1 ? esc(Cats.byId(hungry[0].id).name) + " hat" : hungry.length + " Kätzchen haben"} Hunger!</b>`;
    else if (isWeekend()) msg = `<b>Wochenende!</b> Alle sind satt und entspannt.`;
    else msg = `<b>Alle Kätzchen sind satt.</b>`;
    const extra = [messy.length ? `🪮 ${messy.length} zerzaust` : "", sad.length ? `😢 ${sad.length} traurig – rechne eine Runde!` : ""].filter(Boolean).join(" · ");
    return `<section class="care-card ${hungry.length ? "alert" : ""}">
      <div class="cc-cats">${s.cats.slice(0, 6).map((c) => `<span class="cc-cat" data-act="opencat" data-id="${c.id}">${catImg(c, { cls: "cat-xs2" })}<i>${statusIcon(c)}</i></span>`).join("")}${s.cats.length > 6 ? `<span class="cc-more">+${s.cats.length - 6}</span>` : ""}</div>
      <div class="cc-text">${msg}${extra ? `<small>${extra}</small>` : ""}<small>🥫 Futter: ${s.food}${s.sardines ? ` · 🐟 Sardinen: ${s.sardines}` : ""} · 🍪 Leckerli: ${s.treats}</small></div>
      ${hungry.length ? (s.food + s.sardines ? `<button class="btn small" data-act="feedall">🍽️ Füttern</button>` : `<button class="btn small" data-act="nav" data-v="shop">🛒 Futter</button>`) : ""}</section>`;
  }
  function careReminder() {
    const s = st(), hungry = s.cats.filter((c) => needs(c).hunger >= 1).length;
    if (!hungry) return "";
    return `<div class="care-remind">🍽️ ${hungry === 1 ? "Ein Kätzchen hat" : hungry + " Kätzchen haben"} Hunger!
      ${s.food + s.sardines ? `<button class="btn small" data-act="feedall">Jetzt füttern</button>` : `<button class="btn small" data-act="nav" data-v="shop">Futter kaufen</button>`}</div>`;
  }

  // ------------------------------------------------------------------ Erfolge (neue Kätzchen nur für Leistung)
  const ACH_GROUPS = [
    { key: "streak", icon: "🔥", tiers: [5, 10, 15, 20, 30, 40, 60], cur: (s) => curStreak(), best: (s) => s.best_streak, label: (n) => `${n} Tage hintereinander üben` },
    { key: "perfect", icon: "🏅", tiers: [1, 3, 6, 10, 15, 20], cur: (s) => s.perfectL3, label: (n) => n === 1 ? "Eine Runde Level 3 ohne Fehler" : `${n} Runden Level 3 ohne Fehler` },
    { key: "fixed", icon: "🔧", tiers: [10, 25, 50, 75, 100], cur: (s) => s.fixed_total, label: (n) => `${n} Fehler in der Werkstatt ausbessern` },
    { key: "grade", icon: "📝", tiers: [1, 3, 5, 10], cur: (s) => s.grade1, label: (n) => n === 1 ? "Einen Test mit Note 1 schaffen" : `${n} Tests mit Note 1` },
    { key: "care", icon: "🐱", tiers: [1, 2, 4, 8, 12], cur: (s) => s.careWeeks, label: (n) => n === 1 ? "Eine Schulwoche alle Kätzchen füttern" : `${n} Schulwochen alle Kätzchen füttern` },
    { key: "tricks", icon: "🎓", tiers: [3, 8, 15, 25, 40], cur: (s) => s.cats.reduce((a, c) => a + tricksOf(c).length, 0), label: (n) => `${n} Tricks beibringen` },
    { key: "show", icon: "🥇", tiers: [1, 3, 6, 10], cur: (s) => s.showGold, label: (n) => n === 1 ? "Gold bei der Katzen-Show gewinnen" : `${n}× Gold bei der Katzen-Show gewinnen` },
  ];
  function checkAchievements() {
    const s = st(); let n = 0;
    ACH_GROUPS.forEach((g) => g.tiers.forEach((t) => {
      const id = g.key + t, val = (g.best || g.cur)(s);
      if (!s.achieved.includes(id) && val >= t) { s.achieved.push(id); addGift("achievement", { text: g.label(t).replace("üben", "geübt").replace("ausbessern", "ausgebessert").replace("schaffen", "geschafft").replace("füttern", "gefüttert").replace("beibringen", "beigebracht").replace("gewinnen", "gewonnen") }); n++; }
    }));
    if (n) saveState();
    return n;
  }
  function achievementsHTML() {
    const s = st();
    const rows = ACH_GROUPS.map((g) => {
      const t = g.tiers.find((x) => !s.achieved.includes(g.key + x));
      if (!t) return `<li class="done">${g.icon} Alle ${g.key === "streak" ? "Serien" : ""} Ziele geschafft! 🌟</li>`;
      const v = Math.min(t, g.cur(s) || 0);
      return `<li>${g.icon} ${esc(g.label(t))}<span class="ach-bar"><i style="width:${Math.round(v / t * 100)}%"></i></span><small>${v} / ${t}</small></li>`;
    }).join("");
    return `<h2 class="sec">🏆 Erfolge – dafür gibt es neue Kätzchen</h2><ul class="ach-list">${rows}</ul>`;
  }

  // ------------------------------------------------------------------ Jahreszeiten
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day, 12);
  }
  function eventsOf(y) {
    const e = easter(y), add = (dt, n) => { const x = new Date(dt); x.setDate(x.getDate() + n); return x; };
    return [
      { id: "fasching", name: "Fasching", emoji: "🎭", from: add(e, -60), to: add(e, -47), greeting: "🎭 Fasching! Verkleiden wir uns? Im Laden gibt es Masken!" },
      { id: "ostern", name: "Ostern", emoji: "🐣", from: add(e, -14), to: add(e, 7), greeting: "🐣 Bald ist Ostern! Im Laden gibt es Hasenohren!" },
      { id: "sommer", name: "Sommer", emoji: "☀️", from: new Date(y, 5, 20, 12), to: new Date(y, 6, 12, 12), greeting: "☀️ Bald sind Sommerferien! Holst du mir einen Sonnenhut?" },
      { id: "halloween", name: "Halloween", emoji: "🎃", from: new Date(y, 9, 20, 12), to: new Date(y, 10, 2, 12), greeting: "Huuu! 🎃 Halloween-Zeit! Im Laden gibt es gruselig-schöne Sachen." },
      { id: "advent", name: "Advent & Weihnachten", emoji: "🎄", from: new Date(y, 11, 1, 12), to: new Date(y, 11, 26, 12), greeting: "🎄 Adventzeit! Hast du heute schon dein Türchen geöffnet?" },
    ];
  }
  function currentEvent() { const d = D(today()); return eventsOf(d.getFullYear()).find((e) => d >= e.from && d <= e.to) || null; }
  function nextEvent() {
    const d = D(today());
    for (const y of [d.getFullYear(), d.getFullYear() + 1]) { const e = eventsOf(y).find((x) => x.from > d); if (e) return e; }
    return null;
  }
  const fmtDay = (dt) => dt.toLocaleDateString("de-AT", { day: "numeric", month: "numeric" });

  // ------------------------------------------------------------------ Überraschungen 🎁
  function addGift(kind, extra) { st().giftQueue.push(Object.assign({ kind }, extra || {})); }

  function checkDailyGift() {
    const s = st();
    if (!s.cats.length || s.daily_gift === today()) return;
    s.daily_gift = today(); addGift("daily"); saveState();
  }

  function roundGifts() {
    const s = st(), before = s.giftQueue.length;
    s.rounds++;
    if (s.rounds % 4 === 0 || Math.random() < 0.2) addGift("round");
    MILESTONES.forEach((m) => { if (s.total_correct >= m && !s.milestones.includes(m)) { s.milestones.push(m); addGift("milestone", { m }); } });
    return s.giftQueue.length - before;
  }

  function giftBanner() {
    const n = st().giftQueue.length;
    if (!n) return "";
    return `<button class="gift-banner" data-act="opengift"><span class="gb-box">🎁</span>
      <span><b>${n === 1 ? "Eine Überraschung wartet auf dich!" : `${n} Überraschungen warten auf dich!`}</b><small>Tippe zum Öffnen</small></span></button>`;
  }
  function giftButton(r) {
    if (!r.giftsNew) return "";
    return `<button class="btn big gift-btn pulse" data-act="opengift">🎁 Überraschung gefunden! Öffnen</button>`;
  }

  function favOwn() { const s = st(); return s.cats.find((c) => c.id === s.fav) || s.cats[0]; }
  function itemPool(kind) {
    const f = favOwn(), has = (id) => hasItem(f, id);
    if (kind === "secret") return ACCESSORIES.filter((a) => a.surprise && !has(a.id));
    const ev = currentEvent();
    return ev ? ACCESSORIES.filter((a) => a.event === ev.id && !has(a.id)) : [];
  }

  function rollGift(g) {
    const secret = itemPool("secret"), evItems = itemPool("event"), ev = currentEvent();
    const kittens = adoptPool();
    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    if (g.kind === "achievement") {
      const title = `🏆 ${g.text}`;
      if (kittens.length) return { type: "kitten", cat: pick(kittens).id, title };
      if (secret.length) return { type: "item", item: pick(secret).id, bonus: 10, title };
      return { type: "fish", n: 25, title };
    }
    if (g.kind === "daily") {
      const dd = D(today());
      if (ev && ev.id === "advent" && dd.getMonth() === 11 && dd.getDate() <= 24) {
        const n = dd.getDate(), title = `🎄 Adventkalender – Türchen ${n}`;
        if ((n === 6 || n === 24) && (evItems.length || secret.length)) return { type: "item", item: pick(evItems.length ? evItems : secret).id, bonus: n === 24 ? 20 : 5, title };
        if (n % 4 === 0) return { type: "food", n: 2, bonus: 4, title };
        return { type: "fish", n: 8 + Math.ceil(n / 3), title };
      }
      const streakDay = Math.max(1, curStreak());
      if (streakDay % 7 === 0 && secret.length) return { type: "item", item: pick(secret).id, title: `${streakDay} Tage hintereinander geübt!` };
      return { type: "fish", n: 5 + 2 * Math.min(streakDay, 7), title: streakDay > 1 ? `Tag ${streakDay} in Folge – dein Tagesgeschenk!` : "Dein Tagesgeschenk!" };
    }
    if (g.kind === "milestone") {
      if (secret.length && Math.random() < 0.6) return { type: "item", item: pick(secret).id, bonus: 10, title: `${g.m} Aufgaben richtig gelöst!` };
      return { type: "fish", n: 30, title: `${g.m} Aufgaben richtig gelöst!` };
    }
    const pool = [["fish", 40], ["boost", 18], ["bigfish", 8], ["food", 16], ["treats", 12]];
    if (secret.length) pool.push(["item", 10]);
    if (evItems.length) pool.push(["event", 20]);
    const total = pool.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * total, type = "fish";
    for (const [k, w] of pool) { if ((r -= w) < 0) { type = k; break; } }
    if (type === "fish") return { type: "fish", n: rnd(5, 12), title: "Fischlein-Regen!" };
    if (type === "bigfish") return { type: "fish", n: rnd(18, 25), title: "Riesen-Fischlein-Regen!" };
    if (type === "boost") return { type: "boost", title: "Glücks-Pfote!" };
    if (type === "food") return { type: "food", n: rnd(2, 3), title: "Ein Futterpaket!" };
    if (type === "treats") return { type: "treats", n: rnd(2, 4), title: "Leckerli-Überraschung!" };
    if (type === "event") return { type: "item", item: pick(evItems).id, title: `${ev.emoji} ${ev.name}-Überraschung!` };
    return { type: "item", item: pick(secret).id, title: "Ein Geheim-Teil!" };
  }

  function openGift() {
    const s = st();
    const g = s.giftQueue.shift();
    if (!g) return;
    if (S.result) S.result.giftsNew = s.giftQueue.length;
    const rw = rollGift(g);
    let body = "";
    if (rw.type === "fish") {
      s.fish += rw.n;
      body = `<div class="gift-fish">${"🐟".repeat(Math.min(rw.n, 12))}</div><p class="big"><b>+${rw.n} Fischlein!</b></p>`;
    } else if (rw.type === "boost") {
      s.boost = (s.boost || 0) + 1;
      body = `<div class="gift-big">🍀</div><p class="big">Deine <b>nächste Runde</b> bringt <b>doppelte Fischlein</b>!</p>`;
    } else if (rw.type === "food") {
      s.food += rw.n;
      body = `<div class="gift-big">${"🥫".repeat(rw.n)}</div><p class="big"><b>+${rw.n} Futterdosen</b> für deine Kätzchen!</p>`;
    } else if (rw.type === "treats") {
      s.treats += rw.n;
      body = `<div class="gift-big">${"🍪".repeat(rw.n)}</div><p class="big"><b>+${rw.n} Leckerli!</b></p>`;
    } else if (rw.type === "item") {
      const a = ACCESSORIES.find((x) => x.id === rw.item), f = favOwn();
      if (f && !f.items.includes(a.id)) { f.items.push(a.id); f.acc[a.slot] = a.id; }
      body = `${f ? catImg(f, { mood: "joy", cls: "cat-lg jump" }) : ""}
        <p class="big">${a.emoji} <b>${esc(a.name)}</b></p><p class="muted">${f ? esc(Cats.byId(f.id).name) + " trägt es schon!" : ""}${a.surprise ? " Das gibt es in keinem Laden." : ""}</p>`;
    } else if (rw.type === "kitten") {
      s.cats.push(newCat(rw.cat)); checkWorlds();
      body = `${catSVG(rw.cat, { mood: "joy", cls: "cat-lg jump stage-baby" })}<p class="big"><b>${esc(Cats.byId(rw.cat).name)}</b> zieht bei dir ein!</p><p class="muted">Vergiss nicht: Futter, Bürste und ganz viel Rechnen 😺</p>`;
    }
    if (rw.bonus) { s.fish += rw.bonus; body += `<p>+ ${rw.bonus} 🐟 Bonus</p>`; }
    saveState();
    const more = s.giftQueue.length;
    showOverlay(`<div class="reveal gift">
      <div class="basket">🎁</div>
      <div class="reveal-cat"><h2>${esc(rw.title)}</h2>${body}</div>
      <div class="row">${more ? `<button class="btn big" data-act="opengift">🎁 Nächste öffnen (${more})</button>` : `<button class="btn big" data-act="close">Juhu! 🎉</button>`}</div></div>`, "reveal-sheet");
    setTimeout(() => { $overlay.querySelector(".reveal")?.classList.add("open"); sfx.fanfare(); confetti(); if (rw.type === "kitten") meow(1.3); }, 1100);
  }

  // ------------------------------------------------------------------ Laden
  const allItems = () => ACCESSORIES.concat(HOME_ITEMS);
  const findItem = (id) => allItems().find((x) => x.id === id);
  const ownedCount = (id) => st().cats.filter((c) => hasItem(c, id)).length;

  function shopCard(a, opts) {
    const s = st(), cnt = ownedCount(a.id), all = cnt >= s.cats.length, fc = favCat();
    const preview = a.slot ? catSVG(fc.def, { acc: { [a.slot]: a.id }, cls: "cat-sm" }) : `<span class="ae">${a.emoji}</span>`;
    const tag = opts && opts.tag ? `<span class="shop-tag">${opts.tag}</span>` : "";
    return `<div class="acc-card ${cnt ? "has" : ""}">${tag}${preview}<span>${a.slot ? a.emoji + " " : ""}${esc(a.name)}</span>
      ${a.desc ? `<small class="muted">${esc(a.desc)}</small>` : ""}
      ${cnt ? `<span class="owned">Du hast ${cnt}×</span>` : ""}
      ${all ? `<span class="badge">✔ alle Kätzchen haben es</span>` : `<button class="btn small" data-act="buyitem" data-id="${a.id}" ${s.fish < a.price ? "disabled" : ""}>${a.price} 🐟</button>`}</div>`;
  }

  function renderShop() {
    const s = st(), left = commonLeft(), tab = S.shopTab || "all", ev = currentEvent(), nx = nextEvent(), cw = curWorld(), bp = basketPrice();
    const normal = ACCESSORIES.filter((a) => !a.event && (tab === "all" || a.slot === tab));
    const evItems = ev ? ACCESSORIES.filter((a) => a.event === ev.id) : [];
    $app.innerHTML = `${topbar()}<main class="screen shop">
      <h1 class="title">Laden</h1>
      ${giftBanner()}
      <h2 class="sec">🍽️ Futter &amp; Leckerli</h2>
      <p class="stock">Vorrat: <b>🥫 ${s.food} Futterdosen</b> · <b>🐟 ${s.sardines} Sardinen</b> · <b>🍪 ${s.treats} Leckerli</b> · ${s.cats.length} ${s.cats.length === 1 ? "Kätzchen braucht" : "Kätzchen brauchen"} pro Schultag ${s.cats.length} ${s.cats.length === 1 ? "Dose" : "Dosen"}</p>
      <div class="acc-shop food-shop">${FOOD.map((f) => `<div class="acc-card food"><span class="ae">${f.emoji}</span><span>${f.name}</span><small class="muted">${f.desc}</small>
        <button class="btn small" data-act="buyfood" data-id="${f.id}" ${s.fish < f.price ? "disabled" : ""}>${f.price} 🐟</button></div>`).join("")}</div>
      ${ev ? `<h2 class="sec">${ev.emoji} ${ev.name} – nur jetzt!</h2><div class="acc-shop">${evItems.map((a) => shopCard(a, { tag: "Nur jetzt" })).join("")}</div>`
        : nx ? `<div class="event-next">${nx.emoji} Bald: <b>${nx.name}</b> ab ${fmtDay(nx.from)} – dann gibt es hier besondere Sachen!</div>` : ""}
      <h2 class="sec">🏠 Zuhause</h2>
      <div class="acc-shop">${HOME_ITEMS.map((a) => shopCard(a)).join("")}</div>
      <div class="event-next room-hint">🛋️ Möbel, Tapeten &amp; Spielzeug fürs <b>Katzenzimmer</b> gibt es direkt im Zimmer unter 🎨 Einrichten.
        <button class="btn small" data-act="nav" data-v="room">Zum Zimmer</button></div>
      <h2 class="sec">🎀 Zum Anziehen</h2>
      <div class="chips shop-tabs">${[{ id: "all", emoji: "✨", name: "Alles" }].concat(SLOTS).map((sl) => `<button class="chip ${tab === sl.id ? "on" : ""}" data-act="shoptab" data-k="${sl.id}">${sl.emoji} ${sl.name}</button>`).join("")}</div>
      <div class="acc-shop">${normal.map((a) => {
        if (!a.surprise) return shopCard(a);
        const cnt = ownedCount(a.id);
        return cnt ? `<div class="acc-card rare has">${catSVG(favCat().def, { acc: { [a.slot]: a.id }, cls: "cat-sm" })}<span>${a.emoji} ${esc(a.name)}</span><span class="owned">Du hast ${cnt}×</span><small class="muted">nur in Überraschungen</small></div>`
          : `<div class="acc-card secret"><span class="ae">🎁</span><span>Geheim-Teil</span><span class="small muted">nur in Überraschungen</span></div>`;
      }).join("")}</div>
      <h2 class="sec">🧺 Neues Kätzchen adoptieren</h2>
      <section class="shop-basket">
        <div class="bk">🧺</div>
        <div><p>Neue Kätzchen bekommst du für <b>Erfolge</b> 🏆 – oder du adoptierst eines${cw ? ` aus der Welt <b>${cw.emoji} ${esc(cw.name)}</b> (noch ${left} ${left === 1 ? "Kätzchen" : "Kätzchen"})` : ""}.</p>
        <button class="btn big" data-act="buybasket" ${s.fish < bp || !left ? "disabled" : ""}>Adoptieren · ${bp} 🐟</button>
        ${!left ? `<p class="small">Alle Kätzchen aus allen Welten wohnen schon bei dir! 👑</p>` : s.fish < bp ? `<p class="small">Noch ${bp - s.fish} Fischlein.</p>` : ""}</div>
      </section></main>${bottomnav("shop")}`;
  }

  function buyBasket() {
    const s = st();
    const pool = adoptPool(), price = basketPrice();
    if (s.fish < price || !pool.length) return;
    s.fish -= price;
    const c = pick(pool);
    s.cats.push(newCat(c.id));
    checkWorlds(); saveState(); render(); revealCat(c.id, false);
  }

  function buyFood(id) {
    const s = st(), f = FOOD.find((x) => x.id === id);
    if (!f || s.fish < f.price) return;
    s.fish -= f.price; s.food += f.food || 0; s.treats += f.treat || 0; s.sardines += f.sardine || 0;
    sfx.coin(); saveState(); render();
    toast(f.sardine ? "🐟 Sardinen gekauft – ein Festmahl für ein Kätzchen!" : f.treat ? "🍪 Leckerli gekauft!" : `🥫 ${f.food} Futter${f.food > 1 ? "dosen" : "dose"} gekauft! Füttere deine Kätzchen.`);
  }

  function buyItem(id) {
    const s = st(), a = findItem(id);
    if (!a || s.fish < a.price) return;
    const lacking = s.cats.filter((c) => !hasItem(c, id));
    if (!lacking.length) return;
    if (lacking.length === 1) return assignItem(lacking[0].id, id);
    showOverlay(`<h2>Für welches Kätzchen?</h2><p class="muted">${a.emoji} ${esc(a.name)} · ${a.price} 🐟</p>
      <div class="pick-cats">${s.cats.map((c) => {
        const has = hasItem(c, id), prev = a.slot ? Object.assign({}, c.acc, { [a.slot]: id }) : c.acc;
        return `<button class="pick-cat" data-act="buyfor" data-id="${id}" data-cat="${c.id}" ${has ? "disabled" : ""}>${catImg(Object.assign({}, c, { acc: prev }), { cls: "cat-sm" })}
          <span>${esc(Cats.byId(c.id).name)}${has ? " ✔" : ""}</span></button>`;
      }).join("")}</div>
      <button class="btn ghost" data-act="close">Abbrechen</button>`);
  }

  function assignItem(catId, id) {
    const s = st(), a = findItem(id), c = s.cats.find((x) => x.id === catId);
    if (!a || !c || hasItem(c, id) || s.fish < a.price) return;
    s.fish -= a.price; c.items.push(id);
    if (a.slot) { c.acc = c.acc || {}; c.acc[a.slot] = id; }
    sfx.coin(); saveState(); hideOverlay(); render(); confetti();
    toast(`${a.emoji} ${a.name} gehört jetzt ${Cats.byId(catId).name}! 😻`, 3000);
  }

  // ------------------------------------------------------------------ Eltern: PIN
  function pinDialog() {
    let val = "", busy = false;
    showOverlay(`<h2>🔒 Elternbereich</h2><p class="muted">PIN eingeben${S.boot.pin_is_default ? " (Start-PIN: 1234 – bitte gleich ändern)" : ""}</p>
      <div class="pin-dots"><i></i><i></i><i></i><i></i></div>
      <div class="keypad small">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-pin="${d}">${d}</button>`).join("")}
      <button class="del" data-pin="close">✕</button><button data-pin="0">0</button><button class="del" data-pin="del">⌫</button></div>`);
    const dots = () => $overlay.querySelectorAll(".pin-dots i").forEach((d, i) => d.classList.toggle("on", i < val.length));
    $overlay.querySelectorAll("[data-pin]").forEach((b) => b.addEventListener("click", async () => {
      if (busy) return;
      const k = b.dataset.pin;
      if (k === "close") return hideOverlay();
      if (k === "del") val = val.slice(0, -1); else if (val.length < 4) val += k;
      dots();
      if (val.length < 4) return;
      busy = true;
      try { await api("/api/admin/login", { json: { pin: val } }); S.pin = val; hideOverlay(); S.view = "parent"; await loadAdmin(); render(); }
      catch (e) {
        toast("PIN falsch"); val = ""; dots();
        const pd = $overlay.querySelector(".pin-dots"); if (pd) { pd.classList.add("shake"); setTimeout(() => pd.classList.remove("shake"), 450); }
      }
      busy = false;
    }));
  }

  async function askPinAgain() { S.view = "parent"; await loadAdmin(); render(); }

  async function loadAdmin() {
    S.admin = await api("/api/admin/overview");
    if (!S.parentProfile && S.admin.profiles.length) S.parentProfile = (S.profile && S.profile.id) || S.admin.profiles[0].id;
  }

  // ------------------------------------------------------------------ Eltern: Ansicht
  function renderParent() {
    const tabs = [["progress", "📈 Fortschritt"], ["builder", "🧱 Baukasten"], ["sheet", "📷 Lernzettel"], ["ai", "✨ KI-Paket"], ["packs", "📚 Pakete"], ["settings", "⚙️ Einstellungen"]];
    $app.innerHTML = `<div class="screen parent">
      <header class="p-top"><h1>Elternbereich</h1><button class="btn ghost small" data-act="leaveparent">Zurück zum Kind ➜</button></header>
      <nav class="p-tabs">${tabs.map(([k, l]) => `<button class="${S.parentTab === k ? "on" : ""}" data-act="ptab" data-k="${k}">${l}</button>`).join("")}</nav>
      <main id="pbody" class="p-body"><div class="muted">Lädt…</div></main></div>`;
    ({ progress: pProgress, builder: pBuilder, sheet: pSheet, ai: pAI, packs: pPacks, settings: pSettings })[S.parentTab]();
  }
  const pbody = () => document.getElementById("pbody");

  function moduleName(k) {
    const m = GEN.MODULES.find((x) => x.key === k);
    return m ? `${m.emoji} ${m.name}` : (S.admin.skills[k] || k);
  }

  async function pProgress() {
    const ps = S.admin.profiles;
    if (!ps.length) { pbody().innerHTML = `<p>Noch kein Kinderprofil angelegt.</p>`; return; }
    const pid = S.parentProfile || ps[0].id;
    const prof = ps.find((p) => p.id === pid) || ps[0];
    ensureState(prof);
    const d = await api(`/api/admin/stats/${prof.id}`);
    if (S.view !== "parent" || S.parentTab !== "progress" || !pbody()) return;
    const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
    const maxDay = Math.max(5, ...d.days.map((x) => x.n));
    const weak = Object.entries(d.modules).filter(([, v]) => v.n >= 8 && v.first_try / v.n < 0.7).map(([k]) => moduleName(k));
    pbody().innerHTML = `
      ${ps.length > 1 ? `<div class="chips">${ps.map((p) => `<button class="chip ${p.id === prof.id ? "on" : ""}" data-act="pprof" data-id="${p.id}">${esc(p.name)}</button>`).join("")}</div>` : ""}
      <div class="kpis">
        <div class="kpi"><b>${d.total.n}</b><span>Aufgaben gesamt</span></div>
        <div class="kpi"><b>${pct(d.total.first_try, d.total.n)} %</b><span>gleich richtig</span></div>
        <div class="kpi"><b>${prof.state.streak || 0} 🔥</b><span>Tage in Folge (Rekord ${prof.state.best_streak || 0})</span></div>
        <div class="kpi"><b>${prof.state.cats.length} 🐱 · ${prof.state.fish} 🐟</b><span>Kätzchen · Fischlein</span></div>
      </div>
      ${weak.length ? `<div class="note warn">💡 Hier lohnt sich Üben: <b>${weak.join(", ")}</b> – z.B. ein KI-Paket dazu erstellen.</div>` : ""}
      <div class="note">🔧 Fehler-Werkstatt: <b>${(prof.state.retry || []).length}</b> offen · <b>${prof.state.fixed_total || 0}</b> schon ausgebessert</div>
      <h3>Letzte 14 Tage</h3>
      <div class="days">${d.days.map((x) => `<div class="day" title="${x.day}: ${x.n} Aufgaben, ${x.first_try} gleich richtig">
        <div class="bar"><i style="height:${x.n / maxDay * 100}%"></i><i class="ok" style="height:${x.first_try / maxDay * 100}%"></i></div>
        <span>${new Date(x.day).toLocaleDateString("de-AT", { weekday: "short" }).slice(0, 2)}</span></div>`).join("")}</div>
      <p class="legend"><i class="lg all"></i> Aufgaben <i class="lg ok"></i> gleich richtig</p>
      <h3>Themen (30 Tage)</h3>
      ${Object.keys(d.modules).length ? `<table class="tbl"><tr><th>Thema</th><th>Aufgaben</th><th>gleich richtig</th></tr>
        ${Object.entries(d.modules).map(([k, v]) => { const p = pct(v.first_try, v.n);
          return `<tr><td>${esc(moduleName(k))}</td><td>${v.n}</td><td><div class="rate"><i class="${p >= 85 ? "g" : p >= 65 ? "y" : "r"}" style="width:${p}%"></i><span>${p} %</span></div></td></tr>`; }).join("")}</table>`
        : `<p class="muted">Noch keine Übungen.</p>`}
      <h3>Zuletzt schwierig</h3>
      ${d.mistakes.length ? `<ul class="mistakes">${d.mistakes.map((m) => `<li><span>${esc(m.question)}</span><span class="muted">richtig: <b>${esc(m.answer)}</b> · ${m.given ? "getippt: " + esc(m.given) : ""}</span></li>`).join("")}</ul>` : `<p class="muted">Keine Fehler – super!</p>`}
      <h3>Belohnung</h3>
      <p class="muted small">Z.B. für eine Hausübung auf Papier – die Fischlein landen sofort beim Kind.</p>
      <div class="row left"><button class="btn" data-act="gift" data-id="${prof.id}" data-n="5">+5 🐟 schenken</button><button class="btn" data-act="gift" data-id="${prof.id}" data-n="15">+15 🐟 schenken</button></div>`;
  }

  function pSheet() {
    pbody().innerHTML = `
      <div class="card">
        <h3>📷 Lernzettel aus der Schule hochladen</h3>
        <p class="muted">Fotografiere Arbeitsblätter oder lade ein PDF hoch. Claude liest die Aufgaben, erkennt das Thema und baut daraus ein Lernpaket mit ähnlichen Übungen. Danach kannst du es prüfen und für dein Kind freischalten.</p>
        <label class="upload">
          <input id="files" type="file" accept="image/*,application/pdf" multiple>
          <span>📸 Foto aufnehmen oder Datei wählen</span>
        </label>
        <div id="thumbs" class="thumbs">${S.files.map((f, i) => `<div class="thumb">${f.preview ? `<img src="${f.preview}" alt="">` : "📄"}<small>${esc(f.name)}</small><button data-act="rmfile" data-i="${i}">✕</button></div>`).join("")}</div>
        <label class="lbl">Hinweis für die KI (optional)</label>
        <textarea id="note" class="field" rows="2" placeholder="z.B. Bitte nur die Plus-Aufgaben, Zahlen bis 50"></textarea>
        <label class="lbl">Anzahl Aufgaben</label>
        <select id="count" class="field"><option>15</option><option selected>20</option><option>30</option></select>
        <button class="btn big" data-act="uploadsheet" ${S.files.length ? "" : "disabled"}>✨ Lernpaket erstellen</button>
        ${aiWarning()}
      </div>`;
    document.getElementById("files").addEventListener("change", async (e) => {
      for (const f of e.target.files) S.files.push(await prepareFile(f));
      pSheet();
    });
  }

  function aiWarning() {
    return S.admin.api_key_set ? "" : `<div class="note warn">⚠️ Noch kein Anthropic-API-Key hinterlegt – unter ⚙️ Einstellungen eintragen.</div>`;
  }

  // Fotos am Handy verkleinern (schneller Upload, gut lesbar für die KI)
  function prepareFile(file) {
    return new Promise((resolve) => {
      if (!file.type.startsWith("image/")) return resolve({ name: file.name, blob: file, type: file.type || "application/pdf", preview: null });
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 2000, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => resolve({ name: file.name, blob: b, type: "image/jpeg", preview: c.toDataURL("image/jpeg", 0.4) }), "image/jpeg", 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve({ name: file.name, blob: file, type: file.type, preview: null }); };
      img.src = url;
    });
  }

  function busy(text) {
    showOverlay(`<div class="busy">${catSVG(CATS[0], { mood: "wow", cls: "cat-lg bob" })}<h2>${esc(text)}</h2>
      <p class="muted">Das dauert meist 30–90 Sekunden. Bitte die App offen lassen.</p><div class="dots"><i></i><i></i><i></i></div></div>`);
  }

  async function uploadSheet() {
    const fd = new FormData();
    S.files.forEach((f, i) => fd.append("files", f.blob, f.name || `seite${i + 1}.jpg`));
    fd.append("note", document.getElementById("note").value || "");
    fd.append("count", document.getElementById("count").value);
    busy("Claude liest den Lernzettel …");
    try {
      const pack = await api("/api/admin/packs/worksheet", { body: fd });
      S.files = [];
      hideOverlay(); await loadAdmin(); S.parentTab = "packs"; renderParent(); openPack(pack.id);
    } catch (e) { hideOverlay(); toast(e.message, 6000); }
  }

  function pAI() {
    const skills = GEN.MODULES;
    pbody().innerHTML = `<div class="card">
      <h3>✨ Neues Lernpaket mit KI erstellen</h3>
      <p class="muted">Claude erstellt passende Aufgaben für die aktuelle Lernphase – mit Uhr, Münzen, Zahlenstrahl und Kätzchen-Geschichten.</p>
      <label class="lbl">Themen</label>
      <div class="chips" id="aiskills">${skills.map((m, i) => `<button class="chip ${i === 1 ? "on" : ""}" data-act="togglechip" data-k="${m.key}">${m.emoji} ${m.name}</button>`).join("")}</div>
      <label class="lbl">Schwierigkeit</label>
      <div class="chips" id="ailevel">${[[1, "leicht"], [2, "mittel"], [3, "schwer"]].map(([v, l]) => `<button class="chip ${v === 2 ? "on" : ""}" data-act="radiochip" data-k="${v}">${l}</button>`).join("")}</div>
      <label class="lbl">Anzahl Aufgaben</label>
      <select id="aicount" class="field"><option>10</option><option selected>20</option><option>30</option></select>
      <label class="lbl">Was übt ihr gerade? (optional)</label>
      <textarea id="aiwish" class="field" rows="3" placeholder="z.B. Plus mit Zehnerübergang bis 60, Geschichten über Kätzchen im Garten. Oder: Uhr – viertel und dreiviertel."></textarea>
      <button class="btn big" data-act="aigenerate">✨ Lernpaket erstellen</button>
      ${aiWarning()}</div>`;
  }

  async function aiGenerate() {
    const skills = [...document.querySelectorAll("#aiskills .chip.on")].map((b) => b.dataset.k);
    const level = Number(document.querySelector("#ailevel .chip.on")?.dataset.k || 2);
    if (!skills.length) { toast("Bitte mindestens ein Thema wählen."); return; }
    busy("Claude erfindet neue Aufgaben …");
    try {
      const pack = await api("/api/admin/packs/generate", { json: { skills, level, count: Number(document.getElementById("aicount").value), wish: document.getElementById("aiwish").value } });
      hideOverlay(); await loadAdmin(); S.parentTab = "packs"; renderParent(); openPack(pack.id);
    } catch (e) { hideOverlay(); toast(e.message, 6000); }
  }

  function pPacks() {
    const ps = S.admin.packs.filter((p) => p.source !== "eigen");
    pbody().innerHTML = ps.length ? `<div class="pack-list">${ps.map((p) => `<div class="pack-row">
        <span class="pe">${esc(p.emoji)}</span>
        <div class="pinfo"><b>${esc(p.title)}</b><span class="muted small">${p.source === "lernzettel" ? "aus Lernzettel" : "KI-erstellt"} · ${p.count} Aufgaben · ${new Date(p.created).toLocaleDateString("de-AT")}</span>
          ${p.summary ? `<span class="small">${esc(p.summary)}</span>` : ""}</div>
        <label class="switch" title="Für das Kind sichtbar"><input type="checkbox" data-act="packactive" data-id="${p.id}" ${p.active ? "checked" : ""}><i></i></label>
        <div class="row-actions"><button class="btn small ghost" data-act="renamepack" data-id="${p.id}" title="Umbenennen">✏️</button>
        <button class="btn small ghost" data-act="openpack" data-id="${p.id}">Ansehen</button></div></div>`).join("")}</div>`
      : `<div class="card"><p>Noch keine Lernpakete. Lade einen 📷 Lernzettel hoch oder erstelle ein ✨ KI-Paket.</p></div>`;
  }

  function taskPreview(t, i) {
    const icon = { input: "⌨️", choice: "🔘", compare: "⚖️", clock: "🕒", money: "💶", numberline: "📏", blocks: "🧱", figure: "🧩" }[t.type] || "•";
    if (t.type === "figure") return `<li class="tp"><span class="ti">${icon}</span><div class="tb"><div>${esc(t.prompt)}</div>
      <div class="small muted">Lösung: <b>${esc(Figures.solutionText(t.figure))}</b></div></div><button class="x" data-act="rmtask" data-i="${i}" title="Aufgabe entfernen">🗑</button></li>`;
    let vis = "";
    if (t.type === "clock" && t.clock) vis = `<span class="mini">${V.clockSVG(t.clock.h, t.clock.m)}</span>`;
    if (t.money && t.money.length) vis = `<span class="mini wide">${V.moneyHTML(t.money)}</span>`;
    if (t.type === "numberline" && t.numberline) vis = `<span class="mini wide">${V.numberlineSVG(t.numberline.min, t.numberline.max, t.numberline.marker)}</span>`;
    if (t.type === "blocks" && t.blocks) vis = `<span class="mini">${V.blocksSVG(t.blocks.tens, t.blocks.ones)}</span>`;
    return `<li class="tp"><span class="ti">${icon}</span><div class="tb"><div>${esc(t.prompt)} ${t.expr ? `<b>${esc(t.expr)}</b>` : ""}</div>${vis}
      <div class="small muted">Lösung: <b>${esc(t.answer)}${t.unit ? " " + esc(t.unit) : ""}</b>${t.choices && t.choices.length ? " · Auswahl: " + t.choices.map(esc).join(" / ") : ""}</div></div>
      <button class="x" data-act="rmtask" data-i="${i}" title="Aufgabe entfernen">🗑</button></li>`;
  }

  async function openPack(id) {
    const p = await api(`/api/admin/packs/${id}`);
    S.openPack = p;
    showOverlay(`<div class="pack-detail"><h2>${esc(p.emoji)} <span id="ptitle">${esc(p.title)}</span>
      <button class="btn small ghost" data-act="renamepack" data-id="${p.id}">✏️ Umbenennen</button></h2>
      <p class="muted">${esc(p.summary)}</p>
      ${p.meta && p.meta.dropped ? `<div class="note">ℹ️ ${p.meta.dropped} Aufgabe(n) wurden automatisch aussortiert, weil die Lösung nicht nachrechenbar stimmte.</div>` : ""}
      <ol class="task-list">${p.tasks.map(taskPreview).join("")}</ol>
      <div class="row wrap"><button class="btn ghost" data-act="deletepack" data-id="${p.id}">🗑 Löschen</button>
        <button class="btn ghost" data-act="trypack">▶️ Probe spielen</button>
        <button class="btn" data-act="savepack" data-active="${p.active ? 1 : 0}">${p.active ? "💾 Speichern" : "✅ Für das Kind freischalten"}</button>
        <button class="btn ghost" data-act="close">Schließen</button></div></div>`, "wide");
  }

  async function savePack(activate) {
    const p = S.openPack;
    const title = (document.getElementById("ptitle")?.textContent || p.title).trim();
    await api(`/api/admin/packs/${p.id}`, { json: { title, tasks: p.tasks, active: activate ? true : p.active } });
    hideOverlay(); await loadAdmin(); await refreshBoot(); renderParent();
    toast(activate ? "Paket ist jetzt beim Kind sichtbar 🎉" : "Gespeichert");
  }

  function pSettings() {
    const s = S.admin.settings;
    const lv = s.levels || {};
    pbody().innerHTML = `
      <div class="card"><h3>📱 Als App installieren</h3>
        <p class="small"><b>iPhone:</b> in Safari öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.<br>
        <b>Android:</b> in Chrome öffnen → Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.<br>
        Danach immer über das Kätzchen-Symbol starten – dann funktioniert das Üben auch offline.</p>
        <div id="qr" class="qr"></div></div>
      <div class="card"><h3>💾 Sicherung</h3>
        <p class="small muted">Fortschritt, Kätzchen und Lernpakete sind nur auf diesem Gerät gespeichert. Mach ab und zu eine Sicherung (z.B. vor einem Handywechsel). Der API-Key kommt nicht mit in die Datei.</p>
        <div class="row left"><button class="btn" data-act="backup">⬇️ Sicherung speichern</button>
        <label class="btn ghost">⬆️ Sicherung laden<input id="restore" type="file" accept="application/json,.json" hidden></label></div></div>
      <div class="card"><h3>🎯 Üben</h3>
        <div class="grid2">
          <label class="lbl">Tagesziel (richtige Aufgaben)<input id="s_goal" class="field" type="number" min="5" max="100" value="${s.daily_goal}"></label>
          <label class="lbl">Aufgaben pro Runde<input id="s_len" class="field" type="number" min="5" max="30" value="${s.session_len}"></label>
        </div>
        <label class="check"><input id="s_tts" type="checkbox" ${s.tts_auto ? "checked" : ""}> Aufgaben automatisch vorlesen</label>
        <h4>Themen</h4>
        <table class="tbl">${GEN.MODULES.map((m) => `<tr><td><label class="check"><input type="checkbox" class="s_mod" value="${m.key}" ${s.modules.includes(m.key) ? "checked" : ""}> ${m.emoji} ${m.name}</label></td>
          </tr>`).join("")}</table>
        <p class="small muted">Das Level (1–3) wählt das Kind bei jeder Runde selbst: Level 1 = 1 🐟, Level 2 = 2 🐟, Level 3 = 3 🐟 pro richtiger Antwort. Nach einer Runde mit ≥ 90 % wird das nächste Level empfohlen.</p>
        <button class="btn" data-act="savesettings">💾 Speichern</button></div>
      <div class="card"><h3>✨ KI (Claude)</h3>
        <p>API-Key: <b>${S.admin.api_key_set ? "hinterlegt ✅" : "fehlt ❌"}</b> <span class="muted small">(Quelle: ${esc(S.admin.api_key_source)})</span></p>
        <label class="lbl">Neuer Anthropic-API-Key (optional)<input id="s_key" class="field" type="password" autocomplete="off" placeholder="sk-ant-…"></label>
        <p class="small muted">Der Key wird nur auf diesem Gerät gespeichert und direkt an Anthropic geschickt. Tipp: in der Anthropic-Console einen eigenen Key mit niedrigem Ausgabelimit anlegen.</p>
        <label class="lbl">Modell<input id="s_model" class="field" value="${esc(s.model)}"></label>
        <div class="row left"><button class="btn" data-act="savekey">💾 Speichern</button><button class="btn ghost" data-act="testai">🔌 Verbindung testen</button></div></div>
      <div class="card"><h3>🔒 PIN ändern</h3>
        <div class="row left"><input id="s_pin" class="field" inputmode="numeric" maxlength="4" placeholder="neue 4-stellige PIN"><button class="btn" data-act="savepin">Ändern</button></div></div>
      <div class="card"><h3>👧 Kind</h3>
        ${S.admin.profiles.map((p) => `<label class="lbl">Name<div class="row left"><input id="s_cname" class="field auto" maxlength="20" value="${esc(p.name)}">
          <button class="btn" data-act="renamechild" data-id="${p.id}">Ändern</button></div></label>
          <p class="small muted">Alles zurücksetzen löscht Kätzchen, Fischlein und den ganzen Fortschritt.</p>
          <button class="btn small ghost" data-act="delprofile" data-id="${p.id}">🗑 Alles zurücksetzen</button>`).join("")}
        </div>`;
    loadQR(location.href.split("#")[0]);
    document.getElementById("restore").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (!confirm("Sicherung laden? Die aktuellen Daten auf diesem Gerät werden ersetzt.")) return;
      try {
        clearTimeout(saveTimer); saveTimer = null;
        window.LocalBackup.import(await f.text());
        S.profile = null; S.pin = null; S.admin = null;
        S.boot = await api("/api/bootstrap");
        const p = S.boot.profiles[0];
        if (p) { S.profile = ensureState(p); store("mk_profile", String(p.id)); S.view = "home"; } else S.view = "profiles";
        render(); toast("Sicherung geladen ✅ – Elternbereich bitte mit der PIN aus der Sicherung öffnen.", 5000);
      } catch (err) { toast(err.message, 5000); }
    });
  }

  function loadQR(url) {
    const draw = () => { const el = document.getElementById("qr"); if (el && window.QRCode) { el.innerHTML = ""; new QRCode(el, { text: url, width: 160, height: 160 }); } };
    if (window.QRCode) return draw();
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
    sc.onload = draw; document.head.appendChild(sc);
  }

  async function saveSettings(extra) {
    try {
      await api("/api/admin/settings", { json: extra });
      await loadAdmin(); await refreshBoot(); toast("Gespeichert ✅");
    } catch (e) { toast(e.message); }
  }

  // ------------------------------------------------------------------ Eltern: Inhalte umbenennen
  const RENAME_EMOJIS = ["📄", "📚", "✏️", "🧩", "🐱", "🧮", "⭐", "🍎", "🎈", "🚀", "🌈", "🕒", "💶", "📏", "✖️", "🦄", "⚽", "🎃", "🎄", "🐣"];
  async function renamePackDialog(id) {
    const p = await api(`/api/admin/packs/${id}`);
    S.renaming = { id, emoji: p.emoji || "📄" };
    showOverlay(`<h2>✏️ Umbenennen</h2>
      <label class="lbl">Name<input id="rn_title" class="field big" maxlength="60" value="${esc(p.title)}"></label>
      <label class="lbl">Symbol</label>
      <div class="chips rn-emojis">${RENAME_EMOJIS.map((e) => `<button class="chip ${S.renaming.emoji === e ? "on" : ""}" data-act="rnemoji" data-e="${e}">${e}</button>`).join("")}</div>
      <div class="row"><button class="btn ghost" data-act="close">Abbrechen</button><button class="btn" data-act="rnsave">💾 Speichern</button></div>`);
    setTimeout(() => { const i = document.getElementById("rn_title"); if (i) { i.focus(); i.select(); } }, 60);
  }
  async function renamePackSave() {
    const title = (document.getElementById("rn_title")?.value || "").trim();
    if (!title) { toast("Bitte einen Namen eingeben."); return; }
    await api(`/api/admin/packs/${S.renaming.id}`, { json: { title, emoji: S.renaming.emoji } });
    S.renaming = null; hideOverlay(); await loadAdmin(); await refreshBoot(); renderParent();
    toast("Umbenannt ✅");
  }

  // ------------------------------------------------------------------ Eltern: Baukasten
  const B_EMOJIS = ["✏️", "🐱", "🧮", "⭐", "🍎", "🎈", "🚀", "🌈", "🕒", "💶", "🦄", "⚽"];
  const COIN_VALUES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  function newBuilder() { return { id: null, name: "", emoji: "✏️", tasks: [], coins: [], lines: "", errors: [], calcMode: "input", h: 3, m: 0, clockFmt: "words", moneyKind: "total" }; }

  function syncBuilder() {
    const b = S.builder; if (!b) return;
    const v = (id) => document.getElementById(id);
    if (v("b_name")) b.name = v("b_name").value;
    if (v("b_lines")) b.lines = v("b_lines").value;
    if (v("b_mode")) b.calcMode = v("b_mode").value;
    if (v("b_h")) b.h = Number(v("b_h").value);
    if (v("b_m")) b.m = Number(v("b_m").value);
    if (v("b_fmt")) b.clockFmt = v("b_fmt").value;
    if (v("b_mkind")) b.moneyKind = v("b_mkind").value;
  }

  async function editBuilder(id) {
    const p = await api(`/api/admin/packs/${id}`);
    S.builder = Object.assign(newBuilder(), { id: p.id, name: p.title, emoji: p.emoji || "✏️", tasks: p.tasks });
    pBuilder();
  }

  function addCalcs() {
    syncBuilder();
    const b = S.builder, bad = [], keep = [];
    let added = 0;
    b.lines.split(/\n|;/).forEach((line) => {
      const r = GEN.parseEquation(line, b.calcMode === "choice");
      if (!r) return;
      if (r.error) { bad.push(`${line.trim()} → ${r.error}`); keep.push(line.trim()); return; }
      b.tasks.push(r.task); added++;
    });
    b.lines = keep.join("\n"); b.errors = bad;
    pBuilder();
    if (added) toast(`${added} Rechnung${added > 1 ? "en" : ""} hinzugefügt ✅`);
  }

  function addClock() {
    syncBuilder();
    const b = S.builder;
    b.tasks.push(GEN.clockTask(b.h, b.m, b.clockFmt === "digital", false));
    pBuilder(); toast("Uhr-Aufgabe hinzugefügt ✅");
  }

  function addMoney() {
    syncBuilder();
    const b = S.builder, r = GEN.moneyTask(b.coins, b.moneyKind);
    if (r.error) { toast(r.error, 4000); return; }
    b.tasks.push(r.task); b.coins = [];
    pBuilder(); toast("Geld-Aufgabe hinzugefügt ✅");
  }

  async function saveBuilder() {
    syncBuilder();
    const b = S.builder;
    if (!b.name.trim()) { toast("Bitte einen Namen für die Übung eingeben."); document.getElementById("b_name")?.focus(); return; }
    if (!b.tasks.length) { toast("Bitte mindestens eine Aufgabe hinzufügen."); return; }
    if (b.lines.trim()) { toast("Unten stehen noch Rechnungen – erst „Hinzufügen“ tippen oder löschen."); return; }
    const body = { title: b.name.trim(), emoji: b.emoji, tasks: b.tasks };
    if (b.id) await api(`/api/admin/packs/${b.id}`, { json: body });
    else await api("/api/admin/packs", { json: Object.assign(body, { source: "eigen", active: true }) });
    S.builder = null; await loadAdmin(); await refreshBoot(); pBuilder();
    toast("Übung gespeichert – sie ist jetzt beim Kind unter „Meine Übungen“ ✏️", 4000);
  }

  function packSummary(id) {
    let plays = 0, tests = 0, best = null;
    S.admin.profiles.forEach((pr) => {
      const ps = ((pr.state || {}).packStats || {})[id]; if (!ps) return;
      plays += ps.plays || 0; tests += ps.tests || 0;
      if (ps.bestTest && (!best || ps.bestTest.grade < best)) best = ps.bestTest.grade;
    });
    if (!plays && !tests) return `<span class="muted">noch nicht geübt</span>`;
    return `🎯 ${plays}× geübt · 📝 ${tests} Test${tests === 1 ? "" : "s"}${best ? ` · beste Note ${best}` : ""}`;
  }

  function packStatsDialog(id) {
    const p = S.admin.packs.find((x) => x.id === id);
    const fmt = (d) => new Date(d).toLocaleDateString("de-AT", { day: "numeric", month: "numeric" });
    const blocks = S.admin.profiles.map((pr) => {
      const ps = ((pr.state || {}).packStats || {})[id];
      if (!ps || (!ps.plays && !ps.tests)) return `<div class="card"><h3>${esc(pr.name)}</h3><p class="muted">Noch nicht geübt.</p></div>`;
      const weak = Object.values(ps.tasks || {}).filter((t) => t.w > 0).sort((a, b) => b.w - a.w || a.r - b.r);
      const strong = Object.values(ps.tasks || {}).filter((t) => t.w === 0 && t.r > 0).length;
      return `<div class="card"><h3>${esc(pr.name)}</h3>
        <div class="kpis small-kpis"><div class="kpi"><b>${ps.plays || 0}×</b><span>geübt${ps.best ? ` · Bestwert ${ps.best.c}/${ps.best.n}` : ""}</span></div>
          <div class="kpi"><b>${ps.tests || 0}</b><span>Tests${ps.bestTest ? ` · beste Note ${ps.bestTest.grade} (${ps.bestTest.c}/${ps.bestTest.n})` : ""}</span></div></div>
        <h4>Verlauf</h4>
        <ul class="mistakes">${ps.history.slice(-10).reverse().map((h) => `<li><span>${fmt(h.d)} · ${h.m === "test" ? "📝 Test" : "🎯 Üben"} · <b>${h.c}/${h.n}</b>${h.grade ? ` · Note ${h.grade}` : ""}</span></li>`).join("")}</ul>
        <h4>Noch unsicher</h4>
        ${weak.length ? `<ul class="mistakes">${weak.map((t) => `<li><span>${esc(t.label)}</span><span class="muted small">✗ ${t.w}× falsch · ✓ ${t.r}× gleich richtig</span></li>`).join("")}</ul>`
          : `<p class="muted">Keine – alles sitzt! 🎉</p>`}
        ${strong ? `<p class="small muted">${strong} Aufgabe${strong === 1 ? "" : "n"} immer gleich richtig gelöst.</p>` : ""}</div>`;
    }).join("");
    showOverlay(`<h2>📊 ${esc(p ? p.emoji + " " + p.title : "Übung")}</h2>${blocks || "<p>Kein Kinderprofil.</p>"}
      <div class="row"><button class="btn ghost" data-act="close">Schließen</button></div>`, "wide");
  }

  function pBuilder() {
    const b = S.builder;
    if (!b) {
      const own = S.admin.packs.filter((p) => p.source === "eigen");
      pbody().innerHTML = `<div class="card"><h3>🧱 Baukasten – eigene Übungen</h3>
          <p class="muted">Stell eigene Übungen aus Rechnungen, Uhr- und Geld-Aufgaben zusammen. Gespeicherte Übungen erscheinen beim Kind unter <b>„✏️ Meine Übungen“</b>.</p>
          <button class="btn big" data-act="bnew">＋ Neue Übung</button></div>
        ${own.length ? `<div class="pack-list">${own.map((p) => `<div class="pack-row">
          <span class="pe">${esc(p.emoji)}</span>
          <div class="pinfo"><b>${esc(p.title)}</b><span class="muted small">${p.count} Aufgaben · ${new Date(p.created).toLocaleDateString("de-AT")}</span>
            <span class="small">${packSummary(p.id)}</span></div>
          <label class="switch" title="Beim Kind sichtbar"><input type="checkbox" data-act="packactive" data-id="${p.id}" ${p.active ? "checked" : ""}><i></i></label>
          <div class="row-actions"><button class="btn small ghost" data-act="renamepack" data-id="${p.id}" title="Umbenennen">🏷️</button>
          <button class="btn small ghost" data-act="bedit" data-id="${p.id}" title="Aufgaben bearbeiten">✏️</button>
          <button class="btn small ghost" data-act="bstats" data-id="${p.id}" title="Fortschritt">📊</button>
          <button class="btn small ghost" data-act="btry" data-id="${p.id}" title="Probe spielen">▶️</button>
          <button class="btn small ghost" data-act="bdelete" data-id="${p.id}" title="Löschen">🗑</button></div></div>`).join("")}</div>`
          : `<p class="muted">Noch keine eigenen Übungen gespeichert.</p>`}`;
      return;
    }
    const mins = Array.from({ length: 12 }, (_, i) => i * 5);
    pbody().innerHTML = `
      <div class="card"><h3>${b.id ? "Übung bearbeiten" : "Neue Übung"}</h3>
        <label class="lbl">Name der Übung<input id="b_name" class="field" maxlength="40" placeholder="z.B. Minus-Training Woche 3" value="${esc(b.name)}"></label>
        <div class="chips">${B_EMOJIS.map((e) => `<button class="chip ${b.emoji === e ? "on" : ""}" data-act="bemoji" data-e="${e}">${e}</button>`).join("")}</div></div>

      <div class="card"><h3>🧮 Rechnungen</h3>
        <p class="small muted">Eine Rechnung pro Zeile. Die Lösung rechnet die App selbst aus. Lücke mit <b>?</b> markieren, sonst wird das Ergebnis gefragt.<br>
        Beispiele: <code>38 - 27</code> · <code>34 + ? = 50</code> · <code>? - 12 = 30</code> · <code>45 + 23 = 68</code></p>
        <textarea id="b_lines" class="field mono" rows="5" placeholder="38 - 27&#10;56 + 35&#10;34 + ? = 50">${esc(b.lines)}</textarea>
        ${b.errors.length ? `<div class="note warn small">${b.errors.map(esc).join("<br>")}</div>` : ""}
        <div class="row left"><select id="b_mode" class="field auto"><option value="input" ${b.calcMode === "input" ? "selected" : ""}>Antwort eintippen</option>
          <option value="choice" ${b.calcMode === "choice" ? "selected" : ""}>Antwort auswählen (3 Knöpfe)</option></select>
          <button class="btn" data-act="baddcalc">＋ Hinzufügen</button></div></div>

      <div class="card"><h3>🕒 Uhr</h3>
        <div class="clock-builder"><div id="b_clock" class="mini-clock">${V.clockSVG(b.h, b.m)}</div>
          <div class="cb-fields">
            <label class="lbl">Stunde<select id="b_h" class="field">${Array.from({ length: 12 }, (_, i) => i + 1).map((h) => `<option ${h === b.h ? "selected" : ""}>${h}</option>`).join("")}</select></label>
            <label class="lbl">Minuten<select id="b_m" class="field">${mins.map((m) => `<option value="${m}" ${m === b.m ? "selected" : ""}>${String(m).padStart(2, "0")}</option>`).join("")}</select></label>
            <label class="lbl">Antworten als<select id="b_fmt" class="field"><option value="words" ${b.clockFmt === "words" ? "selected" : ""}>Worte (viertel 3, halb 3 …)</option>
              <option value="digital" ${b.clockFmt === "digital" ? "selected" : ""}>Digital (2:15)</option></select></label>
          </div></div>
        <p class="small muted">Worte gehen bei vollen, Viertel- und halben Stunden; sonst wird digital gefragt.</p>
        <button class="btn" data-act="baddclock">＋ Uhr-Aufgabe hinzufügen</button></div>

      <div class="card"><h3>💶 Geld</h3>
        <p class="small muted">Münzen und Scheine antippen – Antippen in der Ablage entfernt sie wieder.</p>
        <div class="coin-palette">${COIN_VALUES.map((v) => `<button class="coin-btn" data-act="bcoin" data-v="${v}">${V.coinSVG(v)}</button>`).join("")}</div>
        <div class="coin-tray">${b.coins.length ? b.coins.map((v, i) => `<button class="coin-btn" data-act="bcoinrm" data-i="${i}">${V.coinSVG(v)}</button>`).join("")
          : `<span class="muted small">Noch leer</span>`}</div>
        ${b.coins.length ? `<p class="small">Summe: <b>${(() => { const t = b.coins.reduce((a, c) => a + c, 0); return t >= 100 ? (t / 100).toLocaleString("de-AT") + " €" : t + " c"; })()}</b></p>` : ""}
        <div class="row left"><select id="b_mkind" class="field auto"><option value="total" ${b.moneyKind === "total" ? "selected" : ""}>Wie viel Geld ist das?</option>
          <option value="missing" ${b.moneyKind === "missing" ? "selected" : ""}>Wie viel fehlt auf 1 €?</option></select>
          <button class="btn" data-act="baddmoney">＋ Geld-Aufgabe hinzufügen</button></div></div>

      <div class="card"><h3>📋 Aufgaben in dieser Übung (${b.tasks.length})</h3>
        ${b.tasks.length ? `<ol class="task-list">${b.tasks.map((t, i) => taskPreview(t, i).replace('data-act="rmtask"', 'data-act="brm"')).join("")}</ol>` : `<p class="muted">Noch keine Aufgaben.</p>`}
        <div class="row left"><button class="btn ghost" data-act="bcancel">Abbrechen</button><button class="btn big" data-act="bsave">💾 Übung speichern</button></div></div>`;
    ["b_h", "b_m"].forEach((id) => document.getElementById(id).addEventListener("change", () => {
      syncBuilder(); document.getElementById("b_clock").innerHTML = V.clockSVG(S.builder.h, S.builder.m);
    }));
  }

  // ------------------------------------------------------------------ Klicks
  document.addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-act]");
    if (!el) { if (ev.target === $overlay && !$overlay.querySelector(".busy,.reveal")) hideOverlay(); return; }
    const act = el.dataset.act, d = el.dataset;
    try {
      if (Hof.owns(act)) { await Hof.action(act, d, el); return; }
      switch (act) {
        case "reload": location.reload(); break;
        case "mute": S.muted = !S.muted; store("mk_muted", S.muted ? "1" : "0"); if (S.muted && "speechSynthesis" in window) speechSynthesis.cancel(); render(); break;
        case "starter": document.querySelectorAll(".starter-cat").forEach((b) => b.classList.toggle("on", b === el)); sfx.tap(); break;
        case "createprofile": await createProfile(); break;
        case "close": hideOverlay(); if (["cats", "shop", "home", "result", "room"].includes(S.view)) render(); break;
        case "nav":
          hideOverlay();
          if (d.v === "parent") { if (S.pin) { S.view = "parent"; await loadAdmin(); render(); } else pinDialog(); break; }
          S.view = d.v; render(); break;
        case "petfav": { const fc = favCat(); if (!fc.cat) break; catTap(fc.cat.id); el.innerHTML = catImg(fc.cat, { mood: "joy", cls: "cat-lg jump" }); setTimeout(() => S.view === "home" && !document.querySelector("#overlay:not(.hidden)") && render(), 1400); break; }
        case "feed": feedCat(d.id) && (checkAchievements(), openCat(d.id)); break;
        case "feedall": feedAll(); break;
        case "sardine": feedCat(d.id, false, true) && (checkAchievements(), openCat(d.id)); break;
        case "brush": brushCat(d.id); break;
        case "treat": treatCat(d.id); break;
        case "buyfood": buyFood(d.id); break;
        case "buyitem": buyItem(d.id); break;
        case "buyfor": assignItem(d.cat, d.id); break;
        case "pickmod": levelPicker("module", d.key); break;
        case "pickmix": levelPicker("mix"); break;
        case "startlevel": hideOverlay(); startGame(d.kind === "mix" ? { kind: "mix", level: Number(d.lv) } : { kind: "module", key: d.key, level: Number(d.lv) }); break;
        case "playretry": startGame({ kind: "retry" }); break;
        case "packmenu": packMenu(Number(d.id)); break;
        case "packplay": { hideOverlay(); const p = S.boot.packs.find((x) => x.id === Number(d.id)); if (p) startGame({ kind: "pack", pack: p, test: d.test === "1" }); break; }
        case "again": startGame(S.result.mode); break;
        case "say": { const t = S.game.tasks[S.game.idx]; speak(speakable(t) + (S.game.feedback === "hint" && t.hint ? ". Tipp: " + t.hint : "")); break; }
        case "key": {
          const g = S.game; if (g.locked) break;
          if (d.k === "del") g.input = g.input.slice(0, -1);
          else if (d.k === "ok") { if (g.input) submit(g.input); break; }
          else if (d.k === ",") { if (!g.input.includes(",")) g.input = (g.input || "0") + ","; }
          else if (g.input.length < (g.tasks[g.idx].decimal ? 6 : 4)) g.input = (g.input === "0" ? "" : g.input) + d.k;
          sfx.tap(); render(); break;
        }
        case "choice": submit(d.c); break;
        case "fcell": { const g = S.game; if (g && g.fig && !g.locked) { g.fig.active = Number(d.i); g.fig.fresh = true; sfx.tap(); render(); } break; }
        case "fkey": figKey(d.k); break;
        case "next": nextTask(); break;
        case "quit":
          if (S.game.mode.trial) { S.game = null; askPinAgain(); break; }
          if (S.game.idx === 0 || confirm("Runde wirklich beenden? Die Fischlein dieser Runde gehen verloren.")) { S.game = null; S.view = "home"; saveState(); render(); }
          break;
        case "opencat": openCat(d.id); break;
        case "pet": pet(el); break;
        case "wear": { const o = st().cats.find((c) => c.id === d.id); o.acc = o.acc || {}; if (d.acc) o.acc[d.slot] = d.acc; else delete o.acc[d.slot]; saveState(); openCat(d.id); sfx.tap(); break; }
        case "shoptab": S.shopTab = d.k; render(); break;
        case "opengift": openGift(); break;
        case "setfav": st().fav = d.id; saveState(); openCat(d.id); render(); break;
        case "buybasket": buyBasket(); break;
        case "cattab": S.catTab = d.k; render(); break;
        case "train": st().trainee = d.id; saveState(); toast(`🎓 Ab jetzt trainierst du ${Cats.byId(d.id).name}!`); openCat(d.id); break;
        case "trick": {
          const tgt = d.target ? document.getElementById(d.target) : $overlay.querySelector(".cat-detail .trick-wrap");
          performTrick(tgt, d.t); meow(1.2); break;
        }
        case "roomcat": roomCatTap(el, d.id); break;
        case "roomedit": S.roomEdit = !S.roomEdit; render(); break;
        case "roomtab": S.roomTab = d.k; render(); break;
        case "roomplace": { const r = st().room; if (d.id) r.placed[d.spot] = d.id; else delete r.placed[d.spot]; saveState(); sfx.tap(); render(); break; }
        case "roombuy": roomBuy(d.id); break;
        case "roomshuffle": S.roomPick = null; render(); break;
        case "showopen": showDialog(); break;
        case "showstart": hideOverlay(); startGame({ kind: "mix", level: mixLevel(), show: d.id, n: 8 }); break;
        // Eltern
        case "leaveparent": S.view = S.profile ? "home" : "profiles"; S.pin = null; await refreshBoot(); render(); break;
        case "ptab": S.parentTab = d.k; renderParent(); break;
        case "pprof": S.parentProfile = Number(d.id); renderParent(); break;
        case "gift": await api(`/api/admin/profiles/${d.id}/gift`, { json: { fish: Number(d.n) } }); await loadAdmin(); await refreshBoot(); toast(`${d.n} Fischlein verschenkt 🐟`); renderParent(); break;
        case "rmfile": S.files.splice(Number(d.i), 1); pSheet(); break;
        case "uploadsheet": await uploadSheet(); break;
        case "togglechip": el.classList.toggle("on"); break;
        case "radiochip": el.parentElement.querySelectorAll(".chip").forEach((b) => b.classList.toggle("on", b === el)); break;
        case "aigenerate": await aiGenerate(); break;
        case "openpack": await openPack(Number(d.id)); break;
        case "rmtask": S.openPack.tasks.splice(Number(d.i), 1); el.closest("ol").innerHTML = S.openPack.tasks.map(taskPreview).join(""); break;
        case "savepack": await savePack(d.active !== "1"); break;
        case "deletepack":
          if (confirm("Dieses Lernpaket löschen?")) { await api(`/api/admin/packs/${d.id}`, { method: "DELETE" }); hideOverlay(); await loadAdmin(); await refreshBoot(); renderParent(); }
          break;
        case "trypack": {
          if (!S.profile) { toast("Bitte zuerst ein Kinderprofil anlegen."); break; }
          hideOverlay(); S.view = "home";
          startGame({ kind: "pack", pack: S.openPack, trial: true }); break;
        }
        // Baukasten
        case "bnew": S.builder = newBuilder(); pBuilder(); break;
        case "bedit": await editBuilder(Number(d.id)); break;
        case "bcancel": S.builder = null; pBuilder(); break;
        case "bemoji": syncBuilder(); S.builder.emoji = d.e; pBuilder(); break;
        case "baddcalc": addCalcs(); break;
        case "baddclock": addClock(); break;
        case "bcoin": syncBuilder(); S.builder.coins.push(Number(d.v)); sfx.coin(); pBuilder(); break;
        case "bcoinrm": syncBuilder(); S.builder.coins.splice(Number(d.i), 1); pBuilder(); break;
        case "baddmoney": addMoney(); break;
        case "brm": syncBuilder(); S.builder.tasks.splice(Number(d.i), 1); pBuilder(); break;
        case "bsave": await saveBuilder(); break;
        case "bstats": await loadAdmin(); packStatsDialog(Number(d.id)); break;
        case "renamepack": await renamePackDialog(Number(d.id)); break;
        case "rnemoji": S.renaming.emoji = d.e; document.querySelectorAll(".rn-emojis .chip").forEach((b) => b.classList.toggle("on", b === el)); break;
        case "rnsave": await renamePackSave(); break;
        case "bdelete":
          if (confirm("Diese Übung löschen?")) { await api(`/api/admin/packs/${d.id}`, { method: "DELETE" }); await loadAdmin(); await refreshBoot(); pBuilder(); }
          break;
        case "btry": {
          if (!S.profile) { toast("Bitte zuerst ein Kinderprofil anlegen."); break; }
          const p = S.admin.packs.find((x) => x.id === Number(d.id));
          const full = await api(`/api/admin/packs/${d.id}`);
          S.view = "home"; startGame({ kind: "pack", pack: Object.assign({}, p, full), trial: true }); break;
        }
        case "savesettings": {
          const modules = [...document.querySelectorAll(".s_mod:checked")].map((x) => x.value);
          const levels = {}; document.querySelectorAll(".s_lv").forEach((x) => { if (x.value) levels[x.dataset.k] = Number(x.value); });
          await saveSettings({ daily_goal: Number(document.getElementById("s_goal").value), session_len: Number(document.getElementById("s_len").value),
            tts_auto: document.getElementById("s_tts").checked, modules, levels });
          break;
        }
        case "savekey": {
          const extra = { model: document.getElementById("s_model").value };
          const k = document.getElementById("s_key").value.trim(); if (k) extra.api_key = k;
          await saveSettings(extra); renderParent(); break;
        }
        case "testai": {
          toast("Teste Verbindung …", 8000);
          try { const r = await api("/api/admin/test-ai", { method: "POST", json: {} }); toast("✅ KI antwortet: " + r.reply, 5000); }
          catch (e) { toast("❌ " + e.message, 8000); }
          break;
        }
        case "backup": {
          const blob = new Blob([window.LocalBackup.export()], { type: "application/json" });
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
          a.download = `mathe-kaetzchen-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          break;
        }
        case "savepin": {
          const pin = document.getElementById("s_pin").value.trim();
          try { await api("/api/admin/settings", { json: { new_pin: pin } }); S.pin = pin; await refreshBoot(); toast("PIN geändert ✅"); }
          catch (e) { toast(e.message); }
          break;
        }
        case "renamechild": {
          const name = (document.getElementById("s_cname").value || "").trim();
          if (!name) { toast("Bitte einen Namen eingeben."); break; }
          await api(`/api/admin/profiles/${d.id}`, { json: { name } }); await loadAdmin(); await refreshBoot(); toast("Name geändert ✅"); break;
        }
        case "delprofile":
          if (confirm("Wirklich alles zurücksetzen? Kätzchen, Fischlein und Fortschritt werden gelöscht.")) {
            await api(`/api/admin/profiles/${d.id}`, { method: "DELETE" });
            if (S.profile && S.profile.id === Number(d.id)) S.profile = null;
            S.parentProfile = null; await loadAdmin(); await refreshBoot(); renderParent();
          }
          break;
      }
    } catch (e) { console.error(e); toast(e.message || "Fehler"); }
  });

  document.addEventListener("change", async (ev) => {
    const el = ev.target;
    if (el.dataset && el.dataset.act === "packactive") {
      await api(`/api/admin/packs/${el.dataset.id}`, { json: { active: el.checked } });
      await loadAdmin(); await refreshBoot(); toast(el.checked ? "Für das Kind sichtbar" : "Ausgeblendet");
    }
  });

  // Tastatur (am PC)
  document.addEventListener("keydown", (ev) => {
    if (S.view === "hofgame") { if (ev.target.tagName !== "INPUT") Hof.key(ev); return; }
    if (S.view !== "game" || !S.game || ev.target.tagName === "INPUT") return;
    const t = S.game.tasks[S.game.idx];
    if (S.game.feedback === "solution" && ev.key === "Enter") return nextTask();
    if (t.type === "figure") {
      if (/^\d$/.test(ev.key)) figKey(ev.key); else if (ev.key === "Backspace") figKey("del");
      else if (ev.key === "Enter") figKey("ok"); else if (ev.key === "Tab" || ev.key === "ArrowRight") { ev.preventDefault(); figKey("next"); }
      return;
    }
    if (!usesKeypad(t)) return;
    const g = S.game; if (g.locked) return;
    if (/^\d$/.test(ev.key) && g.input.length < (t.decimal ? 6 : 4)) { g.input = (g.input === "0" ? "" : g.input) + ev.key; render(); }
    else if ((ev.key === "," || ev.key === ".") && t.decimal && !g.input.includes(",")) { g.input = (g.input || "0") + ","; render(); }
    else if (ev.key === "Backspace") { g.input = g.input.slice(0, -1); render(); }
    else if (ev.key === "Enter" && g.input) submit(g.input);
  });

  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  }

  // ------------------------------------------------------------------ Reiterhof (Einmaleins mit Pferden)
  function hofCount(question, answer, correct, first, given) {
    const s = st();
    if (correct) {
      s.total_correct++; S.profile.today_correct++;
      if (s.last_day !== today()) {
        s.streak = s.last_day === yesterday() ? s.streak + 1 : 1;
        s.last_day = today(); s.best_streak = Math.max(s.best_streak, s.streak);
      }
    }
    saveState();
    api("/api/attempts", { json: { profile_id: S.profile.id, items: [{ module: "einmaleins", skill: "reiterhof", correct, first_try: first, question, answer, given }] } }).catch(() => {});
  }
  Hof.mount({
    st, saveState, speak, sfx, esc, toast, showOverlay, hideOverlay, confetti, today, countCorrect: hofCount,
    app: () => $app, view: () => S.view, render: () => render(),
    setView: (v) => { hideOverlay(); S.view = v; render(); window.scrollTo(0, 0); },
  });

  boot();
})();
