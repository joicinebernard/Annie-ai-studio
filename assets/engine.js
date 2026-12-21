/* Annie Studio — moteur de montage : analyse des blancs, timeline, transitions, sous-titres, rendu vidéo. */
"use strict";

const Media = (() => {
  const cacheImg = new Map();
  function image(url) {
    if (cacheImg.has(url)) return cacheImg.get(url);
    const p = new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Image illisible")); i.src = url; });
    cacheImg.set(url, p);
    return p;
  }
  function couvrir(sw, sh, dw, dh) {
    const r = Math.max(dw / sw, dh / sh);
    const w = sw * r, h = sh * r;
    return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
  }
  async function ajuster(blob, w, h, type = "image/png") {
    const u = URL.createObjectURL(blob);
    try {
      const im = await image(u);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d");
      const f = couvrir(im.naturalWidth, im.naturalHeight, w, h);
      g.drawImage(im, f.x, f.y, f.w, f.h);
      return await new Promise(ok => c.toBlob(ok, type, 0.92));
    } finally { cacheImg.delete(u); URL.revokeObjectURL(u); }
  }
  function videoEl(url) {
    return new Promise((ok, ko) => {
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
      v.onloadedmetadata = () => ok(v);
      v.onerror = () => ko(new Error("Vidéo illisible"));
    });
  }
  async function seek(v, t) {
    return new Promise(ok => {
      const fin = () => { v.removeEventListener("seeked", fin); ok(); };
      v.addEventListener("seeked", fin);
      v.currentTime = Math.max(0, Math.min(t, (v.duration || t) - 0.05));
      setTimeout(fin, 2500);
    });
  }
  /* Extrait n images d'une vidéo et les assemble en planche contact (data URL). */
  async function planche(blob, n = 6) {
    const u = URL.createObjectURL(blob);
    try {
      const v = await videoEl(u);
      const d = v.duration || 10;
      const cols = 3, rows = Math.ceil(n / cols), cw = 360, ch = Math.round(cw * (v.videoHeight / v.videoWidth || 16 / 9));
      const c = document.createElement("canvas"); c.width = cw * cols; c.height = ch * rows;
      const g = c.getContext("2d");
      for (let i = 0; i < n; i++) {
        await seek(v, d * (i + 0.5) / n);
        g.drawImage(v, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch);
      }
      return { url: c.toDataURL("image/jpeg", 0.8), duree: d };
    } finally { URL.revokeObjectURL(u); }
  }
  return { image, couvrir, ajuster, videoEl, seek, planche };
})();

const Montage = (() => {
  const cacheRms = new Map();
  const FEN = 0.02;

  async function rms(cle, blob) {
    if (cacheRms.has(cle)) return cacheRms.get(cle);
    let res = null;
    try {
      const ab = await blob.arrayBuffer();
      const ctx = new OfflineAudioContext(1, 1, 44100);
      const buf = await ctx.decodeAudioData(ab);
      const n = Math.floor(buf.duration / FEN);
      const sr = buf.sampleRate, pas = Math.floor(sr * FEN);
      const canaux = [];
      for (let c = 0; c < buf.numberOfChannels; c++) canaux.push(buf.getChannelData(c));
      const v = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let k = i * pas; k < (i + 1) * pas; k += 2) {
          let x = 0; for (const ch of canaux) x += ch[k] || 0;
          x /= canaux.length; s += x * x;
        }
        v[i] = Math.sqrt(s / (pas / 2));
      }
      res = { v, duree: buf.duration };
    } catch (e) { res = null; }
    cacheRms.set(cle, res);
    return res;
  }

  /* sensibilite 0..1 : plus haut = coupe plus. */
  function activite(r, sensibilite = 0.5) {
    if (!r) return null;
    const tri = Array.from(r.v).sort((a, b) => a - b);
    const p95 = tri[Math.floor(tri.length * 0.95)] || 0;
    if (p95 < 0.003) return [];
    const seuil = Math.max(0.004, p95 * (0.04 + 0.16 * sensibilite));
    const zones = [];
    let deb = -1;
    for (let i = 0; i < r.v.length; i++) {
      const on = r.v[i] > seuil;
      if (on && deb < 0) deb = i;
      if (!on && deb >= 0) { zones.push([deb * FEN, i * FEN]); deb = -1; }
    }
    if (deb >= 0) zones.push([deb * FEN, r.v.length * FEN]);
    return zones.filter(z => z[1] - z[0] > 0.06);
  }

  /* Segments conservés : coupe les blancs aux bords, et les pauses longues à l'intérieur. */
  function segments(duree, act, { couper = true, pauseMax = 1.0, marge = 0.15 } = {}) {
    if (!couper || !act || !act.length) return [[0, duree]];
    const z = act.map(([a, b]) => [Math.max(0, a - marge), Math.min(duree, b + marge)]);
    const fus = [z[0].slice()];
    for (let i = 1; i < z.length; i++) {
      const der = fus[fus.length - 1];
      if (z[i][0] - der[1] < pauseMax) der[1] = Math.max(der[1], z[i][1]); else fus.push(z[i].slice());
    }
    const total = fus.reduce((s, [a, b]) => s + b - a, 0);
    if (total < Math.min(1.2, duree * 0.3)) return [[0, duree]];
    return fus;
  }

  function repartirMots(texte, zones) {
    const mots = String(texte || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    if (!mots.length || !zones.length) return [];
    const poids = mots.map(m => m.length + 2), tot = poids.reduce((a, b) => a + b, 0);
    const dureeZ = zones.reduce((s, [a, b]) => s + b - a, 0);
    const out = [];
    let acc = 0;
    const pos = x => { let r = x; for (const [a, b] of zones) { if (r <= b - a) return a + r; r -= b - a; } return zones[zones.length - 1][1]; };
    mots.forEach((m, i) => {
      const s = pos(acc / tot * dureeZ); acc += poids[i];
      const e = pos(acc / tot * dureeZ);
      out.push({ w: m, s, e });
    });
    return out;
  }

  /* Construit la timeline à partir des scènes validées. */
  function construire(scenes, { dureeTrans = 0.5, motsParBloc = 3, surcouches = [] } = {}) {
    const items = [];
    const mots = [];
    const textes = [];
    let t = 0;
    scenes.forEach((sc, si) => {
      const segs = sc.segs && sc.segs.length ? sc.segs : [[0, sc.duree || 5]];
      const debutScene = items.length;
      segs.forEach(([a, b], k) => {
        let trans = { type: "cut", dur: 0 };
        if (items.length && k === 0) {
          const ty = sc.transition || "fade";
          trans = { type: ty, dur: ty === "cut" ? 0 : Math.min(dureeTrans, (b - a) / 2, (items[items.length - 1].dur) / 2) };
        }
        const start = items.length ? t - trans.dur : 0;
        const it = { scene: si, type: sc.type, url: sc.url, in: a, out: b, dur: b - a, start, trans, kb: si % 2 };
        items.push(it);
        t = start + it.dur;
      });
      // mots : temps de clip → temps global
      const zonesParole = (sc.parole && sc.parole.length ? sc.parole : [[0.3, Math.max(0.6, (sc.duree || 5) - 0.3)]]);
      const zonesGardees = [];
      for (const [pa, pb] of zonesParole) for (const [a, b] of segs) {
        const x = Math.max(pa, a), y = Math.min(pb, b);
        if (y - x > 0.05) zonesGardees.push([x, y]);
      }
      const ms = repartirMots(sc.texte, zonesGardees.length ? zonesGardees : segs);
      const versGlobal = tc => {
        for (let j = debutScene; j < items.length; j++) { const it = items[j]; if (tc >= it.in - 0.001 && tc <= it.out + 0.001) return it.start + (tc - it.in); }
        return null;
      };
      const globaux = ms.map(m => ({ w: m.w, s: versGlobal(m.s), e: versGlobal(m.e) })).filter(m => m.s != null && m.e != null);
      for (let j = 0; j < globaux.length; j += motsParBloc) {
        const bloc = globaux.slice(j, j + motsParBloc);
        mots.push({ s: bloc[0].s, e: bloc[bloc.length - 1].e + 0.25, mots: bloc });
      }
      for (const o of surcouches.filter(o => o.scene === si)) {
        const s0 = items[debutScene].start + (items[debutScene].trans.dur || 0) * 0.5 + 0.15;
        textes.push({ ...o, s: s0, e: s0 + (o.dur || 2.8) });
      }
    });
    // empêche les chevauchements de blocs de sous-titres
    for (let i = 0; i < mots.length - 1; i++) if (mots[i].e > mots[i + 1].s) mots[i].e = mots[i + 1].s;
    return { items, blocs: mots, textes, total: t };
  }

  return { rms, activite, segments, repartirMots, construire };
})();

/* ---------- Dessin ---------- */
const Dessin = (() => {
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function lignes(g, mots, maxW) {
    const out = [[]]; let w = 0;
    const esp = g.measureText(" ").width;
    for (const m of mots) {
      const mw = g.measureText(m.t).width;
      if (out[out.length - 1].length && w + esp + mw > maxW) { out.push([]); w = 0; }
      out[out.length - 1].push({ ...m, mw });
      w += (out[out.length - 1].length > 1 ? esp : 0) + mw;
    }
    return out;
  }

  function sousTitres(g, W, H, T, blocs, st) {
    if (!st || !st.actif) return;
    const b = blocs.find(x => T >= x.s && T < x.e);
    if (!b) return;
    const base = Math.min(W, H) * (st.taille || 6) / 100;
    const anim = st.anim || "phrase";
    let mots = b.mots.map(m => ({ t: st.maj ? m.w.toUpperCase() : m.w, s: m.s, e: m.e }));
    if (anim === "mot") { const cur = [...mots].reverse().find(m => T >= m.s) || mots[0]; mots = [cur]; }
    if (anim === "pop") mots = mots.filter(m => T >= m.s - 0.02);
    if (!mots.length) return;
    g.save();
    g.font = `${st.italique ? "italic " : ""}${st.graisse || 700} ${base}px "${st.police || "Montserrat"}", sans-serif`;
    g.textBaseline = "middle";
    const esp = g.measureText(" ").width;
    const ls = lignes(g, mots, W * 0.84);
    const lh = base * 1.22;
    const yC = st.pos === "haut" ? H * 0.17 : st.pos === "milieu" ? H * 0.6 : H * 0.82;
    const y0 = yC - (ls.length - 1) * lh / 2;
    // machine à écrire : caractères révélés
    let reste = Infinity;
    if (anim === "machine") {
      const total = mots.reduce((s, m) => s + m.t.length + 1, 0);
      const p = Math.min(1, (T - b.s) / Math.max(0.3, (b.e - b.s) * 0.7));
      reste = Math.floor(total * p);
    }
    if (st.fond) {
      const larg = Math.max(...ls.map(l => l.reduce((s, m) => s + m.mw, 0) + esp * (l.length - 1)));
      g.fillStyle = st.fond;
      rr(g, W / 2 - larg / 2 - base * 0.5, y0 - lh / 2 - base * 0.15, larg + base, ls.length * lh + base * 0.3, base * 0.3);
      g.fill();
    }
    ls.forEach((l, li) => {
      const larg = l.reduce((s, m) => s + m.mw, 0) + esp * (l.length - 1);
      let x = W / 2 - larg / 2;
      const y = y0 + li * lh;
      let grad = null;
      if (anim === "degrade") { grad = g.createLinearGradient(x, y - base / 2, x + larg, y + base / 2); grad.addColorStop(0, st.couleur); grad.addColorStop(1, st.accent); }
      for (const m of l) {
        let txt = m.t;
        if (reste !== Infinity) { if (reste <= 0) break; txt = txt.slice(0, reste); reste -= m.t.length + 1; }
        const actif = T >= m.s && T < m.e + 0.05;
        let sc = 1;
        if (anim === "mot" || anim === "pop") { const k = Math.max(0, Math.min(1, (T - m.s) / 0.14)); if (k < 1) sc = 0.7 + 0.3 * k + 0.25 * Math.sin(k * Math.PI); }
        if ((anim === "karaoke" || anim === "degrade") && actif) sc = 1.08;
        g.save();
        g.translate(x + m.mw / 2, y);
        g.scale(sc, sc);
        if (anim === "surligne" && actif) { g.fillStyle = st.accent; rr(g, -m.mw / 2 - base * 0.15, -base * 0.62, m.mw + base * 0.3, base * 1.24, base * 0.22); g.fill(); }
        if (st.contour) { g.lineJoin = "round"; g.lineWidth = base * 0.18; g.strokeStyle = st.contour; g.strokeText(txt, -m.mw / 2, 0); }
        let coul = st.couleur;
        if (anim === "karaoke" && actif) coul = st.accent;
        if (anim === "pop" && actif) coul = st.accent;
        if (anim === "mot") coul = st.accent || st.couleur;
        if (anim === "neon") { g.shadowColor = st.accent; g.shadowBlur = base * (actif ? 0.9 : 0.5); coul = actif ? "#FFFFFF" : st.couleur; }
        if (grad) { const cx = x + m.mw / 2, x0 = W / 2 - larg / 2; const gg = g.createLinearGradient(x0 - cx, 0, x0 + larg - cx, 0); gg.addColorStop(0, st.couleur); gg.addColorStop(1, st.accent); g.fillStyle = gg; } else g.fillStyle = coul;
        g.fillText(txt, -m.mw / 2, 0);
        if (anim === "neon") { g.shadowBlur = base * 0.25; g.fillText(txt, -m.mw / 2, 0); }
        g.restore();
        x += m.mw + esp;
      }
    });
    g.restore();
  }

  function texte(g, W, H, T, o) {
    const d = o.e - o.s, k = (T - o.s) / d;
    if (k < 0 || k > 1) return;
    const a = Math.min(1, k * 5, (1 - k) * 5);
    const base = Math.min(W, H) * 0.075;
    const y = o.pos === "haut" ? H * 0.16 : o.pos === "bas" ? H * 0.84 : H * 0.48;
    g.save();
    g.globalAlpha = a;
    g.textAlign = "center"; g.textBaseline = "middle";
    if (o.style === "bandeau") {
      g.font = `800 ${base * 0.62}px "Montserrat", sans-serif`;
      const w = g.measureText(o.texte).width + base * 1.4;
      g.fillStyle = "rgba(0,0,0,.72)"; g.fillRect(W / 2 - w / 2, y - base * 0.6, w * Math.min(1, k * 4), base * 1.2);
      g.fillStyle = "#FFD23F"; g.fillRect(W / 2 - w / 2, y - base * 0.6, base * 0.14, base * 1.2);
      g.fillStyle = "#fff"; g.fillText(o.texte, W / 2, y);
    } else if (o.style === "machine") {
      g.font = `700 ${base * 0.66}px "Courier Prime", monospace`;
      const n = Math.floor(o.texte.length * Math.min(1, k * 2.4));
      g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = base * 0.3;
      g.fillText(o.texte.slice(0, n) + (n < o.texte.length && Math.floor(T * 4) % 2 ? "▍" : ""), W / 2, y);
    } else if (o.style === "neon") {
      g.font = `800 ${base * 0.8}px "Poppins", sans-serif`;
      g.shadowColor = "#FF4D8D"; g.shadowBlur = base * 0.8; g.fillStyle = "#fff";
      g.fillText(o.texte, W / 2, y); g.shadowBlur = base * 0.2; g.fillText(o.texte, W / 2, y);
    } else {
      const grd = g.createLinearGradient(0, y - base, 0, y + base);
      grd.addColorStop(0, "rgba(0,0,0,0)"); grd.addColorStop(0.5, "rgba(0,0,0,.45)"); grd.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grd; g.fillRect(0, y - base * 1.4, W, base * 2.8);
      g.font = `italic 500 ${base * (0.95 + 0.05 * k)}px "Playfair Display", serif`;
      g.fillStyle = "#F6E7B0"; g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = base * 0.4;
      g.fillText(o.texte, W / 2, y);
    }
    g.restore();
  }
  return { sousTitres, texte, rr };
})();

/* ---------- Lecteur / enregistreur ---------- */
class Lecteur {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext("2d");
    this.tl = { items: [], blocs: [], textes: [], total: 0 };
    this.st = null; this.els = new Map(); this.imgs = new Map();
    this.enCours = false; this.T = 0; this.ac = null; this.dest = null; this.surTemps = null; this.son = true;
  }
  taille(w, h) { this.c.width = w; this.c.height = h; }
  charger(tl, st) { this.arreter(); this.tl = tl; this.st = st; }
  reglerST(st) { this.st = st; }
  audio() {
    if (!this.ac) { this.ac = new (window.AudioContext || window.webkitAudioContext)(); this.dest = this.ac.createMediaStreamDestination(); this.maitre = this.ac.createGain(); this.maitre.connect(this.ac.destination); }
    return this.ac;
  }
  async preparer(i) {
    const it = this.tl.items[i];
    if (it.type === "image") {
      if (!this.imgs.has(it.url)) this.imgs.set(it.url, await Media.image(it.url));
      return this.imgs.get(it.url);
    }
    if (this.els.has(i)) return this.els.get(i).v;
    const v = document.createElement("video");
    v.playsInline = true; v.preload = "auto"; v.crossOrigin = "anonymous"; v.src = it.url;
    const ent = { v, gain: null, pret: new Promise(ok => { v.onloadeddata = ok; v.onerror = ok; setTimeout(ok, 4000); }) };
    this.els.set(i, ent);
    await ent.pret;
    try { v.currentTime = it.in; } catch (e) { /* */ }
    return v;
  }
  brancher(ent) {
    if (ent.gain || !this.ac) return;
    try {
      const src = this.ac.createMediaElementSource(ent.v);
      ent.gain = this.ac.createGain();
      src.connect(ent.gain); ent.gain.connect(this.dest); ent.gain.connect(this.maitre);
    } catch (e) { ent.v.muted = !this.son; }
  }
  liberer(i) {
    const ent = this.els.get(i);
    if (!ent) return;
    ent.v.pause(); try { ent.gain?.disconnect(); } catch (e) { /* */ }
    ent.v.removeAttribute("src"); ent.v.load();
    this.els.delete(i);
  }
  source(i) {
    const it = this.tl.items[i];
    if (it.type === "image") return this.imgs.get(it.url);
    const ent = this.els.get(i);
    return ent && ent.v.readyState >= 2 ? ent.v : null;
  }
  dessinerItem(i, T, { alpha = 1, dx = 0, echelle = 1, flou = 0 } = {}) {
    const it = this.tl.items[i], g = this.g, W = this.c.width, H = this.c.height;
    const src = this.source(i);
    if (!src) return;
    const sw = src.videoWidth || src.naturalWidth, sh = src.videoHeight || src.naturalHeight;
    if (!sw) return;
    const f = Media.couvrir(sw, sh, W, H);
    let s = echelle;
    let px = 0;
    if (it.type === "image") { const k = Math.max(0, Math.min(1, (T - it.start) / it.dur)); s *= 1.02 + 0.1 * k; px = (it.kb ? 1 : -1) * W * 0.03 * (k - 0.5); }
    g.save();
    g.globalAlpha = alpha;
    if (flou) g.filter = `blur(${flou}px)`;
    g.translate(W / 2 + dx + px, H / 2); g.scale(s, s); g.translate(-W / 2, -H / 2);
    g.drawImage(src, f.x, f.y, f.w, f.h);
    g.restore();
  }
  dessiner(T) {
    const g = this.g, W = this.c.width, H = this.c.height, items = this.tl.items;
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    const actifs = [];
    items.forEach((it, i) => { if (T >= it.start && T < it.start + it.dur) actifs.push(i); });
    const gains = new Map();
    if (actifs.length === 1) { this.dessinerItem(actifs[0], T); gains.set(actifs[0], 1); }
    else if (actifs.length >= 2) {
      const a = actifs[actifs.length - 2], b = actifs[actifs.length - 1];
      const tb = items[b];
      const p = tb.trans.dur ? Math.max(0, Math.min(1, (T - tb.start) / tb.trans.dur)) : 1;
      const ty = tb.trans.type;
      gains.set(a, 1 - p); gains.set(b, p);
      if (ty === "fadeblack") {
        if (p < 0.5) { this.dessinerItem(a, T); g.fillStyle = `rgba(0,0,0,${p * 2})`; g.fillRect(0, 0, W, H); }
        else { this.dessinerItem(b, T); g.fillStyle = `rgba(0,0,0,${(1 - p) * 2})`; g.fillRect(0, 0, W, H); }
        gains.set(a, Math.max(0, 1 - 2 * p)); gains.set(b, Math.max(0, 2 * p - 1));
      } else if (ty === "slide") { const e = p * p * (3 - 2 * p); this.dessinerItem(a, T, { dx: -e * W }); this.dessinerItem(b, T, { dx: (1 - e) * W }); }
      else if (ty === "zoom") { this.dessinerItem(a, T, { echelle: 1 + 0.15 * p }); this.dessinerItem(b, T, { alpha: p, echelle: 1.25 - 0.25 * p }); }
      else if (ty === "flash") { this.dessinerItem(p < 0.5 ? a : b, T); g.fillStyle = `rgba(255,255,255,${1 - Math.abs(p - 0.5) * 2})`; g.fillRect(0, 0, W, H); }
      else if (ty === "wipe") { this.dessinerItem(a, T); g.save(); g.beginPath(); g.rect(0, 0, W * p, H); g.clip(); this.dessinerItem(b, T); g.restore(); }
      else if (ty === "blur") { this.dessinerItem(a, T, { flou: p * 24 }); this.dessinerItem(b, T, { alpha: p, flou: (1 - p) * 24 }); }
      else { this.dessinerItem(a, T); this.dessinerItem(b, T, { alpha: p }); }
    }
    // fondu d'ouverture et de fin
    const tot = this.tl.total;
    const fNoir = T < 0.35 ? 1 - T / 0.35 : T > tot - 0.6 ? (T - (tot - 0.6)) / 0.6 : 0;
    if (fNoir > 0) { g.fillStyle = `rgba(0,0,0,${Math.min(1, fNoir)})`; g.fillRect(0, 0, W, H); }
    for (const o of this.tl.textes) Dessin.texte(g, W, H, T, o);
    Dessin.sousTitres(g, W, H, T, this.tl.blocs, this.st);
    return { actifs, gains };
  }
  /* Aperçu fixe à l'instant T (pour régler sous-titres et textes). */
  async apercu(T) {
    if (this.enCours) return;
    this.T = T;
    const items = this.tl.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (T >= it.start - 0.01 && T < it.start + it.dur) {
        await this.preparer(i);
        if (it.type === "video") await Media.seek(this.els.get(i).v, it.in + (T - it.start));
      }
    }
    this.dessiner(T);
    this.surTemps?.(T);
  }
  async jouer(depuis = 0, { enregistrer = false, fps = 30, debit = 8e6, surFin } = {}) {
    if (!this.tl.items.length) return null;
    this.arreter();
    const ac = this.audio();
    if (ac.state === "suspended") await ac.resume();
    this.maitre.gain.value = this.son ? 1 : 0;
    const items = this.tl.items;
    for (let i = 0; i < items.length; i++) if (items[i].start <= depuis + 3 && items[i].start + items[i].dur > depuis) await this.preparer(i);
    let rec = null, morceaux = [], type = "";
    if (enregistrer) {
      const flux = this.c.captureStream(fps);
      for (const tr of this.dest.stream.getAudioTracks()) flux.addTrack(tr);
      const types = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
      type = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "video/webm";
      rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: debit, audioBitsPerSecond: 192000 });
      rec.ondataavailable = e => { if (e.data.size) morceaux.push(e.data); };
      rec.start(1000);
    }
    this.enCours = true;
    const t0 = performance.now() - depuis * 1000;
    return new Promise(ok => {
      const fin = () => {
        this.enCours = false;
        for (const i of [...this.els.keys()]) this.els.get(i).v.pause();
        if (rec) { rec.onstop = () => ok(new Blob(morceaux, { type: type.split(";")[0] })); setTimeout(() => rec.state !== "inactive" && rec.stop(), 250); }
        else ok(null);
        surFin?.();
      };
      this._fin = fin;
      const boucle = () => {
        if (!this.enCours) return;
        const T = (performance.now() - t0) / 1000;
        this.T = T;
        if (T >= this.tl.total) { this.dessiner(Math.max(0, this.tl.total - 0.001)); fin(); return; }
        items.forEach((it, i) => {
          if (it.start - 2.5 <= T && T < it.start + it.dur && it.type === "video" && !this.els.has(i)) this.preparer(i);
          if (it.type === "video" && T >= it.start + it.dur + 0.3 && this.els.has(i)) this.liberer(i);
        });
        const { actifs, gains } = this.dessiner(T);
        for (const i of actifs) {
          const it = items[i];
          if (it.type !== "video") continue;
          const ent = this.els.get(i);
          if (!ent) continue;
          this.brancher(ent);
          const voulu = it.in + (T - it.start);
          if (ent.v.paused) { try { ent.v.currentTime = voulu; } catch (e) { /* */ } ent.v.play().catch(() => {}); }
          else if (Math.abs(ent.v.currentTime - voulu) > 0.3) ent.v.currentTime = voulu;
          if (ent.gain) ent.gain.gain.value = gains.get(i) ?? 1;
        }
        for (const [i, ent] of this.els) if (!actifs.includes(i) && !ent.v.paused) ent.v.pause();
        this.surTemps?.(T);
        requestAnimationFrame(boucle);
      };
      requestAnimationFrame(boucle);
    });
  }
  arreter() {
    if (this.enCours && this._fin) { this.enCours = false; this._fin(); }
    this.enCours = false;
    for (const i of [...this.els.keys()]) this.liberer(i);
  }
}
