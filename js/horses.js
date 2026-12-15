/* Reiterhof – Pferderassen, Pferde-Grafiken (SVG) und die Helferinnen Bibi & Tina (selbst gezeichnet). */
(function () {
  "use strict";

  // Eine Rasse pro Malreihe (Freischalt-Reihenfolge wie im Buch: 2, 10, 5 zuerst)
  const BREEDS = [
    { id: "haflinger", row: 2, name: "Haflinger", coat: "#d9a25c", mane: "#f8ecc8", hoof: "#5a4030", blaze: true, maneLen: 1,
      fact: "Haflinger kommen aus Tirol. Man erkennt sie am goldbraunen Fell und der hellen Mähne." },
    { id: "lipizzaner", row: 10, name: "Lipizzaner", coat: "#f1f2f4", mane: "#dfe2e8", hoof: "#8a8f99", muzzle: "#b9a7ac", maneLen: 1.4,
      fact: "Lipizzaner tanzen in der Spanischen Hofreitschule in Wien. Die Fohlen sind dunkel und werden erst später weiß!" },
    { id: "friese", row: 5, name: "Friese", coat: "#2a2a33", mane: "#17171d", hoof: "#111", maneLen: 1.9, feather: "#17171d",
      fact: "Friesen sind pechschwarz und haben eine lange, wellige Mähne – wie Pferde aus dem Märchen." },
    { id: "shetty", row: 1, name: "Shetlandpony", coat: "#7b4a2d", mane: "#3a2418", hoof: "#3a2a20", pony: true, maneLen: 1.3, pattern: "pinto",
      fact: "Shetlandponys sind klein, aber sehr stark und schlau. Sie kommen von Inseln im kalten Norden." },
    { id: "islaender", row: 4, name: "Isländer", coat: "#e5c486", mane: "#fffaf0", hoof: "#6b5640", pony: true, maneLen: 1.6,
      fact: "Islandpferde haben eine extra Gangart: den Tölt. Da wackelt der Reiter fast gar nicht!" },
    { id: "tinker", row: 3, name: "Tinker", coat: "#2f2c30", mane: "#f4f1ea", hoof: "#5b5350", maneLen: 1.7, pattern: "pinto", feather: "#f4f1ea", heavy: true,
      fact: "Tinker sind gescheckt und haben buschige Haare an den Hufen – den Behang." },
    { id: "appaloosa", row: 6, name: "Appaloosa", coat: "#f3ebdc", mane: "#7a3f22", hoof: "#4a3a30", muzzle: "#c9a99a", pattern: "leopard", maneLen: 0.8,
      fact: "Appaloosas haben Tupfen wie ein Leopard – jedes Pferd hat ein anderes Muster." },
    { id: "araber", row: 9, name: "Araber", coat: "#b8bcc6", mane: "#eceef2", hoof: "#5b5f68", pattern: "dapple", arab: true, maneLen: 1.2,
      fact: "Araber sind schnell und ausdauernd. Sie tragen den Schweif beim Laufen hoch wie eine Fahne." },
    { id: "noriker", row: 8, name: "Noriker", coat: "#9c9ea3", mane: "#141416", hoof: "#55565c", points: "#18181b", heavy: true, maneLen: 1.5, feather: "#18181b",
      fact: "Noriker sind kräftige Pferde aus den österreichischen Bergen. Sie können schwere Baumstämme ziehen – und haben oft schwarze „Stiefel“." },
    { id: "mustang", row: 7, name: "Mustang", coat: "#c99a5b", mane: "#231a14", hoof: "#231a14", points: "#2b1f17", stripe: true, maneLen: 1.6, wild: true,
      fact: "Mustangs leben wild in Amerika und galoppieren in großen Herden über die Prärie." },
  ];
  // Sonderpferde
  const SPECIAL = [
    { id: "einhorn", name: "Einhorn Glitzerstern", coat: "#ffffff", mane: "rainbow", hoof: "#f5c542", horn: true, maneLen: 1.8, special: true,
      unlock: "Alle 10 Reihen mit 3 Sternen", fact: "Ein Zauberpferd! Es erscheint nur bei echten Einmaleins-Profis." },
    { id: "sternpferd", name: "Sternenpferd", coat: "#2b2f6b", mane: "#c4b5fd", hoof: "#f5c542", pattern: "stars", maneLen: 1.8, special: true,
      unlock: "100 Aufgaben ganz sicher", fact: "Es galoppiert nachts über die Milchstraße – nur wer jede Malaufgabe sicher kann, darf es reiten." },
  ];
  const ALL = BREEDS.concat(SPECIAL);
  const ROW_ORDER = [2, 10, 5, 1, 4, 3, 6, 9, 8, 7];
  const byId = (id) => ALL.find((b) => b.id === id);
  const byRow = (r) => BREEDS.find((b) => b.row === r);
  const STAGES = { 1: "Fohlen", 2: "Jungpferd", 3: "Pferd" };

  // Pferde-Zubehör (für alle eigenen Pferde)
  const HORSE_ITEMS = [
    { id: "halfter", name: "Rosa Halfter", emoji: "🎀", price: 10, kind: "horse" },
    { id: "schleife", name: "Turnier-Schleife", emoji: "🏵️", price: 15, kind: "horse" },
    { id: "decke", name: "Blaue Pferdedecke", emoji: "🟦", price: 20, kind: "horse" },
    { id: "kranz", name: "Blumenkranz", emoji: "🌼", price: 25, kind: "horse" },
    { id: "glitzer", name: "Glitzer-Hufe", emoji: "✨", price: 30, kind: "horse" },
    { id: "hufeisen", name: "Glücksklee", emoji: "🍀", price: 10, kind: "stall" },
    { id: "heunetz", name: "Heunetz", emoji: "🌾", price: 15, kind: "stall" },
    { id: "laterne", name: "Stall-Laterne", emoji: "🏮", price: 20, kind: "stall" },
    { id: "blumen", name: "Blumenkasten", emoji: "🌷", price: 25, kind: "stall" },
    // v17: mehr Auswahl
    { id: "zopfband", name: "Mähnen-Zopfbänder", emoji: "🎗️", price: 20, kind: "horse" },
    { id: "gamaschen", name: "Bunte Gamaschen", emoji: "🧦", price: 25, kind: "horse" },
    { id: "haube", name: "Ohren-Mütze", emoji: "🧢", price: 30, kind: "horse" },
    { id: "rosadecke", name: "Rosa Glitzerdecke", emoji: "💗", price: 35, kind: "horse", group: "decke" },
    { id: "sattel", name: "Reitsattel", emoji: "🏇", price: 45, kind: "horse" },
    { id: "krone", name: "Prinzessinnen-Krone", emoji: "👑", price: 60, kind: "horse" },
    { id: "sternendecke", name: "Sternen-Decke", emoji: "🌌", price: 70, kind: "horse", group: "decke" },
    { id: "eimer", name: "Wassereimer", emoji: "🪣", price: 10, kind: "stall" },
    { id: "hahn", name: "Hofhahn", emoji: "🐓", price: 30, kind: "stall" },
    { id: "katze", name: "Stallkatze", emoji: "🐈", price: 35, kind: "stall" },
    { id: "apfelbaum", name: "Apfelbaum", emoji: "🌳", price: 40, kind: "stall" },
    { id: "christbaum", name: "Christbaum", emoji: "🎄", price: 40, kind: "stall" },
    { id: "hund", name: "Hofhund", emoji: "🐕", price: 50, kind: "stall" },
    { id: "pokal", name: "Pokal-Regal", emoji: "🏆", price: 60, kind: "stall" },
    { id: "kutsche", name: "Hof-Kutsche", emoji: "🛞", price: 80, kind: "stall" },
    // Leckerlis: immer wieder kaufbar, schenken Herzen
    { id: "zucker", name: "Zuckerstück", emoji: "🧊", price: 2, kind: "treat", hearts: 1 },
    { id: "apfel", name: "Apfel", emoji: "🍎", price: 3, kind: "treat", hearts: 1 },
    { id: "muesli", name: "Pferdemüsli", emoji: "🥣", price: 4, kind: "treat", hearts: 1 },
    { id: "kuchen", name: "Karottenkuchen", emoji: "🎂", price: 8, kind: "treat", hearts: 2 },
  ];

  // ------------------------------------------------------------------ Farb-Hilfen
  function shade(hex, amt) {
    const h = hex.replace("#", ""), f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(f, 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const v = amt < 0 ? c * (1 + amt) : c + (255 - c) * amt;
      return Math.max(0, Math.min(255, Math.round(v)));
    });
    return "#" + ch.map((c) => c.toString(16).padStart(2, "0")).join("");
  }
  let uid = 0;
  const RAINBOW = ["#f87171", "#fb923c", "#facc15", "#4ade80", "#60a5fa", "#a78bfa"];

  // ------------------------------------------------------------------ Pferd zeichnen (flacher Vektor-Stil, seitlich, schaut nach rechts)
  // opts: stage 1..3, silhouette, acc {halfter,decke,kranz,glitzer,schleife}, cls, mood ("happy"|"joy"|"sleep")
  function horseSVG(b, opts) {
    if (typeof b === "string") b = byId(b);
    opts = opts || {};
    const id = "h" + (++uid);
    const stage = opts.stage || 3, sil = !!opts.silhouette, acc = opts.acc || {};
    const foal = stage === 1, young = stage === 2;
    // Proportionen: k = Beinlänge, sx/sy = Rumpf, hk = Kopf
    let k = 1, sx = 1, sy = 1, hk = 1, lw = 1;
    if (b.pony) { k = 0.7; sx = 0.94; sy = 1.06; hk = 1.06; lw = 1.12; }
    if (b.heavy) { k = 0.9; sx = 1.04; sy = 1.12; lw = 1.35; }
    if (b.arab) { sy = 0.94; lw = 0.9; }
    if (young) { sx *= 0.88; sy *= 0.88; k *= 0.95; hk *= 1.08; lw *= 0.92; }
    if (foal) { sx *= 0.72; sy *= 0.74; k *= 0.93; hk *= 1.28; lw *= 0.8; }
    const G = 172, dy = 76 * (1 - k);
    const X = (x) => 100 + (x - 100) * sx;
    const coat = sil ? "#d9cbb8" : (foal && b.id === "lipizzaner" ? "#7d7880" : b.coat);
    const n = parseInt(coat.slice(1), 16), lum = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
    const dark = shade(coat, lum < 70 ? 0.12 : -0.16), light = shade(coat, 0.22);
    const far = shade(coat, lum < 70 ? 0.08 : -0.2);
    const ol = !sil && lum > 200 ? ` stroke="${shade(coat, -0.28)}" stroke-width="1.2" stroke-linejoin="round"` : "";
    const maneCol = sil ? "#c9b8a0" : b.mane, rainbow = maneCol === "rainbow", mc = rainbow ? RAINBOW[4] : maneCol;
    const hoof = sil ? "#bfae96" : (acc.glitzer ? "#f5c542" : b.hoof);
    const out = [], defs = [];
    defs.push(`<clipPath id="${id}lo"><rect x="0" y="${G - 46 * k}" width="220" height="60"/></clipPath>`);
    defs.push(`<clipPath id="${id}ga"><rect x="0" y="${G - 30 * k}" width="220" height="${21 * k}"/></clipPath>`);
    defs.push(`<clipPath id="${id}so"><rect x="0" y="${G - 20 * k}" width="220" height="30"/></clipPath>`);

    // Beine (Koordinaten des erwachsenen Pferds, vertikal auf Beinlänge skaliert)
    const front = (x) => `M${x - 9},96 L${x + 8},96 L${x + 5},134 L${x + 4},157 L${x + 6},164 L${x + 7},172 L${x - 6},172 L${x - 5},164 L${x - 4},157 L${x - 6},134 Z`;
    const hind = (x) => `M${x - 16},88 L${x + 13},90 L${x + 6},118 L${x + 1},136 L${x + 2},157 L${x + 4},164 L${x + 5},172 L${x - 8},172 L${x - 6},164 L${x - 6},157 L${x - 10},136 L${x - 9},118 Z`;
    const legT = (x) => `translate(${X(x)},${G}) scale(${lw},${k}) translate(${-x},${-G})`;
    const leg = (x, isFront, isFar, sock) => {
      const d = isFront ? front(x) : hind(x), T = legT(x);
      let o = `<g transform="${T}"><path d="${d}" fill="${isFar ? far : coat}"${ol}/>`;
      if (b.pattern === "leopard" && !sil) [[0, 110, 2.2], [-3, 124, 1.8], [2, 146, 1.6]].forEach(([dx, yy, r]) => { o += `<circle cx="${x + dx}" cy="${yy}" r="${r}" fill="#8a4a2a"/>`; });
      o += `</g>`;
      if (b.points && !sil) o += `<g clip-path="url(#${id}lo)"><path d="${d}" fill="${isFar ? shade(b.points, -0.15) : b.points}" transform="${T}"/></g>`;
      if (sock && !sil) o += `<g clip-path="url(#${id}so)"><path d="${d}" fill="#f7f3ea" transform="${T}"/></g>`;
      if (acc.gamaschen && !sil) o += `<g clip-path="url(#${id}ga)"><path d="${d}" fill="${isFar ? "#db2777" : "#f472b6"}" transform="${T}"/></g>`;
      const hx = isFront ? x : x - 1;
      const fe = b.feather && !sil && !foal ? `<path d="M${hx - 10},170 Q${hx - 9},152 ${hx},150 Q${hx + 9},152 ${hx + 11},170 Q${hx + 4},166 ${hx},170 Q${hx - 4},165 ${hx - 10},170 Z" fill="${isFar ? shade(b.feather, lum < 70 ? 0.06 : -0.1) : b.feather}"/>` : "";
      o += `<g transform="${T}">${fe}<path d="M${hx - 6.5},166 L${hx + 6.5},166 L${hx + 7.5},172 L${hx - 6.5},172 Z" fill="${isFar ? shade(hoof, -0.15) : hoof}"/></g>`;
      return o;
    };
    // Schatten
    out.push(`<ellipse cx="${X(100)}" cy="${G + 2}" rx="${70 * sx}" ry="4.5" fill="rgba(60,40,20,.13)"/>`);
    // ferne Beine
    out.push(leg(74, false, true, false), leg(132, true, true, false));

    // ---- Rumpf-Gruppe (Rumpf, Hals, Kopf, Mähne, Schweif)
    const body = `M46,76 C50,66 70,63 90,71 C104,77 118,71 128,62 C140,52 150,36 157,25 L171,40 C164,56 158,72 156,88 C156,98 152,106 146,110 C120,117 92,117 74,111 C62,113 52,109 46,100 C40,92 40,82 46,76 Z`;
    const g = [];
    defs.push(`<clipPath id="${id}b"><path d="${body}"/></clipPath>`);
    // Schweif
    const tl = foal ? 0.55 : (b.maneLen > 1.5 ? 1.12 : 1);
    if (b.arab && !foal) g.push(`<path d="M47,74 C38,64 28,70 28,88 C28,108 32,128 40,${88 + 54 * tl} C42,124 44,100 51,84 Z" fill="${rainbow ? RAINBOW[0] : shade(mc, -0.05)}"/>`);
    else if (rainbow) RAINBOW.forEach((c, i) => g.push(`<path d="M${47 - i * 0.6},${76 + i * 1.5} C${36 - i},${84 + i} ${32 - i},${104} ${34 - i * 0.4},${86 + 64 * tl - i * 2}" stroke="${c}" stroke-width="4.2" fill="none" stroke-linecap="round"/>`));
    else g.push(`<path d="M47,75 C36,80 31,100 33,${76 + 54 * tl} C34,${84 + 64 * tl} 39,${80 + 74 * tl} 45,${78 + 76 * tl} C44,${72 + 60 * tl} 45,112 51,92 Z" fill="${shade(mc, -0.04)}"/>`,
      `<path d="M44,82 C38,96 37,${86 + 34 * tl} 40,${80 + 60 * tl}" stroke="${shade(mc, lum < 70 && mc === b.mane && parseInt(mc.slice(1), 16) < 0x333333 ? 0.18 : -0.18)}" stroke-width="1.5" fill="none" opacity=".6"/>`);
    // Rumpf + Muskel-Schattierung
    if (ol) g.push(`<path d="${body}" fill="none"${ol.replace("1.2", "2.4")}/>`);
    g.push(`<path d="${body}" fill="${coat}"/>`);
    const pat = [];
    if (!sil) {
      pat.push(`<ellipse cx="66" cy="86" rx="23" ry="21" fill="${light}" opacity=".22"/>`);
      pat.push(`<ellipse cx="139" cy="88" rx="16" ry="21" fill="${dark}" opacity=".18"/>`);
      pat.push(`<ellipse cx="100" cy="114" rx="34" ry="7" fill="${dark}" opacity=".15"/>`);
      if (b.pattern === "pinto") {
        const pc = "#f7f3ea";
        pat.push(`<path d="M74,72 C88,66 100,72 104,86 C108,100 98,112 84,114 L66,112 C70,100 64,84 74,72 Z" fill="${pc}"/>`);
        pat.push(`<path d="M134,70 C142,58 150,48 156,38 L166,48 C160,62 156,78 150,92 C142,90 134,82 134,70 Z" fill="${pc}"/>`);
      } else if (b.pattern === "leopard") {
        [[56, 80, 3], [66, 92, 2.6], [78, 78, 2.4], [86, 96, 3], [96, 84, 2.2], [104, 102, 2.6], [114, 80, 2.4], [122, 96, 2.8], [132, 74, 2.2], [140, 92, 2.4], [148, 60, 2], [150, 80, 2.2], [72, 104, 2.2], [60, 98, 2], [110, 92, 1.8], [92, 108, 2], [128, 106, 2], [142, 48, 1.8]]
          .forEach(([x, y, r]) => pat.push(`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.85}" fill="#8a4a2a"/>`));
      } else if (b.pattern === "dapple") {
        for (let i = 0; i < 16; i++) pat.push(`<circle cx="${54 + (i % 6) * 15 + (Math.floor(i / 6) % 2) * 7}" cy="${78 + Math.floor(i / 6) * 11}" r="${3.4 + (i % 3) * 0.8}" fill="${shade(b.coat, 0.3)}" opacity=".75"/>`);
      } else if (b.pattern === "stars") {
        [[60, 82], [84, 96], [104, 80], [124, 98], [140, 70], [74, 104], [116, 88]].forEach(([x, y], i) =>
          pat.push(`<path transform="translate(${x},${y}) scale(${i % 2 ? 0.45 : 0.65})" d="M0,-7 L2,-2 7,-2 3,1.5 4.5,7 0,3.6 -4.5,7 -3,1.5 -7,-2 -2,-2z" fill="#fde68a"/>`));
      }
      if (b.stripe) pat.push(`<path d="M128,64 C110,74 96,72 82,68 C70,65 56,67 48,74" stroke="${shade(b.coat, -0.45)}" stroke-width="2.6" fill="none"/>`);
      g.push(`<g clip-path="url(#${id}b)">${pat.join("")}</g>`);
    }
    // Decke
    const rug = (fill, trim, seam) => `<path d="M74,70 C90,74 108,74 128,64 L134,102 C112,110 92,110 72,106 Z" fill="${fill}"/><path d="M72,103 C92,107 112,107 134,99" stroke="${trim}" stroke-width="2.6" fill="none"/><path d="M90,72 L92,108" stroke="${seam}" stroke-width="1.4"/>`;
    if (!sil && !foal) {
      if (acc.sternendecke) g.push(rug("#1e3a8a", "#facc15", "#1e40af") + [[84, 84, 0.6], [104, 92, 0.5], [118, 80, 0.55], [96, 100, 0.4], [124, 96, 0.45]].map(([x, y, s]) => `<path transform="translate(${x},${y}) scale(${s})" d="M0,-7 L2,-2 7,-2 3,1.5 4.5,7 0,3.6 -4.5,7 -3,1.5 -7,-2 -2,-2z" fill="#fde68a"/>`).join(""));
      else if (acc.rosadecke) g.push(rug("#f472b6", "#fff", "#db2777") + [[82, 82], [100, 96], [116, 84], [124, 98], [92, 90]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="#fff" opacity=".9"/>`).join(""));
      else if (acc.decke) g.push(rug("#3b82f6", "#facc15", "#2563eb"));
      if (acc.sattel) g.push(`<path d="M86,73 C98,79 112,79 124,69 L127,90 C113,97 97,97 84,93 Z" fill="#fff" stroke="#d6d3d1" stroke-width="1"/>`,
        `<path d="M92,73 C98,78 110,78 118,70 L120,80 C112,87 98,87 90,81 Z" fill="#8b4a2b"/><path d="M90,76 C87,68 92,65 96,73 Z" fill="#6b3720"/><path d="M116,71 C117,63 123,63 122,72 Z" fill="#6b3720"/>`,
        `<path d="M111,84 L113,111" stroke="#57301c" stroke-width="3"/><path d="M104,84 L104,99" stroke="#57301c" stroke-width="1.6"/><path d="M100,99 h8 l-1,4 h-6 z" fill="#a8a29e"/>`);
    }
    // Mähne
    const ml = foal ? 0.35 : (b.maneLen || 1) * (b.wild ? 1.12 : 1);
    const md = (v) => v * ml;
    if (rainbow) {
      RAINBOW.forEach((c, i) => { const t = i / 6, x1 = 157 - t * 29, y1 = 24 + t * 38; g.push(`<path d="M${x1},${y1 - 2} L${x1 - 6},${y1 + 4} L${x1 - 3 + md(4)},${y1 + md(13)} L${x1 + 4},${y1 + 4} Z" fill="${c}"/>`); });
    } else if (foal) {
      g.push(`<path d="M158,22 C150,34 140,50 127,61 L130,64 C142,54 152,40 162,27 Z" fill="${mc}"/>`);
      for (let i = 0; i < 7; i++) { const t = i / 7, x = 156 - t * 28, y = 25 + t * 36; g.push(`<path d="M${x},${y} l-3,-4 l5,1 z" fill="${mc}"/>`); }
    } else {
      g.push(`<path d="M158,20 C150,32 140,50 126,62 L${130 + md(2)},${68 + md(4)} L134,63 L${138 + md(2)},${64 + md(8)} L141,56 L${145 + md(3)},${54 + md(9)} L147,47 L${151 + md(3)},${44 + md(10)} L152,38 L${156 + md(3)},${35 + md(9)} L157,30 L${161 + md(2)},${29 + md(7)} L163,25 Z" fill="${mc}"/>`);
      g.push(`<path d="M155,26 C150,36 142,48 132,58" stroke="${shade(mc, parseInt(mc.slice(1), 16) < 0x333333 ? 0.2 : -0.15)}" stroke-width="1.4" fill="none" opacity=".55"/>`);
    }
    if (acc.zopfband && !sil) ["#f472b6", "#60a5fa", "#facc15", "#a78bfa", "#f472b6"].forEach((c, i) => {
      const t = 0.12 + i * 0.18, x = 157 - t * 29 + 3, y = 27 + t * 36 + (foal ? 0 : 3);
      g.push(`<g transform="translate(${x},${y}) rotate(35)"><path d="M0,0 L-4,-3 L-4,3 Z M0,0 L4,-3 L4,3 Z" fill="${c}"/><circle r="1.3" fill="${shade(c, -0.25)}"/></g>`);
    });
    // Kopf
    const mz = sil ? coat : (b.muzzle || shade(coat, lum < 70 ? 0.1 : lum > 200 ? -0.35 : -0.22));
    const face = b.arab && !foal ? "C178,32 182,48 191,57" : "C178,30 186,44 191,56";
    const head = `M155,25 C159,17 168,17 172,21 ${face} C194,62 192,68 186,70 C180,71 176,67 172,62 C166,56 160,50 157,42 Z`;
    const hg = [];
    hg.push(`<path d="M160,23 L158,7 L166,20 Z" fill="${far}"/>`);
    if (ol) hg.push(`<path d="${head}" fill="none"${ol.replace("1.2", "2.4")}/>`);
    hg.push(`<path d="${head}" fill="${coat}"/>`);
    if (!sil) {
      hg.push(`<ellipse cx="165" cy="44" rx="9" ry="10" fill="${dark}" opacity=".2"/>`);
      hg.push(`<path d="M180,52 C186,54 192,58 192,63 C192,68 188,70 184,70 C179,70 176,66 175,61 Z" fill="${mz}"/>`);
      if (b.blaze) hg.push(`<path d="M168,22 C172,22 175,26 177,32 C181,42 187,50 190,57 C188,60 185,58 184,56 C178,46 172,36 168,22 Z" fill="#f7f3ea"/>`);
      if (b.star) hg.push(`<path d="M171,27 l2,-3 l2,3 l-2,3 z" fill="#f7f3ea"/>`);
      hg.push(`<ellipse cx="187" cy="59" rx="1.6" ry="2.6" fill="${shade(mz, -0.5)}" transform="rotate(-30 187 59)"/>`);
      hg.push(`<path d="M183,67 q3,1 6,-1" stroke="${shade(mz, -0.5)}" stroke-width="1.1" fill="none" stroke-linecap="round"/>`);
      if (opts.mood === "sleep") hg.push(`<path d="M169,35 q3,2 6,0" stroke="#1f1a20" stroke-width="1.6" fill="none" stroke-linecap="round"/>`);
      else {
        if (lum < 90) hg.push(`<ellipse cx="172" cy="34" rx="${foal ? 4 : 3.6}" ry="${foal ? 3.6 : 3.1}" fill="${shade(coat, 0.35)}"/>`);
        hg.push(`<ellipse cx="172" cy="34" rx="${foal ? 3.2 : 2.7}" ry="${foal ? 2.9 : 2.3}" fill="#1f1a20" transform="rotate(20 172 34)"/>`);
        hg.push(`<circle cx="173" cy="33" r="${foal ? 1 : 0.8}" fill="#fff"/>`);
        if (opts.mood === "joy") hg.push(`<path d="M168,30 q4,-3 8,0" stroke="#1f1a20" stroke-width="1" fill="none" opacity=".5"/>`);
      }
    }
    hg.push(`<path d="M163,23 L164,6 L170,20 Z" fill="${coat}"${ol}/>`);
    if (!sil) hg.push(`<path d="M164.5,19 L165,10 L168,19 Z" fill="${dark}" opacity=".5"/>`);
    // Stirnschopf
    if (rainbow) hg.push(`<path d="M162,20 C168,20 172,26 171,32 L167,27 L165,31 Z" fill="${RAINBOW[2]}"/>`);
    else hg.push(`<path d="M161,20 C167,20 172,25 171,${foal ? 26 : 32} L167,27 L165,${foal ? 27 : 31} Z" fill="${mc}"/>`);
    if (b.horn && !sil) hg.push(`<path d="M166,22 L178,-4 L172,24 Z" fill="#fde68a" stroke="#eab308" stroke-width=".8"/><path d="M168,16 L174,14 M170,10 L175,8 M172,4 L176,2" stroke="#eab308" stroke-width="1"/>`);
    if (acc.haube && !sil) hg.push(`<path d="M157,27 C158,18 168,15 175,24 L171,29 C167,24 161,24 159,30 Z" fill="#c4b5fd"/><path d="M159.5,22 L157.5,4 L167,19 Z" fill="#a78bfa"/><path d="M162.5,22 L164,3 L171.5,19 Z" fill="#a78bfa"/><path d="M158,27 C162,24 168,24 172,28" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 2" fill="none"/><circle cx="164" cy="3" r="2" fill="#f472b6"/>`);
    if (acc.krone && !sil) hg.push(`<path d="M158,19 L158.5,9 L162,14 L165.5,6 L169,14 L172.5,9 L173,19 Z" fill="#facc15" stroke="#ca8a04" stroke-width=".9" stroke-linejoin="round"/><circle cx="165.5" cy="15" r="1.7" fill="#ec4899"/><circle cx="160.5" cy="16" r="1.1" fill="#60a5fa"/><circle cx="170.5" cy="16" r="1.1" fill="#60a5fa"/>`);
    if (acc.halfter && !sil) hg.push(`<path d="M161,26 C164,38 170,50 178,58 M176,52 C181,54 187,55 191,55 M178,58 C178,62 177,66 176,68" stroke="#ec4899" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="177" cy="56" r="1.8" fill="#facc15"/>`);
    if (acc.kranz && !sil) [[158, 22, "#f472b6"], [163, 18, "#facc15"], [168, 18, "#60a5fa"], [154, 27, "#facc15"], [172, 21, "#f472b6"]].forEach(([x, y, c]) => hg.push(`<circle cx="${x}" cy="${y}" r="3" fill="${c}"/><circle cx="${x}" cy="${y}" r="1" fill="#fff7d6"/>`));
    g.push(`<g transform="translate(160,32) scale(${hk}) translate(-160,-32)">${hg.join("")}</g>`);
    if (acc.schleife && !sil && !foal) g.push(`<g transform="translate(150,84)"><path d="M-3,4 L-6,15 L-1,12 L1,17 L3,5 Z" fill="#2563eb"/><circle r="6.5" fill="#3b82f6" stroke="#facc15" stroke-width="2"/><circle r="2.6" fill="#facc15"/></g>`);
    out.push(`<g transform="translate(100,${96 + dy}) scale(${sx},${sy}) translate(-100,-96)">${g.join("")}</g>`);
    // nahe Beine (über dem Rumpf)
    out.push(leg(64, false, false, !!b.sockHind), leg(142, true, false, !!b.blaze));

    return `<svg class="horse ${opts.cls || ""}" viewBox="0 0 220 182" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${sil ? "Geheimes Pferd" : b.name}"><defs>${defs.join("")}</defs>${out.join("")}</svg>`;
  }

  // ------------------------------------------------------------------ Bibi & Tina (eigene Zeichnungen nach den Wunsch-Vorlagen)
  function helperSVG(who, opts) {
    opts = opts || {};
    const bibi = who === "bibi";
    const skin = "#ffe0c8", line = "#5b3a2e";
    const p = [];
    if (bibi) {
      // Pferdeschwanz mit roter Schleife (hinten)
      p.push(`<path d="M58,14 C70,4 86,10 84,28 C83,42 76,54 80,66 C70,58 66,44 68,32 C66,26 62,22 58,20 Z" fill="#f9d548" stroke="#d9a520" stroke-width="1"/>`);
      p.push(`<ellipse cx="50" cy="44" rx="27" ry="29" fill="#f9d548"/>`);
      // Shirt rosa + rote Weste
      p.push(`<path d="M18,100 C20,82 34,76 50,76 C66,76 80,82 82,100 Z" fill="#f9b8cf"/>`);
      p.push(`<path d="M22,100 C24,86 30,80 40,78 L46,100 Z M78,100 C76,86 70,80 60,78 L54,100 Z" fill="#e23b3b"/>`);
    } else {
      // schulterlange rote Haare
      p.push(`<path d="M22,46 C20,18 40,10 54,12 C72,14 82,28 80,48 C80,62 84,72 80,82 L70,80 L30,80 L20,82 C16,72 22,62 22,46 Z" fill="#e8643a"/>`);
      // blau-weiß gestreiftes Shirt
      p.push(`<path d="M16,100 C18,82 32,76 50,76 C68,76 82,82 84,100 Z" fill="#7cc4ea"/>`);
      p.push(`<path d="M22,88 L78,88 L80,94 L20,94 Z" fill="#f4f8fb"/><path d="M42,77 L50,84 L58,77 Z" fill="#f4f8fb"/>`);
    }
    // Hals + Gesicht
    p.push(`<rect x="44" y="66" width="12" height="12" fill="${skin}"/>`);
    p.push(`<ellipse cx="50" cy="48" rx="21" ry="24" fill="${skin}" stroke="${line}" stroke-width=".8"/>`);
    // Frisur vorne
    if (bibi) {
      p.push(`<path d="M28,44 C26,24 40,16 54,18 C66,20 74,28 72,44 C68,36 62,30 56,30 L58,36 C50,32 42,30 36,34 L38,28 C32,32 30,38 28,44 Z" fill="#f9d548" stroke="#d9a520" stroke-width=".8"/>`);
      p.push(`<path d="M56,16 C60,8 70,6 72,12 C68,14 64,16 60,20 Z M60,18 C66,22 74,24 76,18 C72,16 66,16 60,18 Z" fill="#e23b3b"/><circle cx="60" cy="17" r="3" fill="#c92a2a"/>`);
    } else {
      p.push(`<path d="M28,48 C26,24 44,14 58,18 C70,22 76,32 74,48 C70,38 64,30 54,28 C46,34 36,38 28,48 Z" fill="#e8643a" stroke="#c4471f" stroke-width=".8"/>`);
    }
    // Augen
    p.push(`<ellipse cx="42" cy="48" rx="4.2" ry="5" fill="#fff" stroke="${line}" stroke-width=".9"/><ellipse cx="58" cy="48" rx="4.2" ry="5" fill="#fff" stroke="${line}" stroke-width=".9"/>`);
    p.push(`<circle cx="43" cy="49" r="2.2" fill="#2b2230"/><circle cx="59" cy="49" r="2.2" fill="#2b2230"/>`);
    p.push(`<path d="M37,41 q5,-3 9,0 M54,41 q5,-3 9,0" stroke="${bibi ? "#c99a20" : "#b94a24"}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`);
    p.push(`<path d="M50,52 q-2,5 1,6" stroke="${line}" stroke-width="1" fill="none"/>`);
    if (bibi) [[36, 57], [39, 59], [34, 60], [62, 57], [65, 59], [60, 60]].forEach(([x, y]) => p.push(`<circle cx="${x}" cy="${y}" r=".9" fill="#c9774a"/>`));
    p.push(opts.talk ? `<path d="M43,63 q7,8 14,0 z" fill="#b83246"/>` : `<path d="M43,63 q7,5 14,0" stroke="${line}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`);
    return `<svg class="helper ${who} ${opts.cls || ""}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${bibi ? "Bibi" : "Tina"}">${p.join("")}</svg>`;
  }

  // Hufeisen-Symbol für das Raster
  function shoeSVG(cls) {
    return `<svg class="${cls || "shoe"}" viewBox="0 0 24 24"><path d="M5,20 L5,11 C5,5 19,5 19,11 L19,20 L15,20 L15,12 C15,9 9,9 9,12 L9,20 Z" fill="#b45309" stroke="#78350f" stroke-width="1"/><circle cx="7" cy="17" r=".9" fill="#fde68a"/><circle cx="17" cy="17" r=".9" fill="#fde68a"/><circle cx="7" cy="13" r=".9" fill="#fde68a"/><circle cx="17" cy="13" r=".9" fill="#fde68a"/></svg>`;
  }

  window.Horses = { BREEDS, SPECIAL, ALL, ROW_ORDER, STAGES, HORSE_ITEMS, byId, byRow, horseSVG, helperSVG, shoeSVG, shade };
})();
