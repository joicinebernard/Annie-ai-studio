/* Annie Studio — application : parcours en 13 étapes, production automatique, montage, export. */
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const fmt = s => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ":" + String(r).padStart(2, "0"); };
const fmtLong = s => { s = Math.round(s); if (s < 60) return s + " s"; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return (h ? h + " h " : "") + (m ? m + " min " : "") + (r ? r + " s" : ""); };
const pause = ms => new Promise(r => setTimeout(r, ms));

const ARTEFACT = !!window.ANNIE_ARTEFACT;   // même application, version artefact Claude
let S = null;               // projet courant (sauvegardé)
const P = { enCours: false, pause: false, journal: [], fichierSource: null, dossier: null, rendu: null, lecteur: null, T: 0, apercus: new Map(), lecture: false };
const URLS = new Map();     // clé fichier → URL objet

/* ---------- Projet ---------- */
function nouveauProjet(autorise = false) {
  return {
    id: uid(), creeLe: Date.now(), majLe: Date.now(), etape: 0, etapeMax: 0,
    autorise, ia: { moteur: ARTEFACT ? "claude" : "abonnement", modeles: { claude: "", gpt: "", grok: "" }, image: "chatgpt-chrome", video: "grok-chrome", secondes: 10 },
    source: { mode: "", lien: "", phrase: "", genres: [], analyse: null, fichierNom: "" },
    propositions: [], choix: -1,
    langue: "", style: "", format: "", duree: { brut: "", s: 0 }, resolution: "",
    prod: { lance: false, bible: null, persos: [], scenes: [] },
    montage: { couper: true, sensibilite: 0.5, pauseMax: 1.0, dureeTrans: 0.5 },
    st: { actif: null, modele: "tiktok", source: "script", ...stModele("tiktok") },
    textes: [],
    titres: [], titre: "", persoFormat: "3:4", atelierVus: {},
    couvs: [], couvChoisie: -1, couvFormat: "3:4",
    export: { fait: false, fichiers: [] }
  };
}
function stModele(id) { const m = SOUS_TITRES.find(x => x.id === id) || SOUS_TITRES[0]; const { nom, ...r } = m; return r; }

let minuteur = null;
function sauver(tout = false) {
  if (!S) return;
  $("#sauve").classList.add("encours"); $("#sauve span").textContent = "Sauvegarde…";
  clearTimeout(minuteur);
  const go = async () => {
    try {
      await Store.sauverProjet(S);
      $("#sauve").classList.remove("encours");
      $("#sauve span").textContent = "Sauvegardé " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    } catch (e) { $("#sauve span").textContent = "Sauvegarde impossible"; }
  };
  if (tout) go(); else minuteur = setTimeout(go, 350);
}
window.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sauver(true); });
window.addEventListener("pagehide", () => sauver(true));
window.addEventListener("beforeunload", e => { sauver(true); if (P.enCours || P.rendu) { e.preventDefault(); e.returnValue = ""; } });

function chemin(obj, p) { return p.split(".").reduce((o, k) => (o == null ? o : o[k]), obj); }
function poser(p, v) { const ks = p.split("."); const last = ks.pop(); const o = ks.reduce((a, k) => a[k], S); o[last] = v; }

async function url(cle) {
  if (!cle) return "";
  if (URLS.has(cle)) return URLS.get(cle);
  const u = await Store.url(cle);
  if (u) URLS.set(cle, u);
  return u;
}
async function precharger() {
  const cles = [];
  S.prod.persos.forEach(p => p.img && cles.push(p.img));
  S.prod.scenes.forEach(s => { s.img && cles.push(s.img); s.vid && cles.push(s.vid); });
  S.couvs.forEach(c => c.img && cles.push(c.img));
  if (S.export.video) cles.push(S.export.video);
  await Promise.all(cles.map(url));
}
async function poserFichier(nom, blob) {
  const cle = await Store.mettreFichier(S.id + ":" + nom + ":" + uid(), blob);
  URLS.set(cle, URL.createObjectURL(blob));
  return cle;
}

/* ---------- Toasts, fenêtres ---------- */
function toast(msg, type = "", ms = 4200) {
  const t = document.createElement("div");
  t.className = "toast " + type; t.textContent = msg;
  $("#toasts").append(t);
  setTimeout(() => t.remove(), Math.max(ms, String(msg).length * 55));
}
function fenetre(html, { tiroir = false } = {}) {
  fermer();
  $("#calques").innerHTML = `<div class="voile" data-a="fermer"></div><div class="${tiroir ? "tiroir" : "fenetre"}" role="dialog" aria-modal="true">${html}</div>`;
}
function fermer() { $("#calques").innerHTML = ""; }
function confirmer(titre, texte, ok = "Confirmer") {
  return new Promise(res => {
    fenetre(`<h2>${esc(titre)}</h2><p class="sous" style="margin:12px 0 22px">${texte}</p><div class="ligne" style="justify-content:flex-end"><button class="btn" id="c-non">Annuler</button><button class="btn lumiere" id="c-oui">${esc(ok)}</button></div>`);
    $("#c-non").onclick = () => { fermer(); res(false); };
    $("#c-oui").onclick = () => { fermer(); res(true); };
  });
}

/* ---------- Infos dérivées ---------- */
const styleCourant = () => STYLES.find(s => s.id === S.style);
const langueCourante = () => LANGUES.find(l => l.id === S.langue) || LANGUES[0];
const formatCourant = () => FORMATS.find(f => f.id === S.format) || FORMATS[0];
const resCourante = () => RESOLUTIONS.find(r => r.id === S.resolution) || RESOLUTIONS[1];
const histoire = () => S.propositions[S.choix];
const orientation = () => { const f = formatCourant(); return f.w > f.h ? "paysage" : f.w === f.h ? "carre" : "portrait"; };
function dimensions(court) {
  const f = formatCourant(); const pair = x => Math.round(x / 2) * 2;
  return f.w >= f.h ? { w: pair(court * f.w / f.h), h: court } : { w: court, h: pair(court * f.h / f.w) };
}
function nbScenes() { return Math.max(1, Math.round((S.duree.s || 30) / (S.ia.secondes || 8))); }
function tailleVideo() {
  const o = orientation(), pro = S.ia.video === "sora-2-pro" && resCourante().court >= 1080;
  return o === "paysage" ? (pro ? "1792x1024" : "1280x720") : (pro ? "1024x1792" : "720x1280");
}
function journal(msg) { P.journal.unshift(new Date().toLocaleTimeString("fr-FR") + "  " + msg); P.journal.length = Math.min(P.journal.length, 60); const j = $("#journal"); if (j) j.innerHTML = P.journal.map(l => `<div>${esc(l)}</div>`).join(""); }
function parseDuree(t) {
  t = String(t || "").trim().toLowerCase().replace(",", ".");
  if (!t) return 0;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(parseFloat(t));
  if (/^\d+:\d{1,2}(:\d{1,2})?$/.test(t)) return t.split(":").map(Number).reduce((a, b) => a * 60 + b, 0);
  let s = 0, ok = false;
  const h = t.match(/(\d+(?:\.\d+)?)\s*h/); if (h) { s += parseFloat(h[1]) * 3600; ok = true; }
  const m = t.match(/(\d+(?:\.\d+)?)\s*m(?!s)/); if (m) { s += parseFloat(m[1]) * 60; ok = true; }
  const sec = t.match(/(\d+(?:\.\d+)?)\s*(s|sec)/); if (sec) { s += parseFloat(sec[1]); ok = true; }
  const fin = t.match(/(?:min|m)\s*(\d+)\s*$/); if (fin && !sec) s += parseInt(fin[1], 10);
  return ok ? Math.round(s) : 0;
}

/* ---------- Validation des étapes ---------- */
function etatEtape(i) {
  const id = ETAPES[i].id;
  switch (id) {
    case "accueil": return S.autorise ? [true, "Tout est prêt : on commence ton histoire."] : [false, "Coche l'autorisation pour commencer."];
    case "histoire": return S.choix >= 0 ? [true, "« " + (histoire()?.titre || "") + " » choisie."] : [false, "Choisis une des 6 histoires proposées."];
    case "langue": return S.langue ? [true, langueCourante().nom + " choisi."] : [false, "Choisis la langue de ta vidéo."];
    case "style": return S.style ? [true, "Style : " + styleCourant().nom] : [false, "Choisis un style d'image."];
    case "format": return S.format ? [true, "Format " + S.format] : [false, "Choisis un format."];
    case "duree": return S.duree.s > 0 ? [true, "Durée : " + fmtLong(S.duree.s) + " · " + nbScenes() + " scènes"] : [false, "Écris ou choisis une durée."];
    case "resolution": return S.resolution ? [true, "Résolution " + resCourante().nom + " — Annie prend la main ensuite."] : [false, "Choisis une résolution."];
    case "production": {
      const sc = S.prod.scenes;
      if (!sc.length) return [false, "La production n'a pas encore commencé."];
      const v = sc.filter(s => s.valide).length;
      return v === sc.length ? [true, "Toutes les scènes sont validées : place au montage."] : [false, `${v} / ${sc.length} scènes validées. Vérifie et valide chaque scène.`];
    }
    case "montage": return [true, "Le montage te plaît ? Continue vers les sous-titres."];
    case "soustitres": return S.st.actif === null ? [false, "Dis-moi si tu veux des sous-titres."] : [true, S.st.actif ? "Sous-titres activés." : "Sans sous-titres."];
    case "titre": return S.titre ? [true, "Titre : « " + S.titre + " »"] : [false, "Choisis un des 3 titres."];
    case "couverture": return S.couvChoisie >= 0 && S.couvs[S.couvChoisie]?.img ? [true, "Couverture choisie."] : [false, "Choisis une des 3 couvertures."];
    case "export": return [S.export.fait, S.export.fait ? "Ta série est enregistrée. Bravo !" : "Choisis ton dossier puis lance l'enregistrement."];
  }
  return [true, ""];
}

/* ---------- Rendu général ---------- */
async function rendre({ defiler = false } = {}) {
  IA.regler?.({ abonnement: S.ia.moteur === "abonnement" });
  await precharger();
  const i = S.etape;
  $("#frise").innerHTML = ETAPES.map((e, k) => `<button class="pas ${k === i ? "actif" : k < S.etapeMax || (k <= S.etapeMax && etatEtape(k)[0]) ? "fait" : ""}" type="button" data-a="aller" data-i="${k}" ${k > S.etapeMax ? "disabled" : ""}><span>${k < i && etatEtape(k)[0] ? "✓" : k + 1}</span>${e.nom}</button>`).join("");
  $("#prog").style.width = (i / (ETAPES.length - 1) * 100) + "%";
  $("#projet-nom").textContent = S.titre || histoire()?.titre || "Nouvelle série";
  if (P.lecteur && !["montage", "soustitres", "export"].includes(ETAPES[i].id)) { P.lecteur.arreter(); }
  const v = $("#vue");
  v.innerHTML = VUES[ETAPES[i].id]();
  APRES[ETAPES[i].id]?.();
  majPied();
  const actif = $(".pas.actif"); actif?.scrollIntoView({ inline: "center", block: "nearest" });
  if (defiler) window.scrollTo({ top: 0, behavior: "smooth" });
}
function majPied() {
  const [ok, aide] = etatEtape(S.etape);
  $("#aide").textContent = aide;
  $("#b-retour").disabled = S.etape === 0;
  const der = S.etape === ETAPES.length - 1;
  $("#b-continuer").textContent = der ? "Terminer ✓" : S.etape === 0 ? "Commencer →" : "Continuer →";
  $("#b-continuer").disabled = !ok;
}
async function aller(k) {
  if (k < 0 || k >= ETAPES.length || k > S.etapeMax) return;
  if (P.lecteur) P.lecteur.arreter();
  S.etape = k; sauver(); await rendre({ defiler: true });
}
async function continuer() {
  const [ok] = etatEtape(S.etape);
  if (!ok) return;
  if (S.etape === ETAPES.length - 1) { toast("Ta série est terminée et enregistrée. Lance une « Nouvelle série » quand tu veux !", "ok"); return; }
  const suivante = S.etape + 1;
  if (ETAPES[suivante].id === "production" && !IA.connecte()) { try { await IA.connecter(); } catch (e) { toast(e.message, "err"); } }
  S.etape = suivante; S.etapeMax = Math.max(S.etapeMax, suivante);
  sauver(); await rendre({ defiler: true });
  if (ETAPES[suivante].id === "production" && S.autorise && !S.prod.lance) pilote();
}

/* ======================================================================
   VUES
   ====================================================================== */
const entete = (k, titre, sous) => `<div class="entete"><span class="kicker">Étape ${S.etape + 1} sur ${ETAPES.length} · ${esc(k)}</span><h1>${titre}</h1>${sous ? `<p class="sous">${sous}</p>` : ""}</div>`;

const VUES = {
  accueil() {
    const mosa = STYLES.filter((_, i) => i % 4 === 0).map(s => `<div><img src="${s.img}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></div>`).join("");
    const co = IA.connecte();
    return `
    ${S.etapeMax > 0 ? `<div class="bandeau-reprise"><span style="font-size:22px">⟲</span><div class="espace"><b>Ton travail a été restauré.</b><div class="petit">Sauvegarde automatique du ${new Date(S.majLe).toLocaleString("fr-FR")} — « ${esc(histoire()?.titre || "série sans titre")} ».</div></div><button class="btn lumiere" data-a="aller" data-i="${S.etapeMax}">Reprendre à l'étape ${S.etapeMax + 1}</button></div>` : ""}
    <section class="heros">
      <div>
        <span class="kicker">Annie Studio · Fabrique de séries vidéo IA</span>
        <h1 style="margin-top:14px">De l'idée à la vidéo <span class="dore">montée,</span> en une seule traversée.</h1>
        <p class="lede">Choisis une histoire, une langue, un style et un format. Annie écrit le scénario, crée tes personnages, leurs images de référence et chaque scène vidéo. Tu vérifies côte à côte, tu valides, et le montage se fait tout seul — sous-titres, titre et couverture compris.</p>
        <div class="etapes-liste">
          <div>Histoire depuis un lien, une phrase ou inventée — 6 propositions</div>
          <div>5 langues, 63 styles d'image, formats et durée libres</div>
          <div>Personnages, images de référence et scènes générés pour toi</div>
          <div>Image et vidéo côte à côte, modifiables avant validation</div>
          <div>Montage auto : blancs coupés, transitions, sous-titres</div>
          <div>3 titres, 3 couvertures 3:4, enregistrement dans ton dossier</div>
        </div>
      </div>
      <div class="vitrine"><div class="mosa">${mosa}${mosa}</div><p class="leg">63 styles d'image : de l'Original au Cyberpunk néon, du Cristal au Pixel art.</p></div>
    </section>

    <div class="grille g2" style="margin-top:30px">
      <div class="carte pile">
        <h2>1 · Le cerveau de l'écriture</h2>
        <p class="sous">Choisis l'IA qui écrit tes histoires et tes scénarios. Tu peux en changer à tout moment dans ⚙ Réglages.</p>
        ${ARTEFACT ? `<div class="moteurs" style="grid-template-columns:1fr"><button class="choix moteur sel"><b>Claude</b><small>intégré à l'artefact · aucun compte à créer</small></button></div>` : `<div class="moteurs">${Object.entries(MOTEURS_TEXTE).map(([k, m]) => `<button class="choix moteur ${S.ia.moteur === k ? "sel" : ""}" data-a="moteur" data-v="${k}"><b>${m.nom}</b><small>${m.sous}</small></button>`).join("")}</div>`}
        <p class="petit">Images : ChatGPT · Vidéos : <b>Grok Bot</b>, puis Grok Imagine seulement quand Grok Bot n'a plus de crédit. Claude les pilote dans ton Chrome avec tes abonnements (atelier Claude in Chrome). Sora reste disponible dans ⚙ Réglages.</p>
        ${ARTEFACT ? "" : `<div class="ligne"><button class="btn ${co ? "ok" : ""}" data-a="connexion">${co ? "✓ Connecté aux IA" : "Se connecter aux IA (Puter)"}</button><span class="petit">${S.ia.moteur === "abonnement" ? "Facultatif : Puter ne sert que si tu choisis Claude, ChatGPT ou Grok via Puter. Avec « mon abonnement », rien à connecter." : "Compte Puter : il donne accès à Claude, ChatGPT et Grok depuis l'application (crédit gratuit limité)."}</span></div>`}
      </div>
      <div class="carte pile">
        <h2>2 · Ton autorisation</h2>
        <p class="sous">Avant de commencer, Annie a besoin de ton accord pour piloter l'application à ta place pendant la production.</p>
        <label class="autorisation ${S.autorise ? "sel" : ""}">
          <input type="checkbox" data-champ="autorise" data-rendre ${S.autorise ? "checked" : ""}>
          <span><b>J'autorise Annie (Claude) à prendre la main sur l'application.</b><br><span class="petit">Elle enchaîne seule le scénario, les personnages, les images de référence et les vidéos, puis prépare le montage. Tu gardes la main : tu peux tout vérifier, modifier, revenir en arrière ou mettre en pause à chaque instant.</span></span>
        </label>
        <p class="petit">💾 Tout est sauvegardé automatiquement dans ton navigateur : coupure de courant, PC déchargé ou mise en veille, tu reprends exactement où tu en étais.</p>
      </div>
    </div>`;
  },

  histoire() {
    const m = S.source.mode;
    const modes = [
      ["lien", "🔗", "À partir d'un lien", "Donne-moi une vidéo : je la regarde, je l'écoute et je la recrée à ma façon avec de nouveaux personnages, dans le même style."],
      ["phrase", "✍️", "À partir d'une phrase", "Écris une simple phrase, j'imagine 6 histoires complètes autour de ton idée."],
      ["invente", "✨", "Invente pour moi", "Tu n'as pas d'idée ? Je t'invente 6 histoires originales, captivantes dès la première seconde."],
      ["pdf", "📄", "À partir d'un PDF", "Dépose ton PDF de scénario ou de prompts : je reprends ton histoire, tes personnages et tes prompts tels quels."]
    ];
    let panneau = "";
    if (m === "lien") panneau = `
      <div class="carte pile">
        <label class="ch">Lien de la vidéo (TikTok, YouTube, Instagram…)
          <input type="url" placeholder="https://www.tiktok.com/@…/video/…" data-champ="source.lien" value="${esc(S.source.lien)}"></label>
        <label class="depot" id="depot-src">
          <input type="file" accept="video/*" data-import="source">
          <b>${S.source.fichierNom ? "🎬 " + esc(S.source.fichierNom) : "Dépose aussi le fichier vidéo (recommandé)"}</b><br>
          <span class="petit">Avec le fichier, je visualise vraiment les images et j'écoute la bande-son. Avec le lien seul, je lis le titre, l'auteur et la miniature.</span>
        </label>
        <div class="ligne"><button class="btn lumiere" data-a="analyser" ${P.enCours ? "disabled" : ""}>Analyser et proposer 6 histoires</button></div>
        ${S.source.analyse ? `<div class="carte" style="background:var(--creux)"><h3>Ce que j'ai vu et entendu</h3><p class="sous" style="margin-top:6px">${esc(S.source.analyse.resume || "")}</p><div class="puces">${["style_visuel", "ambiance", "rythme", "type_personnages"].map(k => S.source.analyse[k] ? `<span class="puce">${esc(S.source.analyse[k])}</span>` : "").join("")}</div></div>` : ""}
      </div>`;
    if (m === "phrase") panneau = `
      <div class="carte pile">
        <label class="ch">Ta phrase
          <textarea class="grand-champ" rows="2" placeholder="Une boulangère découvre que son pain exauce les vœux…" data-champ="source.phrase">${esc(S.source.phrase)}</textarea></label>
        <div class="ligne"><button class="btn lumiere" data-a="proposer" ${P.enCours ? "disabled" : ""}>Imaginer 6 histoires</button></div>
      </div>`;
    if (m === "invente") panneau = `
      <div class="carte pile">
        <h3>Une envie de genre ? <span class="petit">(facultatif)</span></h3>
        <div class="chips">${GENRES.map(g => `<button class="chip ${S.source.genres.includes(g) ? "sel" : ""}" data-a="genre" data-v="${esc(g)}">${g}</button>`).join("")}</div>
        <div class="ligne"><button class="btn lumiere" data-a="proposer" ${P.enCours ? "disabled" : ""}>Inventer 6 histoires</button></div>
      </div>`;
    if (m === "pdf") { const p = S.prod.pdf; panneau = `
      <div class="carte pile">
        <label class="depot" data-depot="pdf-histoire"><input type="file" accept="application/pdf,.pdf" data-import="pdf-histoire">
          <b>${p ? "📄 " + esc(p.nom) + " · " + p.pages + " page(s) · " + p.caracteres + " caractères" : "Dépose ton PDF ici ou clique pour le choisir"}</b><br>
          <span class="petit">${p ? "Clique pour en choisir un autre" : "Scénario, personnages, prompts d'images et d'animations, dialogues : le texte doit être sélectionnable."}</span></label>
        ${p ? `<details class="prompts"><summary>Voir le texte lu dans le PDF</summary><textarea readonly style="min-height:180px">${esc(p.texte)}</textarea></details>
        <div class="ligne"><button class="btn lumiere" data-a="pdf-histoire" ${P.enCours ? "disabled" : ""}>📄 Reprendre l'histoire du PDF</button><button class="btn" data-a="proposer" ${P.enCours ? "disabled" : ""}>✨ Ou 6 variantes inspirées du PDF</button></div>
        ${vueClaudeChrome()}` : ""}
      </div>`; }
    const props = S.propositions.length ? `
      <div class="ligne" style="margin:30px 0 14px"><h2>Les 6 histoires</h2><span class="espace"></span><button class="btn" data-a="proposer" ${P.enCours ? "disabled" : ""}>↻ 6 autres propositions</button></div>
      <div class="grille g3">${S.propositions.map((h, k) => `
        <button class="choix histoire ${S.choix === k ? "sel" : ""}" data-a="choisir" data-i="${k}">
          <span class="num">Histoire ${k + 1}${h.genre ? " · " + esc(h.genre) : ""}</span>
          <h3>${esc(h.titre)}</h3>
          <span class="hook">${esc(h.accroche)}</span>
          <p class="petit" style="color:var(--encre);opacity:.85">${esc(h.resume)}</p>
          <div class="puces">${(h.personnages || []).slice(0, 4).map(p => `<span class="puce">${esc(p.nom)}${p.role ? " · " + esc(p.role) : ""}</span>`).join("")}${h.ton ? `<span class="puce">${esc(h.ton)}</span>` : ""}</div>
        </button>`).join("")}</div>` : "";
    return entete("Histoire", "Comment veux-tu <span class='dore'>choisir</span> ton histoire ?", "Quatre façons de commencer. Je te propose 6 histoires (ou je reprends celle de ton PDF) : tu choisis celle qui te fait vibrer.") + `
      <div class="grille g4" style="margin-bottom:18px">${modes.map(([id, ico, t, d]) => `<button class="choix mode ${m === id ? "sel" : ""}" data-a="mode" data-v="${id}"><span class="ico">${ico}</span><h3>${t}</h3><p class="petit">${d}</p></button>`).join("")}</div>
      ${panneau}
      ${P.enCours && P.tache === "histoire" ? `<div class="carte attente" style="margin-top:18px"><div class="spin"></div>${esc(P.message || "J'écris tes histoires…")}</div>` : ""}
      ${props}`;
  },

  langue() {
    return entete("Langue", "Dans quelle <span class='dore'>langue</span> ?", "Dialogues, voix, sous-titres et textes à l'écran seront dans cette langue.") + `
      <div class="grille g3">${LANGUES.map(l => `<button class="choix langue-c ${S.langue === l.id ? "sel" : ""}" data-a="pose" data-champ="langue" data-v="${l.id}">
        <span class="vis"><img src="${l.img}" alt="${esc(l.nom)}" loading="lazy"></span>
        <span class="corps"><h3>${l.nom} <span class="petit">· ${l.natif}</span></h3><q class="petit">${esc(l.exemple)}</q></span></button>`).join("")}</div>`;
  },

  style() {
    const filtre = (P.filtreStyle || "").toLowerCase();
    return entete("Style d'image", "Choisis ton <span class='dore'>style</span> parmi 63", "Chaque image montre le rendu du style. Survole-la pour lire sa description.") + `
      <div class="ligne" style="margin-bottom:16px"><input type="text" id="filtre-style" placeholder="Rechercher un style (cristal, néon, Pixar, chats…)" value="${esc(P.filtreStyle || "")}" style="max-width:380px">
      <span class="espace"></span>${S.style ? `<span class="puce">Choisi : ${esc(styleCourant()?.nom || "")}</span>` : ""}</div>
      ${vueConseilStyle()}
      ${S.source.analyse?.style_suggere && STYLES.find(s => s.id === S.source.analyse.style_suggere) ? `<p class="petit" style="margin-bottom:12px">💡 D'après la vidéo analysée, je te conseille : <b>${esc(STYLES.find(s => s.id === S.source.analyse.style_suggere).nom)}</b></p>` : ""}
      <div class="grille g8">${STYLES.filter(s => !filtre || (s.nom + " " + s.desc + " " + s.ideal).toLowerCase().includes(filtre)).map(s => `
        <button class="choix style-c ${S.style === s.id ? "sel" : ""}" data-a="pose" data-champ="style" data-v="${s.id}" title="${esc(s.long || s.desc)}">
          <span class="vis"><img src="${s.img}" alt="${esc(s.nom)}" loading="lazy"></span>
          <span class="lib"><small>N° ${String(s.num).padStart(2, "0")}${s.ideal ? " · " + esc(s.ideal) : ""}</small>${esc(s.nom)}</span>
        </button>`).join("")}</div>`;
  },

  format() {
    return entete("Format", "Quel <span class='dore'>format</span> d'image ?", "Selon où tu publieras ta série.") + `
      <div class="grille g4">${FORMATS.map(f => { const k = 84 / Math.max(f.w, f.h); return `
        <button class="choix ${S.format === f.id ? "sel" : ""}" data-a="pose" data-champ="format" data-v="${f.id}">
          <span class="forme"><i style="width:${f.w * k}px;height:${f.h * k}px"></i></span>
          <h3>${f.nom}</h3><p class="petit">${f.usage}</p></button>`; }).join("")}</div>`;
  },

  duree() {
    const s = S.duree.s;
    return entete("Durée", "Combien de <span class='dore'>temps</span> ?", "Aucune limite : écris la durée que tu veux (ex. 45, 1:30, 2 min, 1 h 10), ou choisis une durée rapide.") + `
      <div class="carte pile" style="max-width:760px">
        <input type="text" class="grand-champ" id="duree-champ" placeholder="ex. 1 min 30" value="${esc(S.duree.brut)}">
        <div class="chips">${DUREES_RAPIDES.map(d => `<button class="chip ${s === d.s ? "sel" : ""}" data-a="duree" data-v="${d.s}">${d.nom}</button>`).join("")}</div>
        <p id="duree-info" class="sous">${s ? `= <b>${fmtLong(s)}</b> · environ <b>${nbScenes()} scènes</b> de ${S.ia.secondes} s (avant coupe des blancs)` : "Un nombre seul est compris en secondes. Écris « 3 min » pour des minutes."}</p>
        ${s > 600 ? `<p class="petit">⏱ Longue vidéo : la génération prendra du temps, mais tout est sauvegardé au fil de l'eau.</p>` : ""}
      </div>`;
  },

  resolution() {
    return entete("Résolution", "Quelle <span class='dore'>résolution</span> ?", "Taille finale de ta vidéo au format " + esc(S.format || "") + ". Après ce choix, Annie prend la main pour lancer la production.") + `
      <div class="grille g4">${RESOLUTIONS.map(r => { const d = dimensions(r.court); return `
        <button class="choix ${S.resolution === r.id ? "sel" : ""}" data-a="pose" data-champ="resolution" data-v="${r.id}" style="padding:24px">
          <span style="font-family:var(--f-titre);font-size:40px;line-height:1" class="dore">${r.id}</span>
          <h3 style="margin-top:8px">${r.nom}</h3><p class="petit">${d.w} × ${d.h} px</p><p class="petit">${r.note}</p></button>`; }).join("")}</div>`;
  },

  production() {
    const pr = S.prod, sc = pr.scenes, ps = pr.persos;
    const nImg = sc.filter(s => s.img).length, nVid = sc.filter(s => s.vid || s.local).length, nP = ps.filter(p => p.img).length;
    const phases = [
      ["Scénario", pr.bible ? 1 : P.enCours && !pr.bible ? 0.4 : 0, pr.bible ? sc.length + " scènes écrites" : "Écriture…"],
      ["Personnages", ps.length ? nP / ps.length : 0, ps.length ? `${nP} / ${ps.length} images` : "En attente"],
      ["Images de référence", sc.length ? nImg / sc.length : 0, sc.length ? `${nImg} / ${sc.length} scènes` : "En attente"],
      ["Vidéos des scènes", sc.length ? nVid / sc.length : 0, sc.length ? `${nVid} / ${sc.length} vidéos` : "En attente"]
    ];
    const f = formatCourant();
    return entete("Production", "Annie a pris <span class='dore'>la main</span>", "Scénario, personnages, images de référence puis vidéos : tout s'enchaîne automatiquement. Vérifie chaque scène côte à côte, modifie si besoin, puis valide.") + `
      <div class="carte pile">
        <div class="pipeline">${phases.map(([t, p, d]) => `<div class="phase ${p >= 1 ? "fini" : ""}"><b>${t}</b><small>${d}</small><div class="jauge"><i style="width:${Math.round(p * 100)}%"></i></div></div>`).join("")}</div>
        <div class="ligne">
          ${P.enCours ? `<button class="btn" data-a="pause">❚❚ Mettre en pause</button><span class="statut run">Annie travaille…</span>` : `<button class="btn lumiere" data-a="pilote">${pr.lance ? "▶ Reprendre la génération automatique" : "▶ Lancer la production automatique"}</button>`}
          <span class="espace"></span>
          ${sc.length ? `<button class="btn ok" data-a="tout-valider">✓ Tout valider</button>` : ""}
          ${pr.bible ? `<button class="btn fantome danger mini" data-a="reecrire">Réécrire le scénario</button>` : ""}
        </div>
        <div class="ligne"><span class="petit"><b>Format des images de personnages :</b></span><span class="chips">${FORMATS_PERSO.map(f => `<button class="chip ${S.persoFormat === f ? "sel" : ""}" data-a="perso-format" data-v="${f}">${f}</button>`).join("")}</span><span class="petit">· scènes et vidéos : ${esc(S.format)}</span></div>
        ${vueClaudeChrome()}
        ${vueAtelier()}
        <div class="journal" id="journal">${P.journal.map(l => `<div>${esc(l)}</div>`).join("") || "<div>Prête. Dès que tu lances, je te raconte ce que je fais ici.</div>"}</div>
      </div>
      ${pr.bible ? `<div class="carte"><span class="kicker">Synopsis · ${esc(langueCourante().nom)} · ${esc(styleCourant()?.nom || "")} · ${esc(S.format)}</span><h2 style="margin:6px 0">${esc(pr.bible.titre || histoire()?.titre || "")}</h2><p class="sous">${esc(pr.bible.synopsis || "")}</p></div>` : ""}
      ${ps.length ? `<h2 style="margin:28px 0 14px">Les personnages</h2><div class="grille g4">${ps.map((p, k) => vuePerso(p, k)).join("")}</div>` : ""}
      ${sc.length ? `<div class="ligne" style="margin:30px 0 14px"><h2>Les scènes</h2><span class="espace"></span><span class="petit">À gauche l'image de référence, à droite la vidéo qui va avec.</span></div>${sc.map((s, k) => vueScene(s, k, f)).join("")}` : ""}`;
  },

  montage() {
    return entete("Montage", "Le <span class='dore'>montage</span> se fait tout seul", "Scène par scène : les blancs sont coupés et les transitions posées automatiquement. Ajuste si tu veux, puis continue.") + `
      <div class="studio">
        <div class="studio-ecran">${vueEcran()}<div class="frise-montage" id="frise-montage"></div></div>
        <div class="pile">
          <div class="carte pile">
            <h3>Coupe des blancs</h3>
            <label class="interrupteur"><input type="checkbox" data-champ="montage.couper" data-remonter ${S.montage.couper ? "checked" : ""}> Couper les silences automatiquement</label>
            <label class="ch">Sensibilité de la coupe <input type="range" min="0" max="1" step="0.05" value="${S.montage.sensibilite}" data-champ="montage.sensibilite" data-remonter></label>
            <label class="ch">Couper les pauses plus longues que <b id="v-pause">${S.montage.pauseMax.toFixed(1)} s</b><input type="range" min="0.4" max="3" step="0.1" value="${S.montage.pauseMax}" data-champ="montage.pauseMax" data-remonter></label>
          </div>
          <div class="carte pile">
            <h3>Transitions</h3>
            <label class="ch">Durée des transitions <b id="v-trans">${S.montage.dureeTrans.toFixed(1)} s</b><input type="range" min="0.2" max="1.5" step="0.1" value="${S.montage.dureeTrans}" data-champ="montage.dureeTrans" data-remonter></label>
            <button class="btn" data-a="trans-auto">✦ Choisir les transitions automatiquement</button>
            <p class="petit">Chaque transition se change aussi sous l'écran, entre deux scènes.</p>
          </div>
          <div class="carte" id="stats-montage"><div class="attente"><div class="spin"></div>Analyse des scènes…</div></div>
        </div>
      </div>`;
  },

  soustitres() {
    const st = S.st, presets = TEXTES_PRESETS[S.langue] || TEXTES_PRESETS.fr;
    const scenes = S.prod.scenes;
    const opts = st.actif ? `
      <div class="carte pile">
        <h3>Modèle</h3>
        <div class="grille" style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))">${SOUS_TITRES.map(m => `<button class="choix st-modele ${st.modele === m.id ? "sel" : ""}" data-a="st-modele" data-v="${m.id}"><span class="ap">${apercuST(m)}</span><span class="lib">${m.nom}</span></button>`).join("")}</div>
      </div>
      <div class="carte pile">
        <h3>Animation</h3>
        <div class="chips">${ANIMATIONS_ST.map(a => `<button class="chip ${st.anim === a.id ? "sel" : ""}" data-a="st" data-k="anim" data-v="${a.id}">${a.nom}</button>`).join("")}</div>
        <h3>Couleurs</h3>
        <div class="pastilles">${PALETTES_ST.map(([a, b]) => `<button class="pastille ${st.couleur === a && st.accent === b ? "sel" : ""}" style="background:linear-gradient(135deg,${a} 50%,${b} 50%)" data-a="st-palette" data-v="${a},${b}" title="${a} / ${b}"></button>`).join("")}</div>
        <div class="ligne"><label class="ligne petit"><input type="color" value="${st.couleur}" data-champ="st.couleur" data-st> Texte</label><label class="ligne petit"><input type="color" value="${st.accent}" data-champ="st.accent" data-st> Accent</label><label class="ligne petit"><input type="color" value="${st.contour || "#000000"}" data-champ="st.contour" data-st> Contour</label></div>
        <h3>Police et taille</h3>
        <select data-champ="st.police" data-st>${POLICES.map(p => `<option ${st.police === p ? "selected" : ""}>${p}</option>`).join("")}</select>
        <input type="range" min="3" max="12" step="0.2" value="${st.taille}" data-champ="st.taille" data-st>
        <label class="ch">Mots affichés ensemble <input type="range" min="1" max="10" step="1" value="${st.mots}" data-champ="st.mots" data-remonter></label>
        <div class="chips">${[["haut", "En haut"], ["milieu", "Au milieu"], ["bas", "En bas"]].map(([v, n]) => `<button class="chip ${st.pos === v ? "sel" : ""}" data-a="st" data-k="pos" data-v="${v}">${n}</button>`).join("")}
          <button class="chip ${st.maj ? "sel" : ""}" data-a="st" data-k="maj" data-v="${!st.maj}">MAJUSCULES</button></div>
        <h3>Texte des sous-titres</h3>
        <div class="chips"><button class="chip ${st.source === "script" ? "sel" : ""}" data-a="st-source" data-v="script">Dialogues du scénario</button><button class="chip ${st.source === "audio" ? "sel" : ""}" data-a="st-source" data-v="audio">Transcrire l'audio des vidéos</button></div>
      </div>` : "";
    return entete("Sous-titres et textes", "Des <span class='dore'>sous-titres</span> ?", "Choisis un modèle, des couleurs et un style (dégradé, mot à mot, karaoké…). Ajoute aussi des textes à l'écran : « 1 semaine plus tard », « Précédemment »…") + `
      <div class="studio">
        <div class="studio-ecran">${vueEcran()}</div>
        <div class="pile">
          <div class="carte pile">
            <h3>Veux-tu des sous-titres ?</h3>
            <div class="grille" style="grid-template-columns:1fr 1fr"><button class="choix ${st.actif === true ? "sel" : ""}" data-a="st-actif" data-v="1"><h3>Oui</h3><p class="petit">Sous-titres incrustés</p></button><button class="choix ${st.actif === false ? "sel" : ""}" data-a="st-actif" data-v="0"><h3>Non</h3><p class="petit">Image seule</p></button></div>
          </div>
          ${opts}
          <div class="carte pile">
            <h3>Textes à l'écran</h3>
            <div class="chips">${presets.map(t => `<button class="chip" data-a="texte-preset" data-v="${esc(t)}">${esc(t)}</button>`).join("")}</div>
            <div class="ligne"><input type="text" id="texte-perso" placeholder="Ton texte…" style="flex:1"><button class="btn" data-a="texte-perso">Ajouter</button></div>
            <div class="grille" style="grid-template-columns:1fr 1fr">
              <label class="ch">Sur la scène <select id="texte-scene">${scenes.map((s, k) => `<option value="${s.id}" ${P.sceneTexte === s.id ? "selected" : ""}>Scène ${k + 1} — ${esc((s.titre || "").slice(0, 24))}</option>`).join("")}</select></label>
              <label class="ch">Style <select id="texte-style">${STYLES_TEXTE.map(s => `<option value="${s.id}">${s.nom}</option>`).join("")}</select></label>
            </div>
            <div class="chips" id="texte-pos">${[["haut", "Haut"], ["centre", "Centre"], ["bas", "Bas"]].map(([v, n], i) => `<button class="chip ${(P.texPos || "centre") === v ? "sel" : ""}" data-a="tex-pos" data-v="${v}">${n}</button>`).join("")}</div>
            ${S.textes.length ? `<div class="pile">${S.textes.map(o => { const k = scenes.findIndex(s => s.id === o.sceneId); return `<div class="serie"><div class="t"><b>${esc(o.texte)}</b><span class="petit">Scène ${k + 1} · ${esc(STYLES_TEXTE.find(s => s.id === o.style)?.nom || "")} · ${esc(o.pos)}</span></div><button class="btn mini" data-a="texte-voir" data-id="${o.id}">Voir</button><button class="btn mini danger" data-a="texte-suppr" data-id="${o.id}">✕</button></div>`; }).join("")}</div>` : `<p class="petit">Aucun texte ajouté. Les transitions « au noir » sont idéales pour un « 1 semaine plus tard ».</p>`}
            ${suggestionsTextes()}
          </div>
        </div>
      </div>`;
  },

  titre() {
    return entete("Titre", "Trois <span class='dore'>titres</span> pour ta série", "Choisis celui qui donne envie de cliquer, ou écris le tien.") + `
      ${P.enCours && P.tache === "titres" ? `<div class="carte attente"><div class="spin"></div>Je cherche des titres accrocheurs…</div>` : ""}
      <div class="grille g3">${S.titres.map(t => `<button class="choix titre-c ${S.titre === t.titre ? "sel" : ""}" data-a="titre" data-v="${esc(t.titre)}" style="padding:24px"><span class="num">Titre</span><h3 style="margin:8px 0">${esc(t.titre)}</h3><p class="petit">${esc(t.accroche || "")}</p></button>`).join("")}</div>
      <div class="carte pile" style="margin-top:18px;max-width:760px">
        <div class="ligne"><button class="btn" data-a="titres" ${P.enCours ? "disabled" : ""}>↻ 3 autres titres</button></div>
        <label class="ch">Ou ton propre titre <input type="text" id="titre-perso" value="${esc(S.titres.some(t => t.titre === S.titre) ? "" : S.titre)}" placeholder="Mon titre…"></label>
      </div>`;
  },

  couverture() {
    const fc = formatCouv();
    return entete("Couverture", "Trois <span class='dore'>couvertures</span>", "Créées avec ChatGPT, avec ton titre « " + esc(S.titre) + " ». Choisis d'abord le format, puis ta couverture préférée.") + `
      <div class="carte pile" style="margin-bottom:18px"><h3>Format des couvertures et miniatures</h3>
        <div class="chips">${FORMATS_COUV.map(f => `<button class="chip ${fc.id === f.id ? "sel" : ""}" data-a="couv-format" data-v="${f.id}">${f.nom} · ${f.usage}</button>`).join("")}</div>
        ${imgChrome() ? vueAtelier() : ""}</div>
      <div class="grille" style="grid-template-columns:repeat(auto-fill,minmax(0,${fc.w >= fc.h ? 360 : 260}px));justify-content:start;gap:14px">${[0, 1, 2].map(k => { const c = S.couvs[k] || {}; return `
        <div class="choix couv ${S.couvChoisie === k ? "sel" : ""}" ${c.img ? `data-a="couv" data-i="${k}"` : ""} role="button" tabindex="0">
          <div class="vis" style="aspect-ratio:${fc.w}/${fc.h}">${c.img ? `<img src="${URLS.get(c.img)}" alt="Couverture ${k + 1}">` : c.etat === "encours" ? `<div class="shimmer"></div><div class="attente"><div class="spin"></div>ChatGPT dessine…</div>` : c.etat === "chrome" ? `<div class="attente">⏳ En attente de Claude in Chrome</div>` : c.etat === "erreur" ? `<div class="attente">⚠ ${esc(c.err || "Erreur")}</div>` : `<div class="attente">En attente</div>`}</div>
          <div class="corps"><b>Couverture ${k + 1}</b>${imgChrome() ? `<button class="btn mini" data-a="copier-couv" data-i="${k}">📋 Prompt</button>` : ""}<span class="espace"></span><button class="btn mini" data-a="couv-refaire" data-i="${k}">↻ Refaire</button><label class="btn mini">Importer<input type="file" accept="image/*" hidden data-import="couv" data-i="${k}"></label></div>
        </div>`; }).join("")}</div>
      <div class="ligne" style="margin-top:16px"><button class="btn ${S.couvs.some(c => c?.img || c?.etat) ? "" : "lumiere"}" data-a="couvs" ${P.enCours ? "disabled" : ""}>${S.couvs.some(c => c?.img || c?.etat) ? "↻ Refaire les 3 couvertures" : "✦ Créer les 3 couvertures en " + esc(fc.id)}</button></div>`;
  },

  export() {
    const d = dimensions(resCourante().court);
    const peutDossier = !ARTEFACT && "showDirectoryPicker" in window;
    return entete("Enregistrer", "Ta série est <span class='dore'>prête</span>", "Choisis toi-même le dossier où enregistrer ta vidéo montée et sa page de couverture.") + `
      <div class="studio">
        <div class="studio-ecran">${S.export.video ? `<div class="toile"><video src="${URLS.get(S.export.video)}" controls playsinline style="max-height:62vh;max-width:100%"></video></div>` : vueEcran()}</div>
        <div class="pile">
          <div class="carte pile">
            <div class="resume">
              <div><small>Titre</small><b>${esc(S.titre)}</b></div>
              <div><small>Langue</small><b>${esc(langueCourante().nom)}</b></div>
              <div><small>Style</small><b>${esc(styleCourant()?.nom || "")}</b></div>
              <div><small>Format</small><b>${esc(S.format)} · ${d.w}×${d.h}</b></div>
              <div><small>Scènes</small><b>${S.prod.scenes.length}</b></div>
              <div><small>Sous-titres</small><b>${S.st.actif ? esc(SOUS_TITRES.find(m => m.id === S.st.modele)?.nom || "Oui") : "Non"}</b></div>
            </div>
            ${S.couvChoisie >= 0 && S.couvs[S.couvChoisie]?.img ? `<img src="${URLS.get(S.couvs[S.couvChoisie].img)}" alt="Couverture" style="width:120px;border-radius:12px;aspect-ratio:3/4;object-fit:cover">` : ""}
          </div>
          <div class="carte pile">
            <h3>1 · ${ARTEFACT ? "L'enregistrement" : "Le dossier"}</h3>
            ${ARTEFACT ? `<p class="petit">Les fichiers sont téléchargés : tu confirmes chaque enregistrement. Pour choisir le dossier à chaque fois, active dans Chrome « Demander dans quel dossier enregistrer chaque fichier » (Paramètres › Téléchargements).</p>` : peutDossier ? `<button class="btn ${P.dossier ? "ok" : ""}" data-a="dossier">${P.dossier ? "📁 " + esc(P.dossier.name) + " — changer" : "📁 Choisir un autre dossier"}</button><p class="petit">Par défaut : <b>Ce PC › Téléchargements</b>. Le dossier choisi est mémorisé pour les prochaines fois.</p>` : `<p class="petit">Ton navigateur ne permet pas de choisir un dossier (utilise Chrome ou Edge sur ordinateur pour cela). Les fichiers seront téléchargés et tu pourras les ranger où tu veux.</p>`}
            ${ARTEFACT ? "" : `<label class="interrupteur"><input type="checkbox" id="opt-rushes" ${P.optRushes ? "checked" : ""}> Ajouter les rushes (personnages, images de référence, clips)</label>`}
            <label class="interrupteur"><input type="checkbox" id="opt-srt" ${P.optSrt !== false ? "checked" : ""}> Ajouter le fichier de sous-titres (.srt)</label>
          </div>
          <div class="carte pile">
            <h3>2 · Monter et enregistrer</h3>
            <p class="petit">Le montage final se calcule en temps réel (${fmtLong(P.totalMontage || S.duree.s)} environ). Garde cet onglet ouvert et au premier plan pendant le rendu.</p>
            <div class="progression"><i id="rendu-prog" style="width:${S.export.fait ? 100 : 0}%"></i></div>
            <p class="petit" id="rendu-info">${S.export.fait ? "✓ Enregistré : " + esc(S.export.fichiers.join(", ")) : ""}</p>
            <div class="ligne"><button class="btn lumiere" data-a="rendu" ${P.rendu ? "disabled" : ""}>${S.export.fait ? "↻ Refaire et enregistrer" : "🎬 Monter et enregistrer"}</button>
            ${S.export.video ? `<button class="btn" data-a="retelecharger">⬇ Télécharger encore</button>` : ""}</div>
          </div>
        </div>
      </div>`;
  }
};

/* ---------- Morceaux de vues ---------- */
function vuePerso(p, k) {
  return `<div class="choix perso" id="pe-${p.id}">
    <div class="vis">${p.img ? `<img src="${URLS.get(p.img)}" alt="${esc(p.nom)}">` : p.etat === "encours" ? `<div class="shimmer"></div><div class="attente"><div class="spin"></div>Création…</div>` : p.etat === "chrome" ? `<div class="attente">⏳ En attente de Claude in Chrome<br><span class="petit">ChatGPT</span></div>` : p.etat === "erreur" ? `<div class="attente">⚠ ${esc(p.err || "")}</div>` : `<div class="attente">En attente</div>`}</div>
    <div class="corps"><h3>${esc(p.nom)}</h3><p>${esc(p.role ? p.role + " — " : "")}${esc(p.apparence || "")}</p>
      <div class="outils"><button class="btn mini" data-a="perso-refaire" data-i="${k}">↻ Refaire</button>${imgChrome() ? `<button class="btn mini" data-a="copier" data-t="perso" data-i="${k}">📋 Prompt</button>` : ""}${p.img ? `<button class="btn mini" data-a="telecharger" data-t="perso" data-i="${k}">⬇</button>` : ""}<label class="btn mini">Importer<input type="file" accept="image/*" hidden data-import="perso" data-i="${k}"></label></div>
      <details class="prompts"><summary>Modifier</summary><textarea data-champ="prod.persos.${k}.apparence">${esc(p.apparence || "")}</textarea><textarea data-champ="prod.persos.${k}.tenue" placeholder="Tenue">${esc(p.tenue || "")}</textarea><button class="btn mini" data-a="perso-refaire" data-i="${k}" style="margin-top:6px">Appliquer et refaire</button></details>
    </div></div>`;
}
function badge(etat, ok, nom) {
  if (ok) return `<span class="statut ok">${nom} ✓</span>`;
  if (etat === "chrome") return `<span class="statut run">${nom} · Claude in Chrome</span>`;
  if (etat === "encours") return `<span class="statut run">${nom}…</span>`;
  if (etat === "erreur") return `<span class="statut err">${nom} ⚠</span>`;
  return `<span class="statut">${nom}</span>`;
}
function vueScene(s, k, f) {
  const w = f.w, h = f.h;
  const taille = `aspect-ratio:${w}/${h};width:min(100%, calc(460px * ${w} / ${h}))`;
  const locuteur = S.prod.persos.find(p => p.id === s.locuteur)?.nom || (s.locuteur && s.locuteur !== "narrateur" ? s.locuteur : "Narration");
  const media = s.local
    ? (s.img ? `<img src="${URLS.get(s.img)}" alt="" style="animation:kb 8s ease-in-out infinite alternate">` : "")
    : s.vid ? `<video src="${URLS.get(s.vid)}" controls playsinline preload="metadata"></video>` : "";
  return `<article class="scene ${s.valide ? "valide" : ""}" id="sc-${s.id}">
    <div class="scene-tete"><span class="scene-num">${String(k + 1).padStart(2, "0")}</span>
      <div><h3>${esc(s.titre || "Scène " + (k + 1))}</h3><span class="petit">${esc(s.decor || "")}${s.temps ? " · " + esc(s.temps) : ""}</span></div>
      <span class="espace"></span>${badge(s.imgEtat, !!s.img, "Image")}${badge(s.vidEtat, !!(s.vid || s.local), s.local ? "Animée" : "Vidéo")}
      <button class="btn mini ${s.valide ? "ok plein" : "ok"}" data-a="valider" data-i="${k}" ${s.img && (s.vid || s.local) ? "" : "disabled"}>${s.valide ? "✓ Validée" : "Valider la scène"}</button>
    </div>
    <div class="duo">
      <div>
        <div class="ecran" style="${taille}"><span class="etiq">Image de référence</span>
          ${s.img ? `<img src="${URLS.get(s.img)}" alt="Image de référence scène ${k + 1}">` : s.imgEtat === "encours" ? `<div class="shimmer"></div><div class="attente"><div class="spin"></div>Image en création…</div>` : s.imgEtat === "chrome" ? `<div class="attente">⏳ En attente de Claude in Chrome<br><span class="petit">ChatGPT</span></div>` : s.imgEtat === "erreur" ? `<div class="attente">⚠ ${esc(s.imgErr || "")}</div>` : `<div class="vide">En attente</div>`}
        </div>
        <div class="outils"><button class="btn mini" data-a="img-refaire" data-i="${k}">↻ Refaire l'image</button>${imgChrome() ? `<button class="btn mini" data-a="copier" data-t="img" data-i="${k}">📋 Prompt</button>` : ""}${s.img ? `<button class="btn mini" data-a="telecharger" data-t="img" data-i="${k}">⬇ Télécharger</button>` : ""}<label class="btn mini">Importer une image<input type="file" accept="image/*" hidden data-import="img" data-i="${k}"></label></div>
      </div>
      <div>
        <div class="ecran" style="${taille}"><span class="etiq">${s.local ? "Image animée" : "Vidéo"}</span>
          ${media || (s.vidEtat === "chrome" ? `<div class="attente">⏳ En attente de Claude in Chrome<br><span class="petit">Grok Bot, puis Grok Imagine si plus de crédit</span></div>` : s.vidEtat === "encours" ? `<div class="shimmer"></div><div class="attente"><div class="spin"></div>Vidéo en création… (1 à 5 min)</div>` : s.vidEtat === "erreur" ? `<div class="attente">⚠ ${esc(s.vidErr || "")}<br><span class="petit">Essaie « Animer l'image » ou importe ta vidéo.</span></div>` : `<div class="vide">${s.img ? "Prête à être animée" : "Attend son image de référence"}</div>`)}
        </div>
        <div class="outils"><button class="btn mini" data-a="vid-refaire" data-i="${k}" ${s.img ? "" : "disabled"}>↻ Refaire la vidéo</button>${vidChrome() ? `<button class="btn mini" data-a="copier" data-t="vid" data-i="${k}">📋 Prompt</button>` : ""}<button class="btn mini" data-a="vid-local" data-i="${k}" ${s.img ? "" : "disabled"}>✦ Animer l'image</button><label class="btn mini">Importer une vidéo<input type="file" accept="video/*" hidden data-import="vid" data-i="${k}"></label></div>
      </div>
    </div>
    ${s.dialogue ? `<p class="dialogue"><b>${esc(locuteur)}</b> « ${esc(s.dialogue)} »</p>` : `<p class="dialogue"><b>Sans dialogue</b> ${esc(s.action || "")}</p>`}
    <details class="prompts"><summary>✎ Modifier cette scène (consigne, dialogue, prompts)</summary>
      <label class="ch" style="margin-top:10px">Dis ce que tu veux changer, en une phrase
        <textarea data-champ="prod.scenes.${k}.consigne" placeholder="ex. Mets-la sous la pluie, plan plus serré, elle sourit">${esc(s.consigne || "")}</textarea></label>
      <div class="outils"><button class="btn mini" data-a="consigne" data-cible="img" data-i="${k}">Appliquer à l'image</button><button class="btn mini" data-a="consigne" data-cible="vid" data-i="${k}">Appliquer à la vidéo</button></div>
      <label class="ch" style="margin-top:10px">Dialogue (${esc(langueCourante().nom)})<textarea data-champ="prod.scenes.${k}.dialogue">${esc(s.dialogue || "")}</textarea></label>
      <label class="ch">Prompt image<textarea data-champ="prod.scenes.${k}.promptImage">${esc(s.promptImage || "")}</textarea></label>
      <label class="ch">Prompt vidéo<textarea data-champ="prod.scenes.${k}.promptVideo">${esc(s.promptVideo || "")}</textarea></label>
    </details>
  </article>`;
}
function vueEcran() {
  return `<div class="toile"><canvas id="toile"></canvas></div>
    <div class="commandes"><button class="btn rond lumiere" data-a="lecture" id="b-lecture" aria-label="Lecture">▶</button>
    <input type="range" id="curseur" min="0" max="1" step="0.01" value="0" aria-label="Position">
    <span class="temps" id="temps">0:00 / 0:00</span>
    <button class="btn rond fantome" data-a="son" id="b-son" aria-label="Son">${P.muet ? "🔇" : "🔊"}</button></div>`;
}
function apercuST(m) {
  const mots = m.maj ? "LE SECRET EST LÀ" : "Le secret est là";
  const base = `font-family:'${m.police}';font-weight:${m.graisse};font-size:${m.anim === "mot" ? 26 : 17}px;${m.italique ? "font-style:italic;" : ""}`;
  const contour = m.contour ? `-webkit-text-stroke:1px ${m.contour};paint-order:stroke fill;text-shadow:0 2px 0 ${m.contour};` : "";
  const fond = m.fond ? `background:${m.fond};padding:4px 8px;border-radius:6px;` : "";
  if (m.anim === "degrade") return `<span style="${base}background:linear-gradient(90deg,${m.couleur},${m.accent});-webkit-background-clip:text;color:transparent">${mots}</span>`;
  if (m.anim === "mot") return `<span style="${base}color:${m.accent};${contour}">${m.maj ? "SECRET" : "secret"}</span>`;
  if (m.anim === "neon") return `<span style="${base}color:#fff;text-shadow:0 0 8px ${m.accent},0 0 16px ${m.accent}">${mots}</span>`;
  if (m.anim === "surligne") return `<span style="${base}color:${m.couleur}">Le <span style="background:${m.accent};padding:0 4px;border-radius:4px">secret</span> est là</span>`;
  const w = mots.split(" ");
  return `<span style="${base}color:${m.couleur};${contour}${fond}">${w.map((x, i) => i === 1 && (m.anim === "karaoke" || m.anim === "pop") ? `<span style="color:${m.accent}">${x}</span>` : x).join(" ")}</span>`;
}
function suggestionsTextes() {
  const sug = S.prod.scenes.map((s, k) => s.temps ? { k, t: s.temps, id: s.id } : null).filter(Boolean).filter(x => !S.textes.some(o => o.sceneId === x.id && o.texte === x.t));
  if (!sug.length) return "";
  return `<p class="petit">💡 Suggestions du scénario :</p><div class="chips">${sug.map(x => `<button class="chip" data-a="texte-sug" data-id="${x.id}" data-v="${esc(x.t)}">Scène ${x.k + 1} : ${esc(x.t)}</button>`).join("")}</div>`;
}

/* ---------- Après rendu ---------- */
const APRES = {
  style() {
    const f = $("#filtre-style");
    f?.addEventListener("input", () => { P.filtreStyle = f.value; const pos = f.selectionStart; rendre().then(() => { const n = $("#filtre-style"); n.focus(); n.setSelectionRange(pos, pos); }); });
    chargerApercus();
  },
  duree() {
    const c = $("#duree-champ");
    c.addEventListener("input", () => {
      S.duree.brut = c.value; S.duree.s = parseDuree(c.value); sauver();
      $("#duree-info").innerHTML = S.duree.s ? `= <b>${fmtLong(S.duree.s)}</b> · environ <b>${nbScenes()} scènes</b> de ${S.ia.secondes} s (avant coupe des blancs)` : "Je n'ai pas compris cette durée. Exemples : 45, 1:30, 2 min, 1 h 10.";
      $$(".chip[data-a=duree]").forEach(b => b.classList.toggle("sel", +b.dataset.v === S.duree.s));
      majPied();
    });
  },
  montage() { monterLecteur(true); },
  soustitres() { monterLecteur(false); },
  export() { if (!S.export.video) monterLecteur(false); },
  titre() {
    if (!S.titres.length && !P.enCours) genererTitres();
    const c = $("#titre-perso");
    c?.addEventListener("input", () => { S.titre = c.value.trim(); sauver(); $$(".titre-c").forEach(b => b.classList.toggle("sel", b.dataset.v === S.titre)); majPied(); });
  },
  couverture() { }
};

/* ======================================================================
   HISTOIRES
   ====================================================================== */
async function analyserLien() {
  const lien = S.source.lien.trim();
  if (!lien && !P.fichierSource) { toast("Colle un lien ou dépose un fichier vidéo.", "err"); return; }
  if (ARTEFACT && !P.fichierSource) {
    P.tache = "histoire"; P.enCours = true; P.message = "Claude ouvre le lien dans ton Chrome pour regarder et écouter la vidéo… (colle la phrase de l'atelier à Claude si ce n'est pas déjà fait)";
    await atelierEnvoyer([{ type: "lien", k: S.id, titre: "Analyse du lien", outil: "Chrome", prompt: `Ouvre ce lien dans Chrome : ${lien}
Regarde la vidéo en entier avec le son (et sa description). Puis écris le document resultats/lien-${S.id} = {"key":"lien-${S.id}","ts":<maintenant en ms>,"analyse":{"resume":"ce qui se passe, 2-3 phrases","style_visuel":"...","ambiance":"...","rythme":"...","type_personnages":"...","structure":"...","accroche":"...","dialogues":"répliques principales entendues","style_suggere":"un id parmi : ${STYLES.map(s => s.id).join(", ")}"}}. Aucun fichier à envoyer pour cet élément.` }]);
    await rendre(); return;
  }
  if (!IA.connecte()) await IA.connecter();
  P.enCours = true; P.tache = "histoire"; P.message = "Je regarde et j'écoute la vidéo…"; await rendre();
  try {
    const meta = lien ? await IA.lireLien(lien) : {};
    const images = [];
    let transcription = "";
    if (P.fichierSource) {
      P.message = "J'extrais les images clés de la vidéo…"; await rendre();
      const pl = await Media.planche(P.fichierSource, 6);
      images.push(pl.url);
      P.message = "J'écoute la bande-son…"; await rendre();
      transcription = (await IA.transcrire(P.fichierSource)) || "";
    }
    if (meta.miniature) images.push(meta.miniature);
    P.message = "J'analyse le style, l'ambiance et les personnages…"; await rendre();
    const consigne = `Analyse cette vidéo de réseau social pour pouvoir en créer une version originale.
Lien : ${lien || "(fichier local)"}
Titre / description publique : ${meta.titre || "inconnu"}
Auteur : ${meta.auteur || "inconnu"} — Plateforme : ${meta.plateforme || "inconnue"}
${transcription ? "Transcription de l'audio : " + transcription.slice(0, 3000) : "Pas de transcription disponible."}
${images.length ? "Les images jointes sont des captures de la vidéo (planche contact) et/ou sa miniature." : ""}
Identifie le style visuel exact, l'ambiance, le rythme, le type de personnages, la structure narrative et le type d'accroche.
Format : {"resume": "ce qui se passe, 2-3 phrases", "style_visuel": "...", "ambiance": "...", "rythme": "...", "type_personnages": "...", "structure": "...", "accroche": "...", "style_suggere": "un id parmi : ${STYLES.map(s => s.id).join(", ")}"}
Réponds en français.`;
    let a;
    try { a = await IA.json(consigne, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur], images }); }
    catch (e) { a = await IA.json(consigne, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] }); }
    S.source.analyse = a; sauver();
    await proposer(true);
  } catch (e) { toast(e.message, "err"); }
  finally { P.enCours = false; await rendre(); }
}

async function proposer(interne = false) {
  const m = S.source.mode;
  if (m === "phrase" && !S.source.phrase.trim()) { toast("Écris d'abord ta phrase.", "err"); return; }
  if (m === "lien" && !S.source.analyse && !interne) return analyserLien();
  if (!IA.connecte()) { try { await IA.connecter(); } catch (e) { toast(e.message, "err"); return; } }
  P.enCours = true; P.tache = "histoire"; P.message = "J'imagine 6 histoires pour toi…"; await rendre();
  try {
    let source = "";
    if (m === "lien") source = `Recrée À TA FAÇON l'histoire de cette vidéo, dans LE MÊME STYLE (même ambiance, même rythme, même type d'accroche et de structure), mais avec de NOUVEAUX personnages, de nouveaux noms et une intrigue renouvelée. Ne copie rien mot pour mot.\nAnalyse de la vidéo : ${JSON.stringify(S.source.analyse)}`;
    if (m === "phrase") source = `Imagine 6 histoires différentes à partir de cette idée de l'utilisateur : « ${S.source.phrase.trim()} ». Explore 6 angles vraiment différents (genres, tons, rebondissements).`;
    if (m === "pdf") { if (!S.prod.pdf) { toast("Dépose d'abord ton PDF.", "err"); return; } source = `Propose 6 variantes d'histoire inspirées du document ci-dessous : même univers, même style et même ton, avec des angles et rebondissements différents.${textePDF()}`; }
    if (m === "invente") source = `Invente 6 histoires originales et très captivantes${S.source.genres.length ? ", dans ces genres : " + S.source.genres.join(", ") : ", de genres variés"}.`;
    const deja = S.propositions.map(h => h.titre).filter(Boolean);
    const r = await IA.json(`Tu es un showrunner de séries vidéo courtes à succès sur les réseaux sociaux.
${source}
${deja.length ? "Évite ces histoires déjà proposées : " + deja.join(" ; ") : ""}
Chaque histoire doit accrocher dès les 3 premières secondes, avoir des personnages forts et un rebondissement.
Format : {"histoires": [{"titre": "...", "accroche": "une phrase choc", "resume": "3 à 4 phrases", "genre": "...", "ton": "...", "personnages": [{"nom": "...", "role": "..."}]}]} — exactement 6 histoires, en français.`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    const hs = (r.histoires || r).slice(0, 6);
    if (!hs.length) throw new Error("Aucune histoire reçue, réessaie.");
    S.propositions = hs; S.choix = -1;
    if (S.source.analyse?.style_suggere && !S.style && STYLES.find(s => s.id === S.source.analyse.style_suggere)) S.style = S.source.analyse.style_suggere;
    sauver();
    toast("6 histoires t'attendent. Choisis ta préférée !", "ok");
  } catch (e) { toast(e.message, "err"); }
  finally { P.enCours = false; await rendre(); }
}

async function chargerApercus() {
  if (ARTEFACT) {
    const d = await Store.db(); if (!d) return;
    const snap = await d.collection("apercus").get().catch(() => null);
    snap?.docs.forEach(x => { const v = x.data(); if (v?.asset) P.apercus.set(x.id, "/_blob/" + v.asset); });
  } else for (const s of STYLES) {
    if (P.apercus.has(s.id)) continue;
    const b = await Store.fichier("apercu:" + s.id).catch(() => null);
    if (b) P.apercus.set(s.id, URL.createObjectURL(b));
  }
  $$(".style-c").forEach(btn => { const u = P.apercus.get(btn.dataset.v); const v = btn.querySelector(".vis"); if (u && !v.querySelector("img")) v.innerHTML = `<img src="${u}" alt="">`; });
}
async function genererApercus() {
  if (ARTEFACT) {
    const items = STYLES.filter(s => !P.apercus.has(s.id)).map(s => ({ type: "apercu", k: s.id, titre: `Aperçu du style n° ${s.num} « ${s.nom} »`, outil: "ChatGPT", prompt: `${s.prompt}. A young woman and a small fox walking on a hill at sunset, storytelling illustration, vertical 4:5 image, no text.` }));
    if (!items.length) { toast("Les 64 aperçus existent déjà."); return; }
    if (!(await confirmer("Créer les aperçus des styles ?", `Claude va créer ${items.length} image(s) de référence avec ChatGPT dans ton Chrome, une par style, avec la même scène pour comparer. Elles seront gardées pour toutes tes séries.`, "Envoyer à l'atelier"))) return;
    return atelierEnvoyer(items);
  }
  if (!(await confirmer("Créer 64 aperçus IA ?", "Je vais générer une image d'exemple pour chacun des 64 styles avec ChatGPT Images. Cela prend du temps et utilise ton crédit Puter. Les aperçus sont gardés pour toutes tes prochaines séries.", "Créer les aperçus"))) return;
  if (!IA.connecte()) await IA.connecter();
  P.enCours = true; await rendre();
  let n = 0;
  for (const s of STYLES) {
    if (P.apercus.has(s.id)) continue;
    try {
      const b = await IA.image(`${s.prompt}. A young woman and a small fox walking on a hill at sunset, storytelling illustration, no text.`, { modele: "gpt-image-1", orientation: "portrait" });
      const petit = await Media.ajuster(b, 320, 400, "image/jpeg");
      await Store.mettreFichier("apercu:" + s.id, petit);
      P.apercus.set(s.id, URL.createObjectURL(petit));
      const btn = $(`.style-c[data-v="${s.id}"] .vis`); if (btn) btn.innerHTML = `<img src="${P.apercus.get(s.id)}" alt="">`;
      n++;
    } catch (e) { toast(s.nom + " : " + e.message, "err"); break; }
  }
  P.enCours = false; toast(n + " aperçus créés.", "ok"); await rendre();
}

/* ======================================================================
   PRODUCTION AUTOMATIQUE
   ====================================================================== */
function contexte() {
  const h = histoire() || {}, st = styleCourant(), l = langueCourante(), f = formatCourant();
  return `HISTOIRE CHOISIE : ${h.titre} — ${h.accroche}\n${h.resume}\nPersonnages prévus : ${(h.personnages || []).map(p => p.nom + " (" + p.role + ")").join(", ")}
LANGUE DES DIALOGUES : ${l.ia}
STYLE VISUEL : ${st.nom} — ${st.prompt}
FORMAT : ${f.id} (${orientation()})
${S.source.analyse ? "INSPIRATION (même style, nouveaux personnages) : " + JSON.stringify(S.source.analyse) : ""}`;
}

async function ecrireScenario() {
  const N = nbScenes(), sec = S.ia.secondes, l = langueCourante();
  const doc = textePDF();
  const M = await modeles(), MS = modeleStyle();
  journal(doc ? `Je lis ton PDF « ${S.prod.pdf.nom} » et j'en tire la bible de la série…` : `J'écris la bible de la série (${N} scènes de ${sec} s)…`);
  const bible = await IA.json(`Tu es scénariste et directeur artistique d'une série vidéo courte.
${contexte()}${doc}
Durée totale visée : ${S.duree.s} secondes, découpée en ${doc ? `autant de scènes que le DOCUMENT en définit, dans son ordre (s'il n'en définit pas : EXACTEMENT ${N} scènes)` : `EXACTEMENT ${N} scènes`} d'environ ${sec} secondes.
Crée la bible : personnages principaux (2 à 5) avec une description physique TRÈS précise et constante (âge, visage, cheveux, morphologie, peau, signes distinctifs) et une tenue fixe, puis le plan des ${N} scènes.
Pour "temps" : si la scène commence après une ellipse temporelle, écris le texte à afficher en ${l.ia} (ex. "1 week later"), sinon "".${MS ? `

MODÈLE P1 DU STYLE « ${styleCourant().nom} » (l'application le recopie mot pour mot ; toi, tu fournis seulement ce qui remplit ses crochets) :
<<<P1
${MS.p1}
P1>>>
RÈGLES DE REMPLISSAGE DU P1 :
${M.regles_p1}
Pour chaque personnage, ajoute donc : "matiere" = ce qui remplace ${MS.p1.includes("[PIERRE]") ? "[PIERRE] (la pierre précieuse, en anglais)" : MS.p1.includes("[FRUIT]") ? "[FRUIT] (le fruit, en anglais)" : "rien (mets \"\")"} ; ${MS.p1.includes("[VISAGE]") ? `"visage" = ce qui remplace [VISAGE], en anglais ; ` : ""}"description_en" = ce qui remplace [DESCRIPTION DU PERSO], en anglais, selon ces règles.` : ""}
Format : {"titre": "...", "synopsis": "3 phrases en français", "personnages": [{"id": "p1", "nom": "...", "role": "...", "age": "...", "apparence": "description physique détaillée en anglais", "tenue": "tenue en anglais", "personnalite": "...", "voix": "type de voix en anglais"${MS ? `, "matiere": "...", ${MS.p1.includes("[VISAGE]") ? `"visage": "...", ` : ""}"description_en": "..."` : ""}${doc ? `, "prompt_image": "le prompt d'image de ce personnage recopié TEL QUEL depuis le DOCUMENT s'il y en a un, sinon \"\""` : ""}}], "plan": [{"n": 1, "resume": "en français", "temps": ""}]}`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
  if (!bible.plan?.length || !bible.personnages?.length) throw new Error("Bible incomplète, réessaie.");
  S.prod.bible = { titre: bible.titre, synopsis: bible.synopsis, plan: bible.plan };
  S.prod.persos = bible.personnages.map(p => ({ ...p, id: p.id || uid(), img: "", etat: "attente" }));
  sauver(); await rendreProd();
  const scenes = [];
  const lot = 8;
  for (let a = 0; a < bible.plan.length; a += lot) {
    if (P.pause) throw new Error("pause");
    const morceau = bible.plan.slice(a, a + lot);
    journal(`J'écris le détail des scènes ${a + 1} à ${a + morceau.length}…`);
    const r = await IA.json(`Tu es scénariste et réalisateur. Écris le détail de ces scènes.
${contexte()}${doc}${doc ? "\nPour ces scènes, si le DOCUMENT donne des prompts d'image, d'animation ou des dialogues, recopie-les TELS QUELS dans prompt_image, prompt_video et dialogue (sans traduire, résumer ni compléter), et mets \"du_document\": true. Sinon écris-les toi-même et mets \"du_document\": false." : ""}
PERSONNAGES : ${JSON.stringify(S.prod.persos.map(({ id, nom, role, apparence, tenue, voix, matiere }) => ({ id, nom, role, apparence, tenue, voix, matiere })))}
SYNOPSIS : ${bible.synopsis}
PLAN COMPLET : ${bible.plan.map(p => p.n + ". " + p.resume).join(" | ")}
SCÈNES À DÉTAILLER : ${JSON.stringify(morceau)}
Chaque scène dure environ ${sec} secondes : le dialogue doit tenir dans ce temps (maximum ${Math.round(sec * 2.4)} mots), naturel et percutant, en ${l.ia}. Une scène peut être sans dialogue ("").
"transition" vers cette scène parmi : cut, fade, fadeblack, slide, zoom, flash, wipe, blur (fadeblack pour les ellipses temporelles).
"prompt_image" (anglais) : description précise de l'image de référence de la scène : cadrage, décor, lumière, position et expression des personnages (cite-les par leur nom), sans texte.
${MS ? `MODÈLE P2 DU STYLE « ${styleCourant().nom} » (l'application le recopie mot pour mot ; toi, tu remplis ses crochets) :
<<<P2
${MS.p2}
P2>>>
RÈGLES DE REMPLISSAGE DU P2 :
${M.regles_p2}
Pour chaque scène, ajoute "decor_en" = ce qui remplace [DÉCOR] et "moment_en" = ce qui remplace [CE QUI SE PASSE], en anglais, selon ces règles (les personnages sont désignés par leur ${MS.p1.includes("[FRUIT]") ? "fruit" : "apparence"} et leur nom).

MODÈLE ET RÈGLES DU PROMPT D'ANIMATION P3 :
<<<P3
${M.p3}
P3>>>
"prompt_video" = le PROMPT D'ANIMATION COMPACT ci-dessus, écrit EN ENTIER et rempli pour cette scène, selon ses règles, avec : durée ${sec} secondes, format ${texteFormat(S.format)}${l.id !== "fr" ? `, et des répliques en ${l.ia} (remplace « natural French from France » par « natural ${l.ia} »)` : ""}. Les répliques sont exactement celles du champ "dialogue". Mets aussi "p3": true.` : `"prompt_video" (anglais) : mouvement de caméra, actions, expressions, sons d'ambiance, rythme sur ${sec} secondes.`}
Format : {"scenes": [{"n": 1, "titre": "titre court en français", "decor": "en français", "personnages": ["p1"], "action": "en français", "locuteur": "id du personnage qui parle ou narrateur", "dialogue": "...", "emotion": "...", "transition": "fade", "temps": "", "prompt_image": "...", "prompt_video": "..."}]}`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    for (const s of (r.scenes || [])) scenes.push(s);
    S.prod.scenes = scenes.map((s, k) => versScene(s, k, bible.plan));
    sauver(); await rendreProd();
  }
  journal(`Scénario terminé : ${S.prod.scenes.length} scènes.`);
}
function versScene(s, k, plan) {
  return {
    id: uid(), n: k + 1, titre: s.titre || "", decor: s.decor || "", persos: s.personnages || [], action: s.action || "",
    locuteur: s.locuteur || "", dialogue: s.dialogue || "", emotion: s.emotion || "", transition: TRANSITIONS.some(t => t.id === s.transition) ? s.transition : (k ? "fade" : "cut"),
    temps: s.temps || plan?.[k]?.temps || "", promptImage: s.prompt_image || s.action || "", promptVideo: s.prompt_video || s.action || "", duDocument: s.du_document === true,
    decorEn: s.decor_en || "", momentEn: s.moment_en || "", modeleP3: s.p3 === true || /^Animate the attached image/.test(s.prompt_video || ""),
    img: "", vid: "", local: false, imgEtat: "attente", vidEtat: "attente", valide: false, consigne: ""
  };
}

function descPersos(ids) {
  const ps = S.prod.persos.filter(p => !ids || !ids.length || ids.includes(p.id) || ids.includes(p.nom));
  return ps.map(p => `${p.nom}: ${p.apparence}; wearing ${p.tenue}`).join(" | ");
}
function promptPerso(p) {
  if (p.prompt_image && p.prompt_image.trim()) return p.prompt_image.trim();
  const MS = modeleStyle();
  if (MS) return remplirFormat(MS.p1, S.persoFormat || "9:16")
    .replaceAll("[FRUIT]", p.matiere || "fruit").replaceAll("[PIERRE]", p.matiere || "gemstone")
    .replaceAll("[VISAGE]", p.visage || "a frozen, too-wide smile and unblinking wide-open eyes")
    .replaceAll("[DESCRIPTION DU PERSO]", p.description_en || `${p.nom}, ${p.age || ""}. ${p.apparence || ""} Wearing ${p.tenue || ""}. ${p.personnalite || ""}`);
  return `${styleCourant().prompt}. Character reference sheet of ${p.nom}, ${p.age || ""}: ${p.apparence}. Wearing ${p.tenue}. Full body standing pose and expressive face close-up, plain neutral background, consistent character design, cinematic lighting. Image format ${S.persoFormat || "3:4"}. No text, no watermark.`;
}
function promptImage(s) {
  if (s.duDocument && s.promptImage) return s.promptImage;
  const MS = modeleStyle();
  if (MS) return remplirFormat(MS.p2, S.format).replaceAll("[DÉCOR]", s.decorEn || s.decor || "").replaceAll("[CE QUI SE PASSE]", s.momentEn || s.promptImage || s.action || "");
  return `${styleCourant().prompt}. ${s.promptImage}. Characters (keep exactly the same look): ${descPersos(s.persos)}. Setting: ${s.decor}. ${orientation()} ${S.format} composition, cinematic framing. No text, no letters, no watermark, no subtitles.`;
}
function promptVideo(s) {
  if (s.duDocument && s.promptVideo) return s.promptVideo;
  if (s.modeleP3 && s.promptVideo) return remplirFormat(s.promptVideo, S.format).replace(/as a \d+(?:\s*\/\s*\d+)?-second/, `as a ${S.ia.secondes || 10}-second`);
  const l = langueCourante(), loc = S.prod.persos.find(p => p.id === s.locuteur);
  const parole = s.dialogue ? `${loc ? loc.nom + " (" + (loc.voix || "natural voice") + ")" : "A narrator"} says in ${l.ia}, clearly and naturally: "${s.dialogue}"` : "No dialogue, only ambient sound.";
  return `${s.promptVideo}. ${parole} Visual style: ${styleCourant().prompt}. Start exactly from the reference image and keep the characters identical: ${descPersos(s.persos)}. No subtitles, no on-screen text.`;
}
async function genPerso(p) {
  if (imgChrome()) { p.etat = "chrome"; p.err = ""; journal(`${p.nom} : en attente de Claude in Chrome (ChatGPT).`); sauver(); await rendrePerso(p); return; }
  p.etat = "encours"; p.err = ""; await rendrePerso(p);
  journal(`Je crée le personnage ${p.nom}…`);
  try {
    const st = styleCourant();
    const pf = (S.persoFormat || "3:4").split(":").map(Number);
    const b = await IA.image(promptPerso(p), { modele: S.ia.image, orientation: pf[0] > pf[1] ? "paysage" : pf[0] === pf[1] ? "carre" : "portrait" });
    if (p.img) await Store.supprimerFichier(p.img);
    p.img = await poserFichier("perso", b); p.etat = "ok";
    journal(`${p.nom} est prêt(e).`);
  } catch (e) { p.etat = "erreur"; p.err = e.message; journal(`⚠ ${p.nom} : ${e.message}`); }
  sauver(); await rendrePerso(p); await rendrePhases();
}
async function genImage(s) {
  if (imgChrome()) { s.imgEtat = "chrome"; s.imgErr = ""; journal(`Image scène ${s.n} : en attente de Claude in Chrome (ChatGPT).`); sauver(); await rendreScene(s); return; }
  s.imgEtat = "encours"; s.imgErr = ""; await rendreScene(s);
  journal(`J'imagine l'image de référence de la scène ${s.n}…`);
  try {
    const st = styleCourant();
    const refP = S.prod.persos.find(p => s.persos.includes(p.id) && p.img);
    const ref = refP ? await Store.fichier(refP.img) : null;
    const b = await IA.image(promptImage(s), { modele: S.ia.image, orientation: orientation(), ref });
    if (s.img) await Store.supprimerFichier(s.img);
    s.img = await poserFichier("image", b); s.imgEtat = "ok"; s.valide = false;
    journal(`Image de la scène ${s.n} prête.`);
  } catch (e) { s.imgEtat = "erreur"; s.imgErr = e.message; journal(`⚠ Image scène ${s.n} : ${e.message}`); }
  sauver(); await rendreScene(s); await rendrePhases();
}
async function genVideo(s) {
  if (vidChrome() && !s.vid) { s.vidEtat = "chrome"; s.vidErr = ""; sauver(); await rendreScene(s); await rendrePhases(); return; }
  if (!s.img) return;
  if (S.ia.video === "local") { s.local = true; s.vidEtat = "ok"; sauver(); await rendreScene(s); await rendrePhases(); return; }
  if (vidChrome()) { s.vidEtat = "chrome"; s.vidErr = ""; journal(`Vidéo scène ${s.n} : en attente de Claude in Chrome (Grok Bot).`); sauver(); await rendreScene(s); await rendrePhases(); return; }
  s.vidEtat = "encours"; s.vidErr = ""; await rendreScene(s);
  journal(`Je tourne la vidéo de la scène ${s.n} (Sora)…`);
  try {
    const [w, h] = tailleVideo().split("x").map(Number);
    const ref = await Media.ajuster(await Store.fichier(s.img), w, h);
    const r = await IA.video(promptVideo(s), { modele: S.ia.video, secondes: S.ia.secondes, taille: tailleVideo(), ref });
    if (s.vid) await Store.supprimerFichier(s.vid);
    s.vid = await poserFichier("video", r.blob); s.local = false; s.vidEtat = "ok"; s.valide = false; s.mt = null; s.transcription = "";
    journal(`Vidéo de la scène ${s.n} prête (${r.mode}).`);
  } catch (e) { s.vidEtat = "erreur"; s.vidErr = e.message; journal(`⚠ Vidéo scène ${s.n} : ${e.message}`); }
  sauver(); await rendreScene(s); await rendrePhases();
}
async function groupe(liste, n, fn) {
  const q = [...liste];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length && !P.pause) await fn(q.shift()); }));
}
async function pilote() {
  if (P.enCours) return;
  if (!IA.connecte()) { try { await IA.connecter(); } catch (e) { toast(e.message, "err"); return; } }
  P.enCours = true; P.pause = false; S.prod.lance = true; sauver();
  await rendreProd();
  try {
    if (!S.prod.scenes.length) await ecrireScenario();
    if (P.pause) return;
    journal("Je crée les personnages…");
    await groupe(S.prod.persos.filter(p => !p.img), 2, genPerso);
    if (P.pause) return;
    journal("Je crée les images de référence des scènes…");
    await groupe(S.prod.scenes.filter(s => !s.img), 2, genImage);
    if (P.pause) return;
    journal("Je passe aux vidéos des scènes…");
    await groupe(S.prod.scenes.filter(s => !s.vid && !s.local && (vidChrome() ? s.vidEtat !== "chrome" : s.img)), 2, genVideo);
    if (!P.pause && (imgChrome() || vidChrome()) && aFaireChrome().length) {
      journal(`${aFaireChrome().length} élément(s) attendent Claude in Chrome. ${ARTEFACT ? "Je les envoie à l'atelier." : "Copie les consignes et colle-les à Claude dans Chrome."}`);
      if (ARTEFACT) await atelierEnvoyer(aFaireChrome());
      toast(ARTEFACT ? "Scénario prêt et envoyé à l'atelier : Claude in Chrome prend le relais." : "Scénario prêt. À Claude in Chrome de jouer : copie les consignes de l'atelier.", "ok", 6000);
    } else if (!P.pause) {
      const err = S.prod.scenes.filter(s => !s.img || !(s.vid || s.local)).length;
      journal(err ? `Terminé avec ${err} scène(s) à reprendre (bouton ↻ ou « Animer l'image »).` : "Tout est généré ! Vérifie chaque scène et valide-la.");
      toast(err ? "Production terminée : quelques scènes sont à reprendre." : "Production terminée : à toi de vérifier et valider !", err ? "" : "ok");
    }
  } catch (e) { if (e.message !== "pause") { journal("⚠ " + e.message); toast(e.message, "err"); } }
  finally { P.enCours = false; if (P.pause) journal("En pause. Clique sur « Reprendre » pour continuer."); sauver(); await rendreProd(); }
}
async function rendreProd() { if (ETAPES[S.etape].id === "production") await rendre(); }
async function rendreScene(s) {
  if (ETAPES[S.etape].id !== "production") return;
  const el = $("#sc-" + s.id);
  if (!el) return rendre();
  await precharger();
  const k = S.prod.scenes.indexOf(s);
  const ouvert = el.querySelector("details")?.open;
  if (el.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA") return;
  el.outerHTML = vueScene(s, k, formatCourant());
  if (ouvert) $("#sc-" + s.id + " details").open = true;
  majPied();
}
async function rendrePerso(p) {
  if (ETAPES[S.etape].id !== "production") return;
  const el = $("#pe-" + p.id);
  if (!el) return rendre();
  if (el.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA") return;
  await precharger();
  el.outerHTML = vuePerso(p, S.prod.persos.indexOf(p));
}
async function rendrePhases() {
  if (ETAPES[S.etape].id !== "production") return;
  const tmp = document.createElement("div"); tmp.innerHTML = VUES.production();
  const n = tmp.querySelector(".pipeline"), o = $(".pipeline");
  if (n && o) o.replaceWith(n);
  majPied();
}

async function appliquerConsigne(k, cible) {
  const s = S.prod.scenes[k];
  if (!s.consigne?.trim()) { toast("Écris d'abord ce que tu veux changer.", "err"); return; }
  if (!IA.connecte()) await IA.connecter();
  toast("Je réécris le prompt…");
  try {
    const champ = cible === "img" ? "promptImage" : "promptVideo";
    const r = await IA.json(`Voici le prompt ${cible === "img" ? "d'image" : "de vidéo"} d'une scène : "${s[champ]}".
Dialogue actuel : "${s.dialogue}".
L'utilisateur veut ce changement : "${s.consigne}".
Réécris le prompt en anglais en appliquant précisément ce changement et en gardant tout le reste identique. Si le changement concerne le dialogue, réécris aussi le dialogue en ${langueCourante().ia}.
Format : {"prompt": "...", "dialogue": "..."}`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    if (r.prompt) s[champ] = r.prompt;
    if (typeof r.dialogue === "string" && r.dialogue.trim()) s.dialogue = r.dialogue;
    s.consigne = ""; sauver();
    if (cible === "img") { await genImage(s); if (s.img && (s.vid || s.local)) toast("Image refaite. Pense à refaire la vidéo pour qu'elle suive la nouvelle image.", ""); }
    else await genVideo(s);
  } catch (e) { toast(e.message, "err"); }
}

/* ======================================================================
   MONTAGE
   ====================================================================== */
async function analyserScenes(maj) {
  const sc = S.prod.scenes;
  for (let k = 0; k < sc.length; k++) {
    const s = sc[k];
    const cle = s.local ? s.img : s.vid;
    if (!cle) continue;
    if (s.mt && s.mt.cle === cle && s.mt.parole !== undefined && !maj) continue;
    const st = $("#stats-montage"); if (st) st.innerHTML = `<div class="attente"><div class="spin"></div>J'analyse la scène ${k + 1} / ${sc.length} (silences et blancs)…</div>`;
    if (s.local) { s.mt = { cle, duree: S.ia.secondes, parole: null, brut: null }; continue; }
    const blob = await Store.fichier(cle);
    const r = await Montage.rms(cle, blob);
    let duree = r?.duree;
    if (!duree) { try { const v = await Media.videoEl(URLS.get(cle) || await url(cle)); duree = v.duration; } catch (e) { duree = S.ia.secondes; } }
    s.mt = { cle, duree, parole: r ? Montage.activite(r, S.montage.sensibilite) : null };
  }
  sauver();
}
function scenesMontage() {
  return S.prod.scenes.filter(s => s.mt && (s.vid || s.local) && s.img).map(s => {
    const duree = s.mt.duree;
    const segs = s.local ? [[0, duree]] : Montage.segments(duree, s.mt.parole, { couper: S.montage.couper, pauseMax: S.montage.pauseMax });
    return {
      id: s.id, type: s.local ? "image" : "video", url: URLS.get(s.local ? s.img : s.vid), duree, segs,
      parole: s.mt.parole, texte: S.st.source === "audio" && s.transcription ? s.transcription : s.dialogue, transition: s.transition
    };
  });
}
function timeline() {
  const ms = scenesMontage();
  const sur = S.textes.map(o => ({ ...o, scene: ms.findIndex(m => m.id === o.sceneId) })).filter(o => o.scene >= 0);
  return { tl: Montage.construire(ms, { dureeTrans: S.montage.dureeTrans, motsParBloc: S.st.mots || 3, surcouches: sur }), ms };
}
function stOptions() { return { ...S.st, actif: S.st.actif === true }; }

async function monterLecteur(avecStats) {
  const c = $("#toile"); if (!c || P.rendu) return;
  if (P.lecteur) P.lecteur.arreter();
  const L = new Lecteur(c); P.lecteur = L; L.son = !P.muet;
  const d = dimensions(540); L.taille(d.w, d.h);
  const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, d.w, d.h);
  await analyserScenes(false);
  if (P.lecteur !== L || P.rendu) return;
  await rechargerTimeline(avecStats);
  const cur = $("#curseur");
  cur.addEventListener("input", () => { if (L.enCours) L.arreter(); majLecture(false); L.apercu(+cur.value); });
  L.surTemps = T => { P.T = T; if (document.activeElement !== cur) cur.value = T; $("#temps").textContent = fmt(T) + " / " + fmt(L.tl.total); };
  await L.apercu(Math.min(P.T || 0.8, Math.max(0, L.tl.total - 0.1)));
}
async function rechargerTimeline(avecStats) {
  const L = P.lecteur; if (!L || P.rendu) return;
  const { tl, ms } = timeline();
  L.charger(tl, stOptions());
  P.totalMontage = tl.total;
  const cur = $("#curseur"); if (cur) { cur.max = tl.total; }
  const t = $("#temps"); if (t) t.textContent = fmt(P.T) + " / " + fmt(tl.total);
  if (avecStats) {
    const brut = ms.reduce((s, m) => s + m.duree, 0);
    const garde = ms.reduce((s, m) => s + m.segs.reduce((a, [x, y]) => a + y - x, 0), 0);
    const nbCoupes = ms.reduce((s, m) => s + Math.max(0, m.segs.length - 1), 0);
    const st = $("#stats-montage");
    if (st) st.innerHTML = `<div class="resume"><div><small>Rushes</small><b>${fmt(brut)}</b></div><div><small>Montée</small><b>${fmt(tl.total)}</b></div><div><small>Blancs coupés</small><b>${fmt(Math.max(0, brut - garde))}</b></div><div><small>Coupes internes</small><b>${nbCoupes}</b></div></div>${ms.length < S.prod.scenes.length ? `<p class="petit" style="margin-top:10px">⚠ ${S.prod.scenes.length - ms.length} scène(s) sans média ignorée(s).</p>` : ""}`;
    const fm = $("#frise-montage");
    if (fm) fm.innerHTML = ms.map((m, k) => {
      const s = S.prod.scenes.find(x => x.id === m.id);
      const g2 = m.segs.reduce((a, [x, y]) => a + y - x, 0);
      return (k ? `<span class="trans-m"><select data-trans="${m.id}" title="Transition">${TRANSITIONS.map(t => `<option value="${t.id}" ${s.transition === t.id ? "selected" : ""}>${t.nom}</option>`).join("")}</select></span>` : "") +
        `<span class="bloc-m ${m.segs.length > 1 ? "coupe" : ""}" data-a="voir-scene" data-id="${m.id}" style="min-width:${Math.max(70, g2 * 9)}px"><b>Scène ${S.prod.scenes.indexOf(s) + 1}</b>${fmt(g2)}${m.segs.length > 1 ? " · " + (m.segs.length - 1) + " coupe(s)" : ""}</span>`;
    }).join("");
  }
  if (!L.enCours) await L.apercu(Math.min(P.T || 0, Math.max(0, tl.total - 0.05)));
}
function majLecture(on) { const b = $("#b-lecture"); if (b) b.textContent = on ? "❚❚" : "▶"; }

async function transitionsAuto() {
  const sc = S.prod.scenes;
  try {
    if (!IA.connecte()) await IA.connecter();
    toast("Je choisis les transitions selon le rythme de l'histoire…");
    const r = await IA.json(`Tu es monteur vidéo. Pour chaque scène (sauf la première), choisis la meilleure transition d'entrée parmi : cut, fade, fadeblack, slide, zoom, flash, wipe, blur. Règles : fadeblack pour les ellipses temporelles, cut pour les dialogues qui s'enchaînent, flash pour les révélations, fade pour les émotions, slide/wipe pour les changements de lieu, zoom pour l'intensité.
Scènes : ${JSON.stringify(sc.map((s, k) => ({ n: k + 1, titre: s.titre, decor: s.decor, temps: s.temps, emotion: s.emotion })))}
Format : {"transitions": ["cut", "fade", ...]} (une par scène, la première = "cut")`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    (r.transitions || []).forEach((t, k) => { if (sc[k] && TRANSITIONS.some(x => x.id === t)) sc[k].transition = t; });
  } catch (e) {
    sc.forEach((s, k) => { s.transition = k === 0 ? "cut" : s.temps ? "fadeblack" : s.decor !== sc[k - 1].decor ? "fade" : "cut"; });
  }
  sauver(); await rechargerTimeline(true); toast("Transitions posées.", "ok");
}

async function transcrireTout() {
  if (!IA.connecte()) await IA.connecter();
  let n = 0;
  for (const s of S.prod.scenes) {
    if (s.local || !s.vid || s.transcription) continue;
    toast(`Transcription de la scène ${s.n}…`, "", 2000);
    const t = await IA.transcrire(await Store.fichier(s.vid));
    if (t) { s.transcription = t; n++; }
  }
  sauver();
  if (!n && !S.prod.scenes.some(s => s.transcription)) { toast("La transcription n'est pas disponible : j'utilise les dialogues du scénario.", "err"); S.st.source = "script"; }
  else toast("Audio transcrit.", "ok");
}

/* ======================================================================
   TITRES ET COUVERTURES
   ====================================================================== */
async function genererTitres() {
  if (!IA.connecte()) { try { await IA.connecter(); } catch (e) { toast(e.message, "err"); return; } }
  P.enCours = true; P.tache = "titres"; await rendre();
  try {
    const r = await IA.json(`Propose 3 titres très accrocheurs pour cette série vidéo, en ${langueCourante().ia}, courts (2 à 6 mots), mémorables, qui donnent envie de cliquer.
${contexte()}
Synopsis : ${S.prod.bible?.synopsis || ""}
${S.titres.length ? "Évite : " + S.titres.map(t => t.titre).join(" ; ") : ""}
Format : {"titres": [{"titre": "...", "accroche": "pourquoi ce titre marche, en français"}]}`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    S.titres = (r.titres || []).slice(0, 3);
    sauver();
  } catch (e) { toast(e.message, "err"); }
  finally { P.enCours = false; await rendre(); }
}
function formatCouv() { return FORMATS_COUV.find(f => f.id === S.couvFormat) || FORMATS_COUV[0]; }
function tailleCouv() { const f = formatCouv(), L = 1536; return f.w >= f.h ? { w: L, h: Math.round(L * f.h / f.w) } : { w: Math.round(L * f.w / f.h), h: L }; }
const VARIANTES_COUV = ["a dramatic close-up portrait of the main character, intense emotion", "a wide cinematic scene with the main characters together in the key location", "a bold symbolic minimalist composition hinting at the mystery of the story"];
function promptCouv(k) {
  const f = formatCouv();
  if (S.couvPrompts?.[k] && S.couvPrompts.format === f.id) return S.couvPrompts[k];
  return `${f.id} ${f.w > f.h ? "horizontal thumbnail" : f.w === f.h ? "square" : "vertical"} cover art / key art for a video series. The title "${S.titre}" is written in large, elegant, perfectly spelled typography, fully inside the central area with generous margins. ${styleCourant().prompt}. ${VARIANTES_COUV[k]}. Characters: ${descPersos()}. Story: ${S.prod.bible?.synopsis || histoire()?.resume || ""}. Premium streaming platform quality, striking colors, strong contrast. Only the title as text, no other words.`;
}
async function genCouverture(k) {
  if (imgChrome()) { S.couvs[k] = { ...(S.couvs[k] || {}), etat: "chrome", err: "" }; sauver(); if (ETAPES[S.etape].id === "couverture") await rendre(); return; }
  S.couvs[k] = { ...(S.couvs[k] || {}), etat: "encours", err: "" };
  if (ETAPES[S.etape].id === "couverture") await rendre();
  try {
    const prompt = promptCouv(k), f = formatCouv(), o = f.w > f.h ? "paysage" : f.w === f.h ? "carre" : "portrait";
    let b;
    try { b = await IA.image(prompt, { modele: "gpt-image-1", orientation: o }); }
    catch (e) { if (S.ia.image === "gpt-image-1") throw e; b = await IA.image(prompt, { modele: S.ia.image, orientation: o }); }
    const t = tailleCouv(); const c = await Media.ajuster(b, t.w, t.h);
    if (S.couvs[k].img) await Store.supprimerFichier(S.couvs[k].img);
    S.couvs[k] = { img: await poserFichier("couverture", c), etat: "ok" };
  } catch (e) { S.couvs[k] = { ...S.couvs[k], etat: "erreur", err: e.message }; }
  sauver();
  if (ETAPES[S.etape].id === "couverture") await rendre();
}
async function genererCouvertures() {
  if (!imgChrome() && !IA.connecte()) { try { await IA.connecter(); } catch (e) { toast(e.message, "err"); return; } }
  P.enCours = true;
  if (!ARTEFACT && imgChrome()) S.atelierDepuis = Date.now();
  await preparerCouvertures();
  S.couvs = [0, 1, 2].map(k => S.couvs[k] || {}); S.couvChoisie = -1;
  await Promise.all([0, 1, 2].map(genCouverture));
  P.enCours = false; await rendre();
  if (ARTEFACT && imgChrome()) await atelierEnvoyer(aFaireChrome());
}

/* ======================================================================
   EXPORT
   ====================================================================== */
function nomFichier(s) { return (s || "ma-serie").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, " ").slice(0, 80) || "ma-serie"; }
function srt(tl) {
  const t = x => { const ms = Math.round(x * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`; };
  return tl.blocs.map((b, i) => `${i + 1}\n${t(b.s)} --> ${t(b.e)}\n${b.mots.map(m => m.w).join(" ")}\n`).join("\n");
}
async function ecrire(dossier, nom, blob) {
  if (ARTEFACT) {
    const dl = await claude.use("downloads").catch(() => null);
    if (!dl) throw new Error("Téléchargement indisponible dans cette vue.");
    try { await dl.save({ filename: nom, data: blob }); }
    catch (e) { if (e?.code === "declined") throw new Error("Enregistrement de « " + nom + " » refusé."); throw new Error(e?.message || e?.code || "téléchargement impossible"); }
    return;
  }
  if (dossier) {
    const f = await dossier.getFileHandle(nom, { create: true });
    const w = await f.createWritable(); await w.write(blob); await w.close();
  } else {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nom; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    await pause(400);
  }
}
/* Emplacement par défaut : Ce PC › Téléchargements (pour la surveillance comme pour l'enregistrement), mémorisé ensuite. */
async function choisirDossier() {
  try {
    P.dossier = await window.showDirectoryPicker({ mode: "readwrite", id: "annie-telechargements", startIn: "downloads" });
    try { await Store.metaEcrire("export", P.dossier); } catch (e) { /* on le redemandera */ }
    toast("Dossier choisi : " + P.dossier.name, "ok"); await rendre();
  } catch (e) { if (e.name !== "AbortError") toast("Impossible d'ouvrir ce dossier : " + e.message, "err"); }
}
/* Reprend le dossier d'enregistrement mémorisé, sinon le dossier surveillé (Téléchargements), sans redemander de choisir. */
async function dossierParDefaut() {
  if (P.dossier) return P.dossier;
  for (const h of [await Store.metaLire("export").catch(() => null), W.dir, await Store.metaLire("surveille").catch(() => null)]) {
    if (!h?.requestPermission) continue;
    try {
      const ok = (await h.queryPermission({ mode: "readwrite" })) === "granted" || (await h.requestPermission({ mode: "readwrite" })) === "granted";
      if (ok) { P.dossier = h; try { await Store.metaEcrire("export", h); } catch (e) { /* */ } return h; }
    } catch (e) { /* suivant */ }
  }
  return null;
}
async function rendu() {
  if (P.rendu) return;
  if (!ARTEFACT && "showDirectoryPicker" in window && !P.dossier) { await dossierParDefaut(); if (!P.dossier) await choisirDossier(); if (!P.dossier) return; }
  P.optRushes = $("#opt-rushes")?.checked; P.optSrt = $("#opt-srt")?.checked;
  P.rendu = true;
  if (S.export.video) { S.export.video = ""; await rendre(); }
  const c = $("#toile"); if (!c) { P.rendu = false; return; }
  await analyserScenes(false);
  const { tl } = timeline();
  if (!tl.items.length) { P.rendu = false; toast("Aucune scène à monter.", "err"); return; }
  const d = dimensions(resCourante().court);
  if (P.lecteur) P.lecteur.arreter();
  const L = new Lecteur(c); P.lecteur = L; L.son = !P.muet;
  L.taille(d.w, d.h); L.charger(tl, stOptions());
  majLecture(true);
  const prog = $("#rendu-prog"), info = $("#rendu-info");
  L.surTemps = T => { if (prog) prog.style.width = (T / tl.total * 100).toFixed(1) + "%"; if (info) info.textContent = `Montage en cours… ${fmt(T)} / ${fmt(tl.total)} — garde l'onglet ouvert.`; };
  const debit = { 720: 6e6, 1080: 12e6, 1440: 20e6, 2160: 40e6 }[resCourante().court] || 10e6;
  let video;
  try {
    video = await L.jouer(0, { enregistrer: true, fps: 30, debit });
  } catch (e) { P.rendu = false; toast("Le rendu a échoué : " + e.message, "err"); return; }
  const ext = video.type.includes("mp4") ? "mp4" : "webm";
  const base = nomFichier(S.titre);
  const fichiers = [];
  try {
    info.textContent = "Enregistrement des fichiers…";
    await ecrire(P.dossier, `${base}.${ext}`, video); fichiers.push(`${base}.${ext}`);
    const couv = S.couvs[S.couvChoisie]?.img ? await Store.fichier(S.couvs[S.couvChoisie].img) : null;
    if (couv) { await ecrire(P.dossier, `${base} - couverture.png`, couv); fichiers.push(`${base} - couverture.png`); }
    if (P.optSrt && S.st.actif && tl.blocs.length) { const n = ARTEFACT ? `${base} - sous-titres.txt` : `${base}.srt`; await ecrire(P.dossier, n, new Blob([srt(tl)], { type: "text/plain" })); fichiers.push(n); }
    if (P.optRushes && !ARTEFACT) {
      let dr = P.dossier ? await P.dossier.getDirectoryHandle(base + " - rushes", { create: true }) : null;
      for (const p of S.prod.persos) if (p.img) await ecrire(dr, `personnage - ${nomFichier(p.nom)}.png`, await Store.fichier(p.img));
      for (const [k, s] of S.prod.scenes.entries()) {
        const n = String(k + 1).padStart(2, "0");
        if (s.img) await ecrire(dr, `scene ${n} - reference.png`, await Store.fichier(s.img));
        if (s.vid && !s.local) { const b = await Store.fichier(s.vid); await ecrire(dr, `scene ${n} - clip.${(b.type || "").includes("webm") ? "webm" : "mp4"}`, b); }
      }
      fichiers.push(base + " - rushes/");
    }
    try { S.export.video = await poserFichier("final", video); }
    catch (e) { URLS.set("mem:final", URL.createObjectURL(video)); P.videoFinale = video; S.export.video = "mem:final"; }
    S.export.fait = true; S.export.fichiers = fichiers; S.export.ext = ext;
    sauver(true);
    toast("🎉 Vidéo et couverture enregistrées" + (P.dossier ? " dans « " + P.dossier.name + " »" : " (téléchargements)") + ".", "ok", 7000);
  } catch (e) { toast("Enregistrement impossible : " + e.message, "err"); }
  finally { P.rendu = false; await rendre(); }
}

/* ======================================================================
   SÉRIES, RÉGLAGES
   ====================================================================== */
async function ouvrirSeries() {
  const liste = await Store.listeProjets().catch(() => []);
  const vignettes = await Promise.all(liste.map(async p => { const cle = p.couvs?.[p.couvChoisie]?.img || p.prod?.persos?.find(x => x.img)?.img || p.prod?.scenes?.find(x => x.img)?.img; return cle ? await url(cle) : ""; }));
  fenetre(`<div class="tiroir-tete"><h2>Mes séries</h2><button class="btn rond" data-a="fermer" aria-label="Fermer">✕</button></div>
    ${liste.length ? liste.map((p, i) => `<div class="serie"><div class="mini-v">${vignettes[i] ? `<img src="${vignettes[i]}" alt="">` : ""}</div><div class="t"><b>${esc(p.titre || p.propositions?.[p.choix]?.titre || "Série sans titre")}</b><span class="petit">Étape ${p.etape + 1} · ${ETAPES[p.etape]?.nom} · ${new Date(p.majLe).toLocaleString("fr-FR")}</span></div>
      ${p.id === S.id ? `<span class="statut ok">En cours</span>` : `<button class="btn mini" data-a="ouvrir-serie" data-id="${p.id}">Ouvrir</button>`}<button class="btn mini danger" data-a="suppr-serie" data-id="${p.id}" aria-label="Supprimer">✕</button></div>`).join("") : `<p class="sous">Aucune série pour l'instant.</p>`}`, { tiroir: true });
}
function ouvrirReglages() {
  const ia = S.ia;
  fenetre(`<div class="tiroir-tete"><h2>Réglages des IA</h2><button class="btn rond" data-a="fermer" aria-label="Fermer">✕</button></div>
    <div class="pile">
      ${ARTEFACT ? `<p class="petit">Version artefact : Claude écrit directement ; images et vidéos passent par l'atelier Claude in Chrome.</p>` : `<div class="ligne"><button class="btn ${IA.connecte() ? "ok" : ""}" data-a="connexion">${IA.connecte() ? "✓ Connecté à Puter" : "Se connecter à Puter"}</button><span class="petit">Puter donne accès à Claude, ChatGPT et Grok.</span></div>`}
      <h3>Écriture (histoires, scénario, titres)</h3>
      ${ARTEFACT ? `<p class="petit">Claude (intégré à l'artefact).</p>` : `<div class="moteurs">${Object.entries(MOTEURS_TEXTE).map(([k, m]) => `<button class="choix moteur ${ia.moteur === k ? "sel" : ""}" data-a="moteur" data-v="${k}"><b>${m.nom}</b><small>${m.sous}</small></button>`).join("")}</div>
      ${ia.moteur === "abonnement" ? `<p class="petit">Avec « mon abonnement », chaque demande d'écriture s'ouvre dans une fenêtre : Claude y répond avec ton abonnement (claude.ai ou Claude in Chrome). Puter n'est pas utilisé.</p>` : ""}
      <label class="ch" ${ia.moteur === "abonnement" ? "hidden" : ""}>Modèle précis (facultatif) — sinon : ${esc(MOTEURS_TEXTE[ia.moteur].modeles[0])}
        <input type="text" data-champ="ia.modeles.${ia.moteur}" value="${esc(ia.modeles[ia.moteur] || "")}" placeholder="${esc(MOTEURS_TEXTE[ia.moteur].modeles[0])}"></label>`}
      <h3>Images (personnages, références)</h3>
      <select data-champ="ia.image">${modelesImage().map(m => `<option value="${m.id}" ${ia.image === m.id ? "selected" : ""}>${m.nom}</option>`).join("")}</select>
      <h3>Vidéos des scènes</h3>
      <p class="petit">Pour les vidéos avec Grok Bot (puis Grok Imagine si plus de crédit), choisis « Grok Bot via Claude in Chrome ». Le choix « Grok » ci-dessus ne sert qu'à écrire les histoires.</p>
      <select data-champ="ia.video" data-rendre-reglages>${modelesVideo().map(m => `<option value="${m.id}" ${ia.video === m.id ? "selected" : ""}>${m.nom}</option>`).join("")}</select>
      <label class="ch">Durée d'une scène
        <select data-champ="ia.secondes" data-nombre>${(MODELES_VIDEO.find(m => m.id === ia.video)?.durees || [8]).map(d => `<option value="${d}" ${ia.secondes === d ? "selected" : ""}>${d} secondes</option>`).join("")}</select></label>
      <p class="petit">« via Claude in Chrome » : Claude utilise ChatGPT et Grok Bot dans ton Chrome, avec tes abonnements, et le site récupère seul chaque fichier dans ton dossier surveillé. Grok Imagine n'est utilisé que si Grok Bot n'a plus de crédit.</p>
    </div>`);
}


/* ======================================================================
   ATELIER CLAUDE IN CHROME : dossier surveillé + consignes
   Claude utilise ChatGPT et Grok Bot dans le Chrome de l'utilisateur ; chaque fichier
   qu'il télécharge dans le dossier surveillé est rangé ici tout seul, dans l'ordre.
   ====================================================================== */
const imgChrome = () => !!MODELES_IMAGE.find(m => m.id === S.ia.image)?.chrome;
const vidChrome = () => !!MODELES_VIDEO.find(m => m.id === S.ia.video)?.chrome;
const W = { dir: null, actif: false, vus: new Set(), tailles: new Map(), minuteur: null, nb: 0, tour: false, cibles: [] };

function formatGrok() { const f = formatCourant(); return f.w > f.h ? "16:9" : f.w === f.h ? "1:1" : "9:16"; }
function aFaireChrome() {
  const l = [];
  if (ETAPES[S.etape].id === "couverture") {
    if (imgChrome()) [0, 1, 2].forEach(k => { if (!S.couvs[k]?.img) l.push({ type: "couv", k, titre: "Couverture " + (k + 1), outil: "ChatGPT", prompt: promptCouv(k) }); });
    return l;
  }
  if (imgChrome()) {
    S.prod.persos.forEach((p, k) => { if (!p.img) l.push({ type: "perso", k, titre: "Personnage " + p.nom, outil: "ChatGPT", prompt: promptPerso(p) }); });
    S.prod.scenes.forEach((s, k) => { if (!s.img) l.push({ type: "img", k, titre: `Image de référence, scène ${k + 1}`, outil: "ChatGPT", prompt: promptImage(s), joindre: S.prod.persos.filter(p => s.persos.includes(p.id)).map(p => `annie-perso-${nomFichier(p.nom)}.png`) }); });
  }
  if (vidChrome()) S.prod.scenes.forEach((s, k) => { if (!s.vid && !s.local) l.push({ type: "vid", k, titre: `Vidéo, scène ${k + 1}`, outil: "Grok Bot", prompt: promptVideo(s), joindre: [`annie-scene-${String(k + 1).padStart(2, "0")}-reference.png`] }); });
  return l;
}
function nomAnnie(t, k, b) {
  const ext = (b.type || "").includes("jpeg") ? "jpg" : (b.type || "").includes("webp") ? "webp" : "png";
  return t === "perso" ? `annie-perso-${nomFichier(S.prod.persos[k].nom)}.${ext}` : `annie-scene-${String(k + 1).padStart(2, "0")}-reference.${ext}`;
}
function consignesClaude() {
  const items = aFaireChrome();
  const regles = `ATELIER ANNIE STUDIO — consignes pour Claude in Chrome
Tu prends la main à ma place. Mon site Annie Studio est ouvert dans un onglet de Chrome. La surveillance de mon dossier « ${W.dir?.name || "Téléchargements"} » est active : le site récupère seul chaque fichier que tu télécharges. Ne clique JAMAIS sur ses boutons « Importer ».

RÈGLES
- Traite les éléments DANS L'ORDRE de la liste, un seul à la fois. Un seul téléchargement par élément, puis regarde l'onglet Annie Studio : attends que l'élément affiche ✓ avant de passer au suivant.
- Pendant le travail, ne télécharge rien d'autre (ni seconde version, ni autre fichier).
- Pour joindre une image, clique sur son bouton « ⬇ » ou « ⬇ Télécharger » dans Annie Studio : ces fichiers commencent par « annie- » et la surveillance les ignore. Fais-le juste avant d'en avoir besoin (les images des personnages n'existent qu'une fois leur étape terminée).
- Ne paie rien, ne change aucun réglage de compte, n'accepte aucune nouvelle condition : si une page le demande, arrête-toi et préviens-moi.
- Si un résultat est raté (mauvais personnage, texte à l'image, coupure), refais-le AVANT de le télécharger.

IMAGES — ChatGPT (chatgpt.com) : une nouvelle conversation par image. Joins les images indiquées, colle le prompt TEL QUEL, attends l'image, vérifie-la, télécharge-la.
VIDÉOS — Grok (grok.com) : utilise d'abord Grok Bot. Seulement si Grok Bot n'a plus de crédit, passe sur Grok Imagine. Joins l'image de référence de la scène, colle le prompt TEL QUEL. Clip de ${S.ia.secondes || 10} secondes, format ${formatGrok()}, 1080p, avec le son et les voix (dialogue en ${langueCourante().nom.toLowerCase()}, lèvres synchronisées). Télécharge le clip.

ÉLÉMENTS À FAIRE (${items.length})`;
  const liste = items.map((it, i) => `\n\n${i + 1}. ${it.titre} — ${it.outil}${it.joindre?.length ? "\nÀ joindre : " + it.joindre.join(", ") : ""}\nPrompt :\n${it.prompt}`).join("");
  return regles + (items.length ? liste : "\n\nRien à faire pour l'instant.") + "\n\nQuand tout est fait, dis-moi « Atelier terminé ».";
}
async function copier(texte, msg) {
  try { await navigator.clipboard.writeText(texte); toast(msg, "ok"); }
  catch (e) {
    fenetre(`<div class="tiroir-tete"><h2>À copier</h2><button class="btn rond" data-a="fermer" aria-label="Fermer">✕</button></div><p class="petit">Sélectionne tout le texte (Ctrl + A) puis copie-le (Ctrl + C).</p><textarea readonly style="min-height:50vh;margin-top:10px">${esc(texte)}</textarea>`);
  }
}
function vueAtelier() {
  if (!imgChrome() && !vidChrome()) return "";
  if (ARTEFACT) return vueAtelierArtefact();
  const n = aFaireChrome().length, ok = "showDirectoryPicker" in window;
  return `<div class="carte pile" id="atelier" style="background:var(--creux)">
    <div class="ligne"><h3>Atelier Claude in Chrome</h3><span class="espace"></span>${W.actif ? `<span class="statut ok">👁 Surveillance active · ${esc(W.dir?.name || "")} · ${W.nb} reçu(s)</span>` : `<span class="statut">Surveillance arrêtée</span>`}</div>
    <p class="petit">Claude utilise ChatGPT et <b>Grok Bot</b> (puis Grok Imagine s'il n'y a plus de crédit) dans ton Chrome, avec tes abonnements. Chaque fichier qu'il télécharge arrive tout seul dans la bonne case.</p>
    <p class="petit"><b>1.</b> Autorise ton dossier Téléchargements · <b>2.</b> Copie les consignes et colle-les à Claude in Chrome · <b>3.</b> Laisse faire, puis vérifie et valide chaque scène.</p>
    ${ok ? `<div class="ligne">${W.actif ? `<button class="btn" data-a="atelier-arreter">Arrêter la surveillance</button>` : W.dir ? `<button class="btn lumiere" data-a="atelier-reactiver">👁 Réactiver la surveillance</button><button class="btn mini fantome" data-a="atelier-dossier">Autre dossier</button>` : `<button class="btn lumiere" data-a="atelier-dossier">📁 Autoriser le dossier Téléchargements</button>`}
      <button class="btn ${W.actif ? "lumiere" : ""}" data-a="atelier-consignes" ${n ? "" : "disabled"}>📋 Copier les consignes pour Claude (${n})</button></div>
      ${n ? `<details class="prompts"><summary>Voir les consignes de l'atelier (${n} élément(s))</summary><textarea id="atelier-consignes-texte" readonly style="min-height:160px">${esc(consignesClaude())}</textarea></details>` : ""}`
    : `<p class="petit">⚠ La surveillance d'un dossier demande Chrome ou Edge sur ordinateur.</p>`}
  </div>`;
}
function majAtelier() { const a = $("#atelier"); if (a) a.outerHTML = vueAtelier(); }

async function surveillerChoisir() {
  if (!("showDirectoryPicker" in window)) { toast("Il faut Chrome ou Edge sur ordinateur pour surveiller un dossier.", "err"); return; }
  try { W.dir = await window.showDirectoryPicker({ id: "annie-telechargements", mode: "read", startIn: "downloads" }); }
  catch (e) { if (e.name !== "AbortError") toast("Dossier refusé : " + e.message, "err"); return; }
  try { await Store.metaEcrire("surveille", W.dir); } catch (e) { /* on le redemandera */ }
  await surveillerDemarrer();
}
async function surveillerReactiver() {
  if (!W.dir) W.dir = await Store.metaLire("surveille").catch(() => null);
  if (!W.dir) return surveillerChoisir();
  try { if ((await W.dir.requestPermission({ mode: "read" })) !== "granted") { toast("Autorisation refusée.", "err"); return; } }
  catch (e) { return surveillerChoisir(); }
  await surveillerDemarrer();
}
async function surveillerDemarrer({ discret = false } = {}) {
  W.vus.clear(); W.tailles.clear();
  const depuis = S.atelierDepuis || Date.now(), ranges = new Set(S.atelierRanges || []);
  let repris = 0;
  try { for await (const [nom, h] of W.dir.entries()) if (h.kind === "file") { const f = await h.getFile(), cle = nom + "|" + f.lastModified + "|" + f.size; if (f.lastModified < depuis - 3000 || ranges.has(cle)) W.vus.add(cle); else repris++; } }
  catch (e) { toast("Lecture du dossier impossible : " + e.message, "err"); return; }
  W.actif = true; clearInterval(W.minuteur); W.minuteur = setInterval(surveillerTour, 2500);
  journal(`👁 Je surveille « ${W.dir.name} » : chaque image ou clip téléchargé sera rangé tout seul.${repris ? ` ${repris} fichier(s) téléchargé(s) pendant la coupure vont être repris.` : ""}`);
  if (!discret) toast(`Surveillance active sur « ${W.dir.name} ». Copie maintenant les consignes pour Claude.`, "ok", 6000);
  else toast(`👁 Surveillance du dossier « ${W.dir.name} » réactivée.`, "ok");
  majAtelier();
}
function surveillerArreter() { W.actif = false; clearInterval(W.minuteur); journal("Surveillance arrêtée."); majAtelier(); }
async function surveillerTour() {
  if (W.tour || !W.dir || !W.actif) return;
  W.tour = true;
  try {
    const nouveaux = [];
    for await (const [nom, h] of W.dir.entries()) {
      if (h.kind !== "file" || /^annie-/i.test(nom) || !/\.(png|jpe?g|webp|mp4|webm|mov)$/i.test(nom)) continue;
      const f = await h.getFile();
      if (!f.size) continue;
      const cle = nom + "|" + f.lastModified + "|" + f.size;
      if (W.vus.has(cle)) continue;
      const base = nom + "|" + f.lastModified;
      if (W.tailles.get(base) !== f.size) { W.tailles.set(base, f.size); continue; }   // attend que le téléchargement soit fini
      W.vus.add(cle); nouveaux.push(f);
    }
    nouveaux.sort((a, b) => a.lastModified - b.lastModified);
    for (const f of nouveaux) await placerFichier(f);
  } catch (e) {
    if (e.name === "NotAllowedError" || e.name === "NotFoundError") { surveillerArreter(); toast("Chrome a retiré l'accès au dossier : clique sur « Réactiver la surveillance ».", "err", 8000); }
  } finally { W.tour = false; }
}
function cibleSuivante(video) {
  const i = W.cibles.findIndex(c => (c.type === "vid") === video);
  if (i >= 0) return W.cibles.splice(i, 1)[0];
  if (video) { const k = S.prod.scenes.findIndex(s => !s.vid && !s.local); return k >= 0 ? { type: "vid", k } : null; }
  if (ETAPES[S.etape].id === "couverture") { const k = [0, 1, 2].find(i => !S.couvs[i]?.img); return k !== undefined ? { type: "couv", k } : null; }
  let k = S.prod.persos.findIndex(p => !p.img); if (k >= 0) return { type: "perso", k };
  k = S.prod.scenes.findIndex(s => !s.img); if (k >= 0) return { type: "img", k };
  return null;
}
async function placerFichier(f) {
  const video = (f.type || "").startsWith("video") || /\.(mp4|webm|mov)$/i.test(f.name);
  const c = cibleSuivante(video);
  if (!c) { journal(`Fichier ignoré (rien n'attend ${video ? "de vidéo" : "d'image"}) : ${f.name}`); return; }
  const nom = c.type === "perso" ? "Personnage " + S.prod.persos[c.k].nom : c.type === "img" ? `Image scène ${c.k + 1}` : c.type === "vid" ? `Vidéo scène ${c.k + 1}` : `Couverture ${c.k + 1}`;
  try {
    await importerFichier(c.type, c.k, f);
    S.atelierRanges = [...(S.atelierRanges || []), f.name + "|" + f.lastModified + "|" + f.size].slice(-300); sauver();
    W.nb++;
    journal(`📥 ${f.name} → ${nom} ✓`);
    toast(`📥 ${nom} reçu(e) ✓`, "ok");
    majAtelier();
    if (!aFaireChrome().length) { journal("Atelier : tout est arrivé ✓ Vérifie et valide."); toast("Tout est arrivé ! Vérifie chaque élément puis valide.", "ok", 7000); }
  } catch (e) { journal(`⚠ ${f.name} : ${e.message}`); }
}
async function refaireChrome(type, k) {
  if (ARTEFACT) {
    if (type === "perso") { S.prod.persos[k].etat = "chrome"; await rendrePerso(S.prod.persos[k]); }
    if (type === "img") { S.prod.scenes[k].imgEtat = "chrome"; S.prod.scenes[k].valide = false; await rendreScene(S.prod.scenes[k]); }
    if (type === "vid") { S.prod.scenes[k].vidEtat = "chrome"; S.prod.scenes[k].valide = false; await rendreScene(S.prod.scenes[k]); }
    const s = type === "perso" ? null : S.prod.scenes[k];
    const it = type === "perso" ? { type, k, titre: "Personnage " + S.prod.persos[k].nom + " (à refaire)", outil: "ChatGPT", prompt: promptPerso(S.prod.persos[k]) }
      : type === "img" ? { type, k, titre: `Image de référence, scène ${k + 1} (à refaire)`, outil: "ChatGPT", prompt: promptImage(s), joindre: S.prod.persos.filter(p => s.persos.includes(p.id)).map(p => "perso-" + p.id) }
      : { type, k, titre: `Vidéo, scène ${k + 1} (à refaire)`, outil: "Grok Bot", prompt: promptVideo(s), joindre: ["img-" + s.id] };
    const note = (s?.consigne || "").trim();
    sauver();
    return atelierEnvoyer([it], note);
  }
  W.cibles = W.cibles.filter(c => !(c.type === type && c.k === k));
  W.cibles.unshift({ type, k });
  if (type === "perso") { S.prod.persos[k].etat = "chrome"; await rendrePerso(S.prod.persos[k]); }
  if (type === "img") { S.prod.scenes[k].imgEtat = "chrome"; S.prod.scenes[k].valide = false; await rendreScene(S.prod.scenes[k]); }
  if (type === "vid") { S.prod.scenes[k].vidEtat = "chrome"; S.prod.scenes[k].valide = false; await rendreScene(S.prod.scenes[k]); }
  sauver();
  const p = type === "perso" ? promptPerso(S.prod.persos[k]) : type === "img" ? promptImage(S.prod.scenes[k]) : promptVideo(S.prod.scenes[k]);
  const quoi = type === "perso" ? "le personnage " + S.prod.persos[k].nom : type === "img" ? `l'image de la scène ${k + 1}` : `la vidéo de la scène ${k + 1}`;
  await copier(`Refais ${quoi} avec ${type === "vid" ? "Grok Bot (ou Grok Imagine s'il n'y a plus de crédit)" : "ChatGPT"}, puis télécharge le résultat : Annie Studio le remplacera tout seul. Prompt :\n${p}`, "Demande copiée : colle-la à Claude in Chrome. Le prochain fichier téléchargé remplacera cet élément.");
}


/* ======================================================================
   ATELIER (VERSION ARTEFACT) : la base de l'artefact sert de canal avec Claude in Chrome.
   L'artefact écrit le travail dans atelier/job ; Claude dépose chaque fichier (upload_asset)
   et écrit resultats/<clé> ; l'artefact range tout seul chaque résultat dans la bonne case.
   ====================================================================== */
const FORMATS_PERSO = ["3:4", "9:16", "4:5", "1:1", "16:9"];
const AT = { ecoute: null, statut: null };
function modelesImage() { return ARTEFACT ? MODELES_IMAGE.filter(m => m.chrome) : MODELES_IMAGE; }
function modelesVideo() { return ARTEFACT ? MODELES_VIDEO.filter(m => m.chrome || m.id === "local") : MODELES_VIDEO; }
function cleItem(it) {
  if (it.type === "perso") return "perso-" + S.prod.persos[it.k].id;
  if (it.type === "img") return "img-" + S.prod.scenes[it.k].id;
  if (it.type === "vid") return "vid-" + S.prod.scenes[it.k].id;
  if (it.type === "couv") return "couv-" + S.id + "-" + it.k;
  if (it.type === "apercu") return "apercu-" + it.k;
  if (it.type === "lien") return "lien-" + S.id;
  return it.type + "-" + it.k;
}
function slugArtefact() { return window.ANNIE_SLUG && !/^__/.test(window.ANNIE_SLUG) ? window.ANNIE_SLUG : "(slug de cet artefact)"; }
function phraseConnexion() {
  return `Prends la main sur mon artefact Annie Studio (slug ${slugArtefact()}, ${window.ANNIE_URL || "https://claude.ai/artifact/" + slugArtefact()}). Utilise Claude in Chrome pour ChatGPT et Grok. Lis le document atelier/job de la base de l'artefact et fais le travail décrit dans son champ brief, en suivant exactement ses règles, sans me poser de question dans le chat. Ensuite relis atelier/job toutes les 30 secondes : quand son id change, fais le nouveau travail. Continue jusqu'à ce que je te dise d'arrêter.`;
}
function briefArtefact(items, note) {
  const fmt = formatGrok();
  return `ATELIER ANNIE STUDIO — travail n° ${Date.now()}
Tu prends la main à ma place. Tout passe par mon artefact Annie Studio (slug ${slugArtefact()}) : tu travailles dans Chrome (ChatGPT pour les images, Grok pour les vidéos) et tu déposes chaque résultat dans l'artefact. Ne pose aucune question dans le chat.

RÈGLES
- Traite les éléments de items DANS L'ORDRE.
- Pour chaque élément réussi : envoie le fichier avec upload_asset sur l'artefact, puis écris le document resultats/<key> = {"key": "<key>", "asset": "<id de l'asset>", "ts": <maintenant en millisecondes>, "outil": "chatgpt" | "grok-bot" | "grok-imagine"}. L'artefact le range tout seul. Pour refaire un élément, réécris le même document avec un nouveau ts.
- À chaque étape, écris atelier/statut = {"state": "working", "msg": "<ce que tu fais>", "ts": <ms>}. À la fin : {"state": "done", "msg": "Atelier terminé", "ts": <ms>}. En cas de blocage : {"state": "waiting", "msg": "<le problème>", "ts": <ms>} et arrête-toi.
- Pour joindre une image (champ joindre = des clés), utilise le fichier que tu as créé pour cette clé ; sinon lis resultats/<clé> et récupère son asset.
- Ne paie rien, ne change aucun réglage de compte, n'accepte aucune nouvelle condition.
- Si un résultat est raté (mauvais personnage, texte dans l'image, coupure, voix absente), refais-le avant de l'envoyer.

IMAGES — ChatGPT (chatgpt.com) : une nouvelle conversation par image. Joins les images indiquées, colle le prompt TEL QUEL, attends l'image, vérifie-la, télécharge-la, envoie-la.
VIDÉOS — Grok (grok.com) : utilise d'abord Grok Bot. Seulement si Grok Bot n'a plus de crédit, passe sur Grok Imagine (et mets "outil": "grok-imagine"). Joins l'image de référence de la scène, colle le prompt TEL QUEL. Clip de ${S.ia.secondes || 10} secondes, format ${fmt}, 1080p, avec le son et les voix (dialogue en ${langueCourante().nom.toLowerCase()}, lèvres synchronisées).
${note ? "\nCONSIGNE DE L'UTILISATRICE POUR CE TRAVAIL : " + note + "\n" : ""}
ÉLÉMENTS : ${items.length}, voir le champ items (key, titre, outil, prompt, joindre).`;
}
async function atelierEnvoyer(items, note = "") {
  if (!items.length) { toast("Rien à envoyer à l'atelier pour l'instant."); return; }
  if (!(await Store.pret())) { toast("La base de l'artefact n'est pas disponible : ouvre l'artefact sur claude.ai, connecté à ton compte.", "err", 8000); return; }
  const t = Date.now();
  const liste = items.map(it => ({ key: cleItem(it), titre: it.titre, outil: it.outil, prompt: it.prompt, joindre: (it.joindre || []).map(j => /^annie-perso-/.test(j) ? "perso-" + (S.prod.persos.find(p => j === `annie-perso-${nomFichier(p.nom)}.png`)?.id || "") : /^annie-scene-/.test(j) ? "img-" + (S.prod.scenes[parseInt(j.slice(12), 10) - 1]?.id || "") : j) }));
  try {
    await Store.ecrireDoc("atelier/job", { id: t, projet: S.id, items: liste, brief: briefArtefact(liste, note), ts: t });
    await Store.ecrireDoc("atelier/statut", { state: "queued", msg: liste.length + " élément(s) envoyé(s) à l'atelier", ts: t });
  } catch (e) { toast("Envoi à l'atelier impossible : " + (e?.message || e), "err"); return; }
  journal(`🚀 ${liste.length} élément(s) envoyé(s) à l'atelier.`);
  toast(`Envoyé à l'atelier ✓ (phrase de connexion à coller une seule fois à Claude)`, "ok", 4500);
  majAtelier();
}
async function atelierEcouter() {
  const d = await Store.db();
  if (!d || AT.ecoute) return;
  AT.ecoute = d.collection("resultats").onSnapshot(snap => { for (const x of snap.docs) traiterResultat(x.id, x.data()); }, () => {});
  d.doc("atelier/statut").onSnapshot(sn => {
    const v = sn.exists ? sn.data() : null;
    if (v && v.ts !== AT.statut?.ts && v.msg && v.state !== "queued") journal("Claude in Chrome : " + v.msg);
    AT.statut = v; majAtelier();
  }, () => {});
}
const enTraitement = new Set();
async function traiterResultat(id, v) {
  if (!v || !S) return;
  const key = v.key || id, ts = +v.ts || 0;
  if ((S.atelierVus[key] || 0) >= ts || enTraitement.has(key + ts)) return;
  enTraitement.add(key + ts);
  try {
    if (key.startsWith("apercu-")) { if (v.asset) { const sid = key.slice(7); await Store.ecrireDoc("apercus/" + sid, { asset: v.asset, ts }); P.apercus.set(sid, "/_blob/" + v.asset); const b = $(`.style-c[data-v="${sid}"] .vis`); if (b) b.innerHTML = `<img src="/_blob/${esc(v.asset)}" alt="">`; } }
    else if (key === "lien-" + S.id && v.analyse) { S.source.analyse = v.analyse; P.enCours = false; sauver(); journal("Analyse du lien reçue ✓"); await proposer(true); }
    else if (v.asset) {
      const u = "a:" + v.asset, outil = v.outil === "grok-imagine" ? " (Grok Imagine)" : v.outil === "grok-bot" ? " (Grok Bot)" : "";
      let k, nom = "";
      if (key.startsWith("perso-") && (k = S.prod.persos.findIndex(p => "perso-" + p.id === key)) >= 0) { const p = S.prod.persos[k]; p.img = u; p.etat = "ok"; nom = "Personnage " + p.nom; await rendrePerso(p); }
      else if (key.startsWith("img-") && (k = S.prod.scenes.findIndex(s => "img-" + s.id === key)) >= 0) { const s = S.prod.scenes[k]; s.img = u; s.imgEtat = "ok"; s.valide = false; if (s.local) s.mt = null; nom = `Image scène ${k + 1}`; await rendreScene(s); }
      else if (key.startsWith("vid-") && (k = S.prod.scenes.findIndex(s => "vid-" + s.id === key)) >= 0) { const s = S.prod.scenes[k]; s.vid = u; s.local = false; s.vidEtat = "ok"; s.valide = false; s.mt = null; s.outil = v.outil || ""; nom = `Vidéo scène ${k + 1}` + outil; await rendreScene(s); }
      else if (key.startsWith("couv-" + S.id + "-")) { k = +key.split("-").pop(); const b = await Store.fichier(u); if (b) await importerFichier("couv", k, b); nom = `Couverture ${k + 1}`; }
      else return;
      journal(`📥 ${nom} reçu(e) de l'atelier ✓`); toast(`📥 ${nom} reçu(e) ✓`, "ok");
      await rendrePhases();
    } else return;
    S.atelierVus[key] = ts; sauver();
    majAtelier();
  } catch (e) { journal("⚠ Résultat " + key + " : " + (e?.message || e)); }
  finally { enTraitement.delete(key + ts); }
}
function vueAtelierArtefact() {
  const n = aFaireChrome().length, st = AT.statut;
  const etat = !st ? `<span class="statut">En attente de Claude</span>` : st.state === "done" ? `<span class="statut ok">✓ ${esc(st.msg || "Terminé")}</span>` : st.state === "waiting" ? `<span class="statut err">⚠ ${esc(st.msg || "Bloqué")}</span>` : st.state === "working" ? `<span class="statut run">● ${esc(st.msg || "Claude travaille…")}</span>` : `<span class="statut run">${esc(st.msg || "Envoyé")}</span>`;
  return `<div class="carte pile" id="atelier" style="background:var(--creux)">
    <div class="ligne"><h3>Atelier Claude in Chrome</h3><span class="espace"></span>${etat}</div>
    <p class="petit">Claude utilise ChatGPT et <b>Grok Bot</b> (puis Grok Imagine s'il n'y a plus de crédit) dans ton Chrome, avec tes abonnements. Il dépose chaque image et chaque clip directement ici : rien à télécharger ni à importer.</p>
    <p class="petit"><b>1.</b> Copie la phrase de connexion et colle-la dans une conversation Claude sur ton ordinateur (une seule fois) · <b>2.</b> Le travail part tout seul à l'atelier · <b>3.</b> Vérifie et valide chaque scène.</p>
    <div class="ligne"><button class="btn lumiere" data-a="atelier-phrase">📋 Copier la phrase de connexion</button>
      <button class="btn" data-a="atelier-envoyer" ${n ? "" : "disabled"}>🚀 Envoyer à l'atelier (${n})</button></div>
  </div>`;
}


/* ======================================================================
   PDF DE PROMPTS : le texte du PDF devient la base du scénario (prompts recopiés tels quels)
   ====================================================================== */
let lecteurPDFP = null;
function chargerScript(src) {
  return new Promise((ok, ko) => { const x = document.createElement("script"); x.src = src; x.onload = ok; x.onerror = () => ko(new Error("Lecteur PDF introuvable")); document.head.append(x); });
}
function lecteurPDF() {
  if (!lecteurPDFP) lecteurPDFP = (async () => {
    await chargerScript("assets/vendor/pdf.min.js");
    await chargerScript("assets/vendor/pdf.worker.min.js");   // lecteur dans la page, sans worker externe
    return window.pdfjsLib;
  })().catch(e => { lecteurPDFP = null; throw e; });
  return lecteurPDFP;
}
async function lirePDF(f) {
  const lib = await lecteurPDF();
  const doc = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false, disableFontFace: true }).promise;
  let texte = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    let l = "";
    for (const it of c.items) { l += it.str; if (it.hasEOL) { texte += l + "\n"; l = ""; } else if (it.str && !/\s$/.test(it.str)) l += ""; }
    texte += l + "\n\n";
  }
  return { pages: doc.numPages, texte: texte.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() };
}
function textePDF() {
  const p = S.prod.pdf;
  if (!p?.texte) return "";
  return `\n\nDOCUMENT DE L'UTILISATRICE (PDF « ${p.nom} ») — IL FAIT FOI : reprends fidèlement son histoire, ses personnages (noms, descriptions), son découpage en scènes, ses dialogues et ses prompts.\n<<<DOCUMENT\n${p.texte.slice(0, 30000)}\nDOCUMENT>>>\n`;
}
async function importerPDF(f, depuis = "production") {
  toast("Je lis ton PDF…");
  let r;
  try { r = await lirePDF(f); } catch (e) { toast("PDF illisible : " + (e?.message || e), "err"); return; }
  if (r.texte.length < 30) { toast("Ce PDF ne contient pas de texte lisible (c'est peut-être un scan). Exporte-le avec du texte sélectionnable.", "err", 8000); return; }
  S.prod.pdf = { nom: f.name, pages: r.pages, caracteres: r.texte.length, texte: r.texte.slice(0, 60000), ts: Date.now() };
  sauver();
  journal(`📄 PDF « ${f.name} » lu : ${r.pages} page(s), ${r.texte.length} caractères.`);
  toast(`📄 PDF lu : ${r.pages} page(s).`, "ok");
  await rendre();
  if (depuis === "histoire") await histoireDepuisPDF(); else await utiliserPDF();
}
async function histoireDepuisPDF() {
  if (!S.prod.pdf) return;
  if (!IA.connecte()) { try { await IA.connecter(); } catch (e) { toast(e.message, "err"); return; } }
  P.enCours = true; P.tache = "histoire"; P.message = "Je lis ton PDF et j'en tire l'histoire…"; await rendre();
  try {
    const h = await IA.json(`Voici le document de l'utilisatrice. Résume FIDÈLEMENT son histoire, sans rien inventer ni changer (garde ses noms, son titre s'il y en a un, son univers).${textePDF()}
Format : {"titre": "le titre du document, ou un titre fidèle", "accroche": "une phrase choc tirée de l'histoire", "resume": "3 à 4 phrases", "genre": "...", "ton": "...", "personnages": [{"nom": "...", "role": "..."}]} — en français.`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    const hist = h.histoire || h;
    if (!hist?.titre) throw new Error("Je n'ai pas réussi à tirer l'histoire du PDF, réessaie.");
    S.propositions = [{ ...hist, genre: hist.genre || "Ton PDF" }]; S.choix = 0;
    sauver();
    toast("Histoire du PDF sélectionnée ✓ Tes prompts seront repris tels quels en production.", "ok", 6000);
  } catch (e) { toast(e.message, "err"); }
  finally { P.enCours = false; await rendre(); }
}
async function utiliserPDF() {
  if (!S.prod.pdf) return;
  if (P.enCours) { toast("Mets d'abord la production en pause, puis clique « Construire depuis le PDF ».", "err", 7000); return; }
  if (S.prod.scenes.length && !(await confirmer("Repartir de ce PDF ?", "Le scénario actuel, ses personnages et ses médias seront remplacés par une version construite à partir de ton PDF (prompts recopiés tels quels).", "Construire depuis le PDF"))) return;
  S.prod = { lance: false, bible: null, persos: [], scenes: [], pdf: S.prod.pdf };
  sauver(); await rendre(); pilote();
}
function vuePDF() {
  const p = S.prod.pdf;
  return `<div class="carte pile" style="background:var(--creux)">
    <div class="ligne"><h3>📄 Partir d'un PDF de prompts</h3><span class="espace"></span>${p ? `<span class="statut ok">PDF utilisé ✓</span>` : `<span class="petit">facultatif</span>`}</div>
    <p class="petit">Dépose ton PDF (scénario, prompts des personnages, des scènes, des animations, dialogues). Claude reprend ton découpage et recopie tes prompts tels quels.</p>
    <label class="depot" data-depot="pdf"><input type="file" accept="application/pdf,.pdf" data-import="pdf">
      <b>${p ? "📄 " + esc(p.nom) + " · " + p.pages + " page(s) · " + p.caracteres + " caractères" : "Dépose ton PDF ici ou clique pour le choisir"}</b>${p ? `<br><span class="petit">Clique pour en choisir un autre</span>` : ""}</label>
    ${p ? `<details class="prompts"><summary>Voir le texte lu dans le PDF</summary><textarea readonly style="min-height:180px">${esc(p.texte)}</textarea></details>
    <div class="ligne"><button class="btn" data-a="pdf-utiliser" ${P.enCours ? "disabled" : ""}>↻ Construire depuis le PDF</button><button class="btn mini fantome danger" data-a="pdf-retirer">Retirer le PDF</button></div>` : ""}
  </div>`;
}


/* ======================================================================
   MODÈLES DÉTAILLÉS D'EXPERT PROMPT V4.2 : P1 (perso sur fond blanc) et P2 (mise en scène) par style,
   P3 (animation compacte) et miniature. Recopiés mot pour mot ; seuls les crochets se remplissent.
   ====================================================================== */
let MODELES = null, modelesP = null;
function modeles() {
  if (!modelesP) modelesP = fetch("assets/modeles-v42.json").then(r => r.ok ? r.json() : null).then(m => (MODELES = m)).catch(() => null);
  return modelesP;
}
function modeleStyle() { const st = styleCourant(); return st && MODELES?.styles?.[st.num] || null; }
function texteFormat(id) { const f = FORMATS.find(x => x.id === id) || FORMATS_COUV.find(x => x.id === id) || { w: 9, h: 16, id: "9:16" }; return (f.w > f.h ? "horizontal " : f.w === f.h ? "square " : "vertical ") + f.id; }
function remplirFormat(t, id) { if (!id || id === "9:16") return t; const f = texteFormat(id); return t.replace(/vertical 9:16/gi, m => m[0] === "V" ? f[0].toUpperCase() + f.slice(1) : f); }
async function preparerCouvertures() {
  const M = await modeles(), f = formatCouv();
  if (!M?.miniature || !styleCourant()) return;
  if (S.couvPrompts?.format === f.id && S.couvPrompts.titre === S.titre && S.couvPrompts[2]) return;
  try {
    toast("Je prépare les 3 miniatures avec le modèle de la V4.2…");
    const r = await IA.json(`Tu prépares les miniatures d'une série vidéo avec ce modèle et ses règles (à recopier mot pour mot, en remplissant seulement les crochets).
RÈGLES :
${M.miniature_regles}
MODÈLE :
<<<MINIATURE
${M.miniature}
MINIATURE>>>
${contexte()}
TITRE DE LA SÉRIE : ${S.titre}
SYNOPSIS : ${S.prod.bible?.synopsis || histoire()?.resume || ""}
PERSONNAGES : ${descPersos()}
SCÈNES : ${S.prod.scenes.map((s, k) => (k + 1) + ". " + (s.titre || "") + " — " + (s.momentEn || s.action || "")).join(" | ")}
[RENDU DU STYLE] = ${styleCourant().prompt}
Écris 3 miniatures bien différentes (3 moments ou cadrages forts), avec la même identité de texte. Remplace « vertical 3:4 » par « ${texteFormat(f.id)} ». Pour [Partie X], écris « ${({ fr: "Partie 1", en: "Part 1", de: "Teil 1", es: "Parte 1", pt: "Parte 1" })[S.langue] || "Partie 1"} ». Les textes de l'image sont en ${langueCourante().ia}.
Format : {"identite": "l'identité des textes en une ligne", "miniatures": ["prompt complet 1", "prompt complet 2", "prompt complet 3"]}`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    const l = (r.miniatures || []).filter(x => typeof x === "string" && x.length > 200);
    if (l.length >= 3) { S.couvPrompts = { 0: l[0], 1: l[1], 2: l[2], format: f.id, titre: S.titre, identite: r.identite || "" }; sauver(); }
  } catch (e) { journal("Miniatures : modèle V4.2 indisponible (" + e.message + "), j'utilise le prompt simple."); }
}


/* ======================================================================
   STYLE CHOISI PAR CLAUDE selon l'histoire (comme le « Conseillé pour ton histoire » de la V4.2)
   ====================================================================== */
function vueConseilStyle() {
  const c = S.styleConseil, h = histoire();
  const st = c && STYLES.find(x => x.num === c.n);
  if (P.enCours && P.tache === "style") return `<div class="carte attente" style="margin-bottom:18px"><div class="spin"></div>Claude lit ton histoire et choisit le style…</div>`;
  if (!st || c.histoire !== h?.titre) return `<div class="carte conseil" style="margin-bottom:18px"><div class="ligne"><div class="espace"><b>✨ Laisse Claude choisir</b><p class="petit">Claude lit ton histoire${h ? ` « ${esc(h.titre)} »` : ""} et choisit directement le style qui lui va le mieux parmi les 63.</p></div><button class="btn lumiere" data-a="style-claude" ${h && !P.enCours ? "" : "disabled"}>✨ Claude choisit le style</button></div></div>`;
  const alts = (c.alternatives || []).map(n => STYLES.find(x => x.num === n)).filter(Boolean);
  return `<div class="carte conseil" style="margin-bottom:18px;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
    <img src="${st.img}" alt="" style="width:92px;aspect-ratio:9/16;object-fit:cover;border-radius:12px">
    <div class="espace" style="min-width:220px"><b>💡 Conseillé pour ton histoire : ${esc(st.nom)}</b><p class="petit" style="margin-top:4px">${esc(c.pourquoi || "")}</p>
      ${alts.length ? `<div class="chips" style="margin-top:8px"><span class="petit">Autres bons choix :</span>${alts.map(a => `<button class="chip ${S.style === a.id ? "sel" : ""}" data-a="pose" data-champ="style" data-v="${a.id}">${esc(a.nom)}</button>`).join("")}</div>` : ""}</div>
    <div class="ligne">${S.style === st.id ? `<span class="statut ok">✓ Choisi par Claude</span>` : `<button class="btn lumiere" data-a="pose" data-champ="style" data-v="${st.id}">Prendre ce style</button>`}<button class="btn mini fantome" data-a="style-claude">↻ Redemander</button></div>
  </div>`;
}
async function claudeChoisitStyle() {
  const h = histoire();
  if (!h) { toast("Choisis d'abord ton histoire.", "err"); return; }
  if (!IA.connecte()) { try { await IA.connecter(); } catch (e) { toast(e.message, "err"); return; } }
  P.enCours = true; P.tache = "style"; await rendre();
  try {
    const r = await IA.json(`Tu es directeur artistique. CONSEILLER UN STYLE : choisis, pour cette histoire de série vidéo courte, le style d'image qui la servira le mieux parmi les 63 styles ci-dessous (univers, ton, émotions, public).
HISTOIRE : ${h.titre} — ${h.accroche || ""}
${h.resume || ""}
Genre : ${h.genre || ""} · Ton : ${h.ton || ""} · Personnages : ${(h.personnages || []).map(p => p.nom + " (" + (p.role || "") + ")").join(", ")}
${S.prod.pdf?.texte ? "Extrait du document de l'utilisatrice : " + S.prod.pdf.texte.slice(0, 3000) : ""}
STYLES : ${STYLES.map(x => `${x.num}. ${x.nom} — ${x.desc} (idéal : ${x.ideal})`).join("\n")}
Format : {"n": numéro du meilleur style, "pourquoi": "une phrase en français qui explique ce choix pour CETTE histoire", "alternatives": [deux autres numéros pertinents]}`, { moteur: S.ia.moteur, modele: S.ia.modeles[S.ia.moteur] });
    const st = STYLES.find(x => x.num === +r.n);
    if (!st) throw new Error("Claude n'a pas donné de style valide, réessaie.");
    S.styleConseil = { n: st.num, pourquoi: r.pourquoi || "", alternatives: (r.alternatives || []).map(Number).filter(n => n !== st.num && STYLES.some(x => x.num === n)).slice(0, 2), histoire: h.titre };
    S.style = st.id;
    sauver();
    toast(`Claude a choisi le style « ${st.nom} » ✓`, "ok");
  } catch (e) { toast(e.message, "err"); }
  finally { P.enCours = false; await rendre(); }
}


/* ======================================================================
   PONT VERS L'ABONNEMENT CLAUDE : le site prépare la demande, Claude (claude.ai ou Claude in Chrome)
   y répond avec l'abonnement de l'utilisatrice, et la réponse revient ici. Aucune clé, aucun Puter.
   ====================================================================== */
let pontFile = Promise.resolve();
window.pontClaude = (demande, { valider } = {}) => {
  const tour = pontFile.then(() => ouvrirPont(demande, valider));
  pontFile = tour.catch(() => {});
  return tour;
};
function ouvrirPont(demande, valider) {
  return new Promise((ok, ko) => {
    const quoi = P.tache === "histoire" ? "les histoires" : P.tache === "titres" ? "les titres" : P.tache === "style" ? "le choix du style" : P.enCours ? "le scénario" : "la demande";
    fenetre(`<div class="tiroir-tete"><h2>✨ Demande pour Claude <span class="petit">· ton abonnement</span></h2><button class="btn rond" id="pont-fermer" aria-label="Annuler">✕</button></div>
      <p class="sous">Annie Studio a préparé ${quoi}. Claude y répond avec ton abonnement Claude, sans Puter.</p>
      <ol class="petit" style="margin:12px 0;padding-left:18px;display:grid;gap:4px">
        <li>Clique sur <b>Copier la demande</b>, puis colle-la dans une nouvelle conversation sur <a href="https://claude.ai/new" target="_blank" rel="noopener">claude.ai</a>.</li>
        <li>Copie toute la réponse de Claude (bouton « Copier » sous sa réponse) et colle-la ci-dessous, puis <b>Valider</b>.</li>
      </ol>
      <p class="petit">🤖 Avec Claude in Chrome, plus de copier-coller : <button class="btn mini" id="pont-chrome">Copier la consigne pour Claude in Chrome</button> et colle-la une fois dans son panneau. Il répondra lui-même à chaque fenêtre.</p>
      <label class="ch" style="margin-top:10px">La demande <textarea id="pont-demande" readonly style="min-height:110px;font-size:12.5px">${esc(demande)}</textarea></label>
      <div class="ligne" style="margin:8px 0 14px"><button class="btn lumiere" id="pont-copier">📋 Copier la demande</button><a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener">Ouvrir claude.ai ↗</a><span class="petit">${Math.round(demande.length / 1000)} k caractères</span></div>
      <label class="ch">Réponse de Claude <textarea id="pont-reponse" placeholder="Colle ici toute la réponse de Claude" style="min-height:150px"></textarea></label>
      <p class="petit" id="pont-erreur" style="color:var(--alerte);min-height:1.2em"></p>
      <div class="ligne" style="justify-content:flex-end"><button class="btn" id="pont-annuler">Annuler</button><button class="btn lumiere" id="pont-valider">Valider la réponse ✓</button></div>`);
    $(".fenetre").style.width = "min(760px, 96vw)";
    $(".voile")?.removeAttribute("data-a");
    const fin = (err, val) => { fermer(); err ? ko(err) : ok(val); };
    $("#pont-chrome").onclick = () => copier(consigneClaudeChrome(), "Consigne copiée : colle-la dans le panneau Claude in Chrome.");
    $("#pont-copier").onclick = async () => { try { await navigator.clipboard.writeText(demande); toast("Demande copiée : colle-la dans claude.ai.", "ok"); } catch (e) { $("#pont-demande").select(); toast("Sélection faite : copie avec Ctrl + C."); } };
    $("#pont-annuler").onclick = $("#pont-fermer").onclick = () => fin(new Error("Demande à Claude annulée."));
    $("#pont-valider").onclick = () => {
      const t = $("#pont-reponse").value.trim();
      if (!t) { $("#pont-erreur").textContent = "Colle d'abord la réponse de Claude."; return; }
      try { valider?.(t); } catch (e) { $("#pont-erreur").textContent = "Cette réponse n'est pas au bon format (il faut le JSON demandé). Copie toute la réponse de Claude, ou demande-lui : « Redonne uniquement le JSON »."; return; }
      fin(null, t);
    };
    setTimeout(() => $("#pont-reponse")?.focus(), 50);
  });
}


/* ======================================================================
   BASCULE AUTOMATIQUE ET CLAUDE IN CHROME AUX COMMANDES
   ====================================================================== */
/* Avec l'abonnement Claude (site), rien ne passe par Puter : images ChatGPT et vidéos Grok Bot via Claude in Chrome. */
function basculeChrome(p, force = false) {
  if (ARTEFACT || p.ia.moteur !== "abonnement") return false;
  if (p.ia.basculeChrome && !force) return false;
  let change = false;
  if (!MODELES_IMAGE.find(m => m.id === p.ia.image)?.chrome) { p.ia.image = "chatgpt-chrome"; change = true; }
  if (!MODELES_VIDEO.find(m => m.id === p.ia.video)?.chrome) { p.ia.video = "grok-chrome"; p.ia.secondes = 10; change = true; }
  p.ia.basculeChrome = true;
  if (change && p.prod) {
    p.prod.persos?.forEach(x => { if (!x.img && x.etat === "erreur") x.etat = "attente"; });
    p.prod.scenes?.forEach(x => { if (!x.img && x.imgEtat === "erreur") x.imgEtat = "attente"; if (!x.vid && !x.local && x.vidEtat === "erreur") x.vidEtat = "attente"; });
  }
  return change;
}
function consigneClaudeChrome() {
  return `CLAUDE IN CHROME — TU PRENDS LA MAIN SUR MON SITE ANNIE STUDIO
L'onglet Annie Studio (joicinebernard.github.io/Annie-ai-studio) est ouvert. Tu travailles à ma place, sans me poser de questions dans le chat, jusqu'à ce que je te dise d'arrêter. Regarde l'onglet Annie Studio toutes les 10 secondes.

1. ÉCRITURE (le copier-coller, c'est toi) : chaque fois qu'une fenêtre « Demande pour Claude » s'ouvre dans Annie Studio, lis EN ENTIER le texte de la case « La demande », rédige TOI-MÊME la réponse en suivant exactement la demande et son format (en général uniquement du JSON valide, sans texte autour), colle-la dans la case « Réponse de Claude » puis clique sur « Valider la réponse ✓ ». N'ouvre pas claude.ai. Si un message rouge dit que le format n'est pas bon, corrige ta réponse et valide à nouveau.

2. IMAGES ET VIDÉOS (étape Production) : quand l'encadré « Atelier Claude in Chrome » affiche des éléments à faire, ouvre « Voir les consignes de l'atelier » et suis ces consignes à la lettre (images avec ChatGPT, vidéos avec Grok Bot puis Grok Imagine seulement s'il n'y a plus de crédit, un téléchargement par élément, dans l'ordre). Si la surveillance du dossier n'est pas active (« Surveillance arrêtée »), demande-moi une seule fois de cliquer sur « Autoriser le dossier Téléchargements » : la fenêtre de choix du dossier, c'est moi qui la valide.

3. PAS À PAS : quand la production attend (« Reprendre la génération automatique »), clique dessus. Ne valide pas les scènes, ne change pas mes choix (histoire, langue, style, format, durée, résolution) et ne supprime rien : je vérifie moi-même.

4. SÉCURITÉ : ne paie rien, ne clique jamais sur « Upgrade » ou un achat, ne change aucun réglage de compte, n'accepte aucune nouvelle condition. En cas de blocage, arrête-toi et dis-moi en une phrase ce qui bloque.`;
}
function vueClaudeChrome() {
  if (ARTEFACT || S.ia.moteur !== "abonnement") return "";
  return `<div class="carte pile conseil" style="margin-top:14px">
    <div class="ligne"><div class="espace"><b>🤖 Laisse Claude in Chrome tout faire</b><p class="petit">Colle cette consigne une seule fois dans le panneau Claude in Chrome : il répondra lui-même à chaque « Demande pour Claude » (plus de copier-coller), puis fera les images et les vidéos avec ChatGPT et Grok Bot.</p></div>
    <button class="btn lumiere" data-a="claude-chrome-tout">📋 Copier la consigne pour Claude in Chrome</button></div>
  </div>`;
}


async function reprendreSurveillance() {
  if (!(imgChrome() || vidChrome()) || !("showDirectoryPicker" in window)) return;
  try {
    const h = await Store.metaLire("surveille");
    if (!h?.queryPermission) return;
    W.dir = h;
    if ((await h.queryPermission({ mode: "read" })) === "granted") await surveillerDemarrer({ discret: true });
    else { majAtelier(); if (aFaireChrome().length) toast("Clique sur « 👁 Réactiver la surveillance » : Chrome redemande l'accès au dossier après un rechargement.", "", 8000); }
  } catch (e) { /* pas de dossier mémorisé */ }
}

/* ======================================================================
   ÉVÉNEMENTS
   ====================================================================== */
const A = {
  aller: el => aller(+el.dataset.i),
  fermer: () => fermer(),
  moteur: el => { S.ia.moteur = el.dataset.v; S.ia.moteurChoisi = true; IA.regler?.({ abonnement: S.ia.moteur === "abonnement" }); if (basculeChrome(S, true)) toast("Avec ton abonnement : images par ChatGPT et vidéos par Grok Bot via Claude in Chrome (sans Puter).", "ok"); sauver(); $$(".moteur").forEach(b => b.classList.toggle("sel", b.dataset.v === S.ia.moteur)); if ($(".fenetre")) ouvrirReglages(); },
  connexion: async () => { try { await IA.connecter(); toast("Connecté aux IA ✓", "ok"); } catch (e) { toast(e.message, "err"); } if ($(".fenetre")) ouvrirReglages(); await rendre(); },
  mode: async el => { S.source.mode = el.dataset.v; sauver(); await rendre(); },
  genre: async el => { const g = el.dataset.v, l = S.source.genres; l.includes(g) ? l.splice(l.indexOf(g), 1) : l.push(g); sauver(); el.classList.toggle("sel"); },
  analyser: () => analyserLien(),
  proposer: () => proposer(),
  choisir: async el => { S.choix = +el.dataset.i; sauver(); $$(".histoire").forEach((b, k) => b.classList.toggle("sel", k === S.choix)); majPied(); $("#projet-nom").textContent = histoire().titre; },
  pose: async el => {
    const ch = el.dataset.champ;
    const avant = S[ch];
    S[ch] = el.dataset.v;
    if (ch === "format" && avant && avant !== S.format && S.prod.scenes.some(s => s.img)) toast("Format changé : refais les images et vidéos concernées en production si besoin.");
    sauver(); $$(`[data-a=pose][data-champ="${ch}"]`).forEach(b => b.classList.toggle("sel", b.dataset.v === S[ch])); majPied();
    if (ch === "style" && S.styleConseil) { const y = window.scrollY; await rendre(); window.scrollTo(0, y); }
  },
  duree: el => { S.duree.s = +el.dataset.v; S.duree.brut = DUREES_RAPIDES.find(d => d.s === S.duree.s)?.nom || String(S.duree.s); sauver(); rendre(); },
  apercus: () => genererApercus(),
  pilote: () => pilote(),
  pause: () => { P.pause = true; journal("Pause demandée : je termine la tâche en cours…"); toast("Pause : je termine la tâche en cours puis je m'arrête."); },
  reecrire: async () => {
    if (!(await confirmer("Réécrire le scénario ?", "Les scènes, personnages et médias actuels seront remplacés par une nouvelle version.", "Réécrire"))) return;
    S.prod = { lance: false, bible: null, persos: [], scenes: [], pdf: S.prod.pdf || null }; sauver(); await rendre(); pilote();
  },
  "tout-valider": async () => { let n = 0; S.prod.scenes.forEach(s => { if (s.img && (s.vid || s.local)) { s.valide = true; n++; } }); sauver(); await rendre(); toast(n + " scène(s) validée(s)."); },
  valider: async el => { const s = S.prod.scenes[+el.dataset.i]; s.valide = !s.valide; sauver(); await rendreScene(s); },
  "perso-refaire": async el => { if (imgChrome()) return refaireChrome("perso", +el.dataset.i); if (!IA.connecte()) await IA.connecter(); const p = S.prod.persos[+el.dataset.i]; await genPerso(p); toast("Pense à refaire les images des scènes où " + p.nom + " apparaît, si son look a changé."); },
  "img-refaire": async el => { if (imgChrome()) return refaireChrome("img", +el.dataset.i); if (!IA.connecte()) await IA.connecter(); genImage(S.prod.scenes[+el.dataset.i]); },
  "vid-refaire": async el => { if (vidChrome()) return refaireChrome("vid", +el.dataset.i); if (!IA.connecte()) await IA.connecter(); const s = S.prod.scenes[+el.dataset.i]; if (S.ia.video === "local") { toast("Le modèle vidéo est « Animation locale ». Choisis Sora dans ⚙ Réglages pour une vraie vidéo IA."); } genVideo(s); },
  "vid-local": async el => { const s = S.prod.scenes[+el.dataset.i]; s.local = true; s.vidEtat = "ok"; s.valide = false; s.mt = null; sauver(); await rendreScene(s); await rendrePhases(); },
  consigne: el => appliquerConsigne(+el.dataset.i, el.dataset.cible),
  lecture: async () => {
    const L = P.lecteur; if (!L) return;
    if (L.enCours) { L.arreter(); majLecture(false); return; }
    let depuis = P.T >= L.tl.total - 0.2 ? 0 : P.T;
    majLecture(true);
    await L.jouer(depuis, { surFin: () => majLecture(false) });
  },
  son: el => { P.muet = !P.muet; if (P.lecteur) { P.lecteur.son = !P.muet; if (P.lecteur.maitre) P.lecteur.maitre.gain.value = P.muet ? 0 : 1; } el.textContent = P.muet ? "🔇" : "🔊"; },
  "trans-auto": () => transitionsAuto(),
  "voir-scene": el => { const L = P.lecteur; if (!L) return; const k = scenesMontage().findIndex(m => m.id === el.dataset.id); const it = L.tl.items.find(x => x.scene === k); if (it) { L.arreter(); majLecture(false); L.apercu(it.start + (it.trans.dur || 0) + 0.05); } },
  "st-actif": async el => { S.st.actif = el.dataset.v === "1"; sauver(); await rendre(); },
  "st-modele": async el => { const keep = { actif: S.st.actif, source: S.st.source }; S.st = { ...stModele(el.dataset.v), modele: el.dataset.v, ...keep }; sauver(); await rendre(); },
  st: async el => { const k = el.dataset.k; let v = el.dataset.v; if (v === "true" || v === "false") v = v === "true"; S.st[k] = v; sauver(); await rendre(); },
  "st-palette": async el => { const [a, b] = el.dataset.v.split(","); S.st.couleur = a; S.st.accent = b; sauver(); await rendre(); },
  "st-source": async el => { S.st.source = el.dataset.v; if (S.st.source === "audio") await transcrireTout(); sauver(); await rendre(); },
  "tex-pos": el => { P.texPos = el.dataset.v; $$("#texte-pos .chip").forEach(b => b.classList.toggle("sel", b === el)); },
  "texte-preset": el => ajouterTexte(el.dataset.v),
  "texte-perso": () => { const v = $("#texte-perso").value.trim(); if (v) ajouterTexte(v); },
  "texte-sug": el => ajouterTexte(el.dataset.v, el.dataset.id, "titre"),
  "texte-suppr": async el => { S.textes = S.textes.filter(o => o.id !== el.dataset.id); sauver(); await rendre(); },
  "texte-voir": el => { const o = S.textes.find(x => x.id === el.dataset.id); const L = P.lecteur; const t = L?.tl.textes.find(x => x.id === o?.id); if (t) { L.arreter(); majLecture(false); L.apercu(t.s + 0.9); } },
  titre: el => { S.titre = el.dataset.v; const c = $("#titre-perso"); if (c) c.value = ""; sauver(); $$(".titre-c").forEach(b => b.classList.toggle("sel", b.dataset.v === S.titre)); majPied(); $("#projet-nom").textContent = S.titre; },
  titres: () => genererTitres(),
  couv: el => { S.couvChoisie = +el.dataset.i; sauver(); $$(".couv").forEach((b, k) => b.classList.toggle("sel", k === S.couvChoisie)); majPied(); },
  "couv-format": async el => { S.couvFormat = el.dataset.v; sauver(); await rendre(); },
  "copier-couv": el => copier(promptCouv(+el.dataset.i), "Prompt de la couverture copié."),
  copier: el => { const k = +el.dataset.i, t = el.dataset.t; copier(t === "perso" ? promptPerso(S.prod.persos[k]) : t === "img" ? promptImage(S.prod.scenes[k]) : promptVideo(S.prod.scenes[k]), "Prompt copié."); },
  telecharger: async el => { const k = +el.dataset.i, t = el.dataset.t; const cle = t === "perso" ? S.prod.persos[k].img : S.prod.scenes[k].img; const b = await Store.fichier(cle); if (b) await ecrire(null, nomAnnie(t, k, b), b); },
  "atelier-dossier": () => surveillerChoisir(),
  "pdf-retirer": async () => { S.prod.pdf = null; sauver(); await rendre(); toast("PDF retiré. « Réécrire le scénario » repartira de l'histoire choisie."); },
  "pdf-utiliser": () => utiliserPDF(),
  "pdf-histoire": () => histoireDepuisPDF(),
  "style-claude": () => claudeChoisitStyle(),
  "perso-format": async el => { S.persoFormat = el.dataset.v; sauver(); await rendre(); },
  "claude-chrome-tout": () => { if (!S.atelierDepuis || Date.now() - S.atelierDepuis > 6 * 3600e3) { S.atelierDepuis = Date.now(); sauver(); } copier(consigneClaudeChrome(), "Consigne copiée : colle-la une seule fois dans le panneau Claude in Chrome."); },
  "atelier-envoyer": () => atelierEnvoyer(aFaireChrome()),
  "atelier-phrase": () => copier(phraseConnexion(), "Phrase copiée : colle-la dans une conversation Claude sur ton ordinateur (avec Claude in Chrome)."),
  "atelier-reactiver": () => surveillerReactiver(),
  "atelier-arreter": () => surveillerArreter(),
  "atelier-consignes": () => { if (!S.atelierDepuis || Date.now() - S.atelierDepuis > 6 * 3600e3) { S.atelierDepuis = Date.now(); sauver(); } copier(consignesClaude(), "Consignes copiées : colle-les à Claude in Chrome."); },
  "couv-refaire": async el => { if (!IA.connecte()) await IA.connecter(); genCouverture(+el.dataset.i); },
  couvs: () => genererCouvertures(),
  dossier: () => choisirDossier(),
  rendu: () => rendu(),
  retelecharger: async () => { const b = P.videoFinale || await Store.fichier(S.export.video); if (b) await ecrire(null, nomFichier(S.titre) + "." + (S.export.ext || "webm"), b); const c = S.couvs[S.couvChoisie]?.img; if (c) await ecrire(null, nomFichier(S.titre) + " - couverture.png", await Store.fichier(c)); },
  "ouvrir-serie": async el => { const p = await Store.chargerProjet(el.dataset.id); if (!p) return; fermer(); if (P.lecteur) P.lecteur.arreter(); S = reparer(p); await Store.definirCourant(S.id); P.journal = []; await rendre({ defiler: true }); toast("Série ouverte."); },
  "suppr-serie": async el => {
    const id = el.dataset.id;
    if (!(await confirmer("Supprimer cette série ?", "Tous ses fichiers (images, vidéos) seront effacés de ce navigateur. Les fichiers déjà enregistrés dans tes dossiers ne sont pas touchés.", "Supprimer"))) return;
    await Store.supprimerProjet(id);
    if (id === S.id) { S = nouveauProjet(S.autorise); sauver(true); await rendre(); }
    ouvrirSeries();
  }
};

async function ajouterTexte(texte, sceneId, style) {
  const sc = sceneId || $("#texte-scene")?.value || S.prod.scenes[0]?.id;
  if (!sc) return;
  const o = { id: uid(), sceneId: sc, texte, style: style || $("#texte-style")?.value || "titre", pos: P.texPos || "centre", dur: 2.8 };
  S.textes.push(o);
  P.sceneTexte = sc;
  const s = S.prod.scenes.find(x => x.id === sc);
  if (s && S.prod.scenes.indexOf(s) > 0 && /plus tard|later|später|después|depois|lendemain|next day|nächsten|siguiente|seguinte|pendant|meanwhile|unterdessen|mientras|enquanto/i.test(texte)) s.transition = "fadeblack";
  sauver(); await rendre();
  const t = P.lecteur?.tl.textes.find(x => x.id === o.id);
  if (t) P.lecteur.apercu(t.s + 0.9);
  toast("Texte ajouté : « " + texte + " »", "ok");
}

document.addEventListener("click", e => {
  const el = e.target.closest("[data-a]");
  if (!el || el.disabled) return;
  if (el.tagName === "LABEL" || e.target.closest("input[type=file]")) return;
  const fn = A[el.dataset.a];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("#pont-demande")) fermer();
  if ((e.key === "Enter" || e.key === " ") && e.target.matches(".couv[data-a]")) { e.preventDefault(); A.couv(e.target); }
});

let minuteurST = null;
document.addEventListener("input", e => {
  const el = e.target;
  if (!el.dataset.champ) return;
  let v = el.type === "checkbox" ? el.checked : el.type === "range" || el.dataset.nombre ? parseFloat(el.value) : el.value;
  poser(el.dataset.champ, v);
  sauver();
  if (el.dataset.champ === "montage.pauseMax") $("#v-pause").textContent = v.toFixed(1) + " s";
  if (el.dataset.champ === "montage.dureeTrans") $("#v-trans").textContent = v.toFixed(1) + " s";
  if (el.dataset.st !== undefined && P.lecteur) { P.lecteur.reglerST(stOptions()); if (!P.lecteur.enCours) P.lecteur.apercu(P.T); }
  if (el.dataset.remonter !== undefined) {
    clearTimeout(minuteurST);
    minuteurST = setTimeout(async () => {
      if (el.dataset.champ === "montage.sensibilite") { for (const s of S.prod.scenes) if (s.mt && !s.local) { const r = await Montage.rms(s.mt.cle, await Store.fichier(s.mt.cle)); s.mt.parole = r ? Montage.activite(r, S.montage.sensibilite) : null; } }
      await rechargerTimeline(ETAPES[S.etape].id === "montage");
    }, 220);
  }
});
document.addEventListener("change", async e => {
  const el = e.target;
  if (el.id === "opt-rushes") { P.optRushes = el.checked; return; }
  if (el.id === "opt-srt") { P.optSrt = el.checked; return; }
  if (el.dataset.trans) { const s = S.prod.scenes.find(x => x.id === el.dataset.trans); if (s) { s.transition = el.value; sauver(); await rechargerTimeline(true); } return; }
  if (el.dataset.champ) {
    if (el.dataset.rendre !== undefined) await rendre();
    if (el.dataset.rendreReglages !== undefined) { const d = MODELES_VIDEO.find(m => m.id === S.ia.video)?.durees || [8]; if (!d.includes(S.ia.secondes)) S.ia.secondes = d.includes(8) ? 8 : d[0]; sauver(); ouvrirReglages(); }
    if (el.dataset.champ === "autorise") $(".autorisation")?.classList.toggle("sel", el.checked);
    if (el.dataset.champ === "ia.secondes") { S.ia.secondes = +el.value; sauver(); }
    majPied();
    return;
  }
  if (!el.dataset.import || !el.files?.length) return;
  const f = el.files[0], k = +el.dataset.i;
  const type = el.dataset.import;
  try {
    if (type === "source") { P.fichierSource = f; S.source.fichierNom = f.name; S.source.analyse = null; sauver(); await rendre(); return; }
    if (type === "pdf" || type === "pdf-histoire") { el.value = ""; await importerPDF(f, type === "pdf-histoire" ? "histoire" : "production"); return; }
    await importerFichier(type, k, f);
    toast("Fichier importé ✓", "ok");
  } catch (er) { toast("Import impossible : " + er.message, "err"); }
});
async function importerFichier(type, k, f) {
  if (type === "perso") { const p = S.prod.persos[k]; if (p.img) await Store.supprimerFichier(p.img); p.img = await poserFichier("perso", f); p.etat = "ok"; sauver(); await rendrePerso(p); }
  if (type === "img") { const s = S.prod.scenes[k]; if (s.img) await Store.supprimerFichier(s.img); s.img = await poserFichier("image", f); s.imgEtat = "ok"; s.valide = false; if (s.local) s.mt = null; sauver(); await rendreScene(s); }
  if (type === "vid") { const s = S.prod.scenes[k]; if (s.vid) await Store.supprimerFichier(s.vid); s.vid = await poserFichier("video", f); s.local = false; s.vidEtat = "ok"; s.valide = false; s.mt = null; s.transcription = ""; sauver(); await rendreScene(s); }
  if (type === "couv") { const t = tailleCouv(); const c = await Media.ajuster(f, t.w, t.h); if (S.couvs[k]?.img) await Store.supprimerFichier(S.couvs[k].img); S.couvs[k] = { img: await poserFichier("couverture", c), etat: "ok" }; if (S.couvChoisie < 0) S.couvChoisie = k; sauver(); if (ETAPES[S.etape].id === "couverture") await rendre(); }
  await rendrePhases();
}
document.addEventListener("dragover", e => { const d = e.target.closest(".depot"); if (d) { e.preventDefault(); d.classList.add("survol"); } });
document.addEventListener("dragleave", e => { e.target.closest?.(".depot")?.classList.remove("survol"); });
document.addEventListener("drop", async e => {
  const d = e.target.closest(".depot"); if (!d) return;
  e.preventDefault(); d.classList.remove("survol");
  const f = e.dataTransfer.files?.[0];
  if (/^pdf/.test(d.dataset.depot || "")) { if (!f || !/pdf$/i.test(f.type || f.name)) { toast("Dépose un fichier PDF.", "err"); return; } await importerPDF(f, d.dataset.depot === "pdf-histoire" ? "histoire" : "production"); return; }
  if (!f || !f.type.startsWith("video")) { toast("Dépose un fichier vidéo.", "err"); return; }
  P.fichierSource = f; S.source.fichierNom = f.name; S.source.analyse = null; sauver(); await rendre();
});

$("#b-retour").onclick = () => aller(S.etape - 1);
$("#b-continuer").onclick = () => continuer();
$("#b-logo").onclick = e => { e.preventDefault(); aller(0); };
$("#b-series").onclick = () => ouvrirSeries();
$("#b-reglages").onclick = () => ouvrirReglages();
$("#b-nouvelle").onclick = async () => {
  if (P.enCours || P.rendu) { toast("Attends la fin de la tâche en cours (ou mets en pause) avant de commencer une nouvelle série.", "err"); return; }
  if (S.etapeMax > 0 && !(await confirmer("Nouvelle série ?", "Ta série actuelle reste sauvegardée : tu la retrouveras dans « Mes séries ». On repart de zéro pour une nouvelle histoire.", "Nouvelle série"))) return;
  if (P.lecteur) P.lecteur.arreter();
  const ia = S.ia, auto = S.autorise;
  S = nouveauProjet(auto); S.ia = { ...ia };
  P.journal = []; P.fichierSource = null; P.T = 0;
  sauver(true); await rendre({ defiler: true }); toast("Nouvelle série : c'est parti !", "ok");
};

/* Compatibilité : complète un projet chargé et nettoie les tâches interrompues (coupure, veille…). */
function reparer(p) {
  const base = nouveauProjet();
  const r = { ...base, ...p, ia: { ...base.ia, ...p.ia }, source: { ...base.source, ...p.source }, prod: { ...base.prod, ...p.prod }, montage: { ...base.montage, ...p.montage }, st: { ...base.st, ...p.st }, duree: { ...base.duree, ...p.duree }, export: { ...base.export, ...p.export } };
  r.atelierVus = r.atelierVus || {};
  if (!ARTEFACT && !r.ia.moteurChoisi && r.ia.moteur === "claude") r.ia.moteur = "abonnement";
  basculeChrome(r);
  if (ARTEFACT) {
    if (!modelesImage().some(m => m.id === r.ia.image)) r.ia.image = "chatgpt-chrome";
    if (!modelesVideo().some(m => m.id === r.ia.video)) { r.ia.video = "grok-chrome"; r.ia.secondes = 10; }
  }
  if (r.style && !STYLES.some(x => x.id === r.style)) r.style = "";
  let interrompu = false;
  r.prod.persos.forEach(x => { if (x.etat === "encours") { x.etat = "attente"; interrompu = true; } });
  r.prod.scenes.forEach(x => { if (x.imgEtat === "encours") { x.imgEtat = "attente"; interrompu = true; } if (x.vidEtat === "encours") { x.vidEtat = "attente"; interrompu = true; } });
  (r.couvs || []).forEach(c => { if (c && c.etat === "encours") c.etat = "attente"; });
  if (interrompu) setTimeout(() => toast("Une génération avait été interrompue. Va à l'étape Production et clique « Reprendre » : rien n'est perdu.", "", 8000), 800);
  return r;
}

(async function demarrer() {
  try { const p = await Store.projetCourant(); S = p ? reparer(p) : nouveauProjet(); }
  catch (e) { S = nouveauProjet(); }
  modeles();
  await rendre();
  if (!ARTEFACT) reprendreSurveillance();
  if (ARTEFACT) { atelierEcouter(); chargerApercus(); }
  else if (S.ia.moteur !== "abonnement" && !window.puter) toast("Le service IA (Puter) n'a pas pu se charger. Vérifie ta connexion Internet.", "err", 8000);
  setInterval(() => { if (P.enCours) sauver(true); }, 15000);
})();
