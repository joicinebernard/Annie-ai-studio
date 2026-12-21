/* Annie Studio — connexion aux IA via Puter.js (Claude, ChatGPT, Grok texte ; images et vidéos sans Grok Imagine). */
"use strict";

const IA = (() => {
  const dispo = () => typeof window.puter !== "undefined" && window.puter.ai;

  async function connecter() {
    if (!dispo()) throw new Error("Le service IA (Puter) n'est pas chargé. Vérifie ta connexion Internet puis recharge la page.");
    try { if (!puter.auth.isSignedIn()) await puter.auth.signIn(); } catch (e) { throw new Error("Connexion annulée ou refusée."); }
    return true;
  }
  function connecte() { try { return dispo() && puter.auth.isSignedIn(); } catch (e) { return false; } }
  async function utilisateur() { try { return await puter.auth.getUser(); } catch (e) { return null; } }

  function texteDe(r) {
    if (r == null) return "";
    if (typeof r === "string") return r;
    const c = r.message?.content ?? r.content ?? r.text;
    if (typeof c === "string") return c;
    if (Array.isArray(c)) return c.map(x => x.text || "").join("");
    return String(r);
  }

  /* Discussion texte avec repli automatique sur les modèles suivants du même moteur. */
  async function discuter(prompt, { moteur = "claude", modele, images = [], systeme } = {}) {
    if (!dispo()) throw new Error("Service IA indisponible (Puter non chargé).");
    const chaine = [modele, ...(MOTEURS_TEXTE[moteur]?.modeles || [])].filter(Boolean);
    const contenu = [{ type: "text", text: prompt }];
    for (const im of images.slice(0, 6)) contenu.push({ type: "image_url", image_url: { url: im } });
    const msgs = [];
    if (systeme) msgs.push({ role: "system", content: systeme });
    msgs.push({ role: "user", content: images.length ? contenu : prompt });
    let derniere;
    for (const m of [...new Set(chaine)]) {
      try {
        const r = await puter.ai.chat(msgs, { model: m });
        const t = texteDe(r);
        if (t && t.trim()) return { texte: t, modele: m };
        derniere = new Error("Réponse vide");
      } catch (e) { derniere = e; }
    }
    throw new Error("L'IA n'a pas répondu : " + (derniere?.message || derniere?.error?.message || JSON.stringify(derniere || {})));
  }

  function lireJSON(t) {
    let s = String(t).trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    try { return JSON.parse(s); } catch (e) { /* on cherche le bloc */ }
    const a = s.search(/[\[{]/);
    const fin = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
    if (a >= 0 && fin > a) {
      const bloc = s.slice(a, fin + 1);
      try { return JSON.parse(bloc); } catch (e) {
        try { return JSON.parse(bloc.replace(/,\s*([}\]])/g, "$1")); } catch (e2) { /* rien */ }
      }
    }
    throw new Error("Réponse illisible de l'IA (JSON attendu).");
  }

  async function json(prompt, opts = {}) {
    const consigne = prompt + "\n\nRéponds UNIQUEMENT avec du JSON valide, sans texte autour, sans balises markdown.";
    let err;
    for (let essai = 0; essai < 2; essai++) {
      try { const r = await discuter(consigne, opts); return lireJSON(r.texte); } catch (e) { err = e; }
    }
    throw err;
  }

  async function versBlob(src) {
    if (src instanceof Blob) return src;
    if (src && typeof src === "object") src = src.src || src.url || src.href || "";
    if (!src) throw new Error("Aucun fichier reçu.");
    const r = await fetch(src);
    if (!r.ok) throw new Error("Téléchargement impossible (" + r.status + ")");
    return r.blob();
  }

  function blobVersDataURL(b) {
    return new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = ko; f.readAsDataURL(b); });
  }

  function verifMedia(modele) {
    if (INTERDIT_MEDIA.test(modele || "")) throw new Error("Grok Imagine est exclu : choisis un autre modèle image/vidéo.");
  }

  /* Image : renvoie un Blob. ref = Blob d'image de référence (pour les modèles qui l'acceptent). */
  async function image(prompt, { modele = "gpt-image-1", orientation = "portrait", ref = null } = {}) {
    if (!dispo()) throw new Error("Service IA indisponible.");
    verifMedia(modele);
    const taille = orientation === "paysage" ? "1536x1024" : orientation === "carre" ? "1024x1024" : "1024x1536";
    const opts = { model: modele, quality: "high", size: taille };
    if (ref && MODELES_IMAGE.find(m => m.id === modele)?.ref) {
      const d = await blobVersDataURL(ref);
      opts.input_image = d.split(",")[1];
      opts.input_image_mime_type = ref.type || "image/png";
    }
    let r;
    try { r = await puter.ai.txt2img(prompt, opts); }
    catch (e) {
      const o2 = { model: modele };
      r = await puter.ai.txt2img(prompt, o2).catch(e2 => { throw new Error("Image refusée : " + (e2?.message || e?.message || "erreur")); });
    }
    return versBlob(r);
  }

  /* Vidéo : renvoie { blob, mode } ; essaie d'abord avec l'image de référence, sinon texte seul. */
  async function video(prompt, { modele = "sora-2", secondes = 8, taille = "720x1280", ref = null } = {}) {
    if (!dispo()) throw new Error("Service IA indisponible.");
    verifMedia(modele);
    if (typeof puter.ai.txt2vid !== "function") throw new Error("La génération vidéo n'est pas disponible sur ton compte Puter. Utilise « Animer l'image » ou importe ta vidéo.");
    const base = { model: modele, seconds: secondes, size: taille };
    const essais = [];
    if (ref) essais.push({ ...base, input_reference: new File([ref], "reference.png", { type: ref.type || "image/png" }) });
    essais.push(base);
    essais.push({ model: modele });
    let err;
    for (let i = 0; i < essais.length; i++) {
      try {
        const r = await puter.ai.txt2vid(prompt, essais[i]);
        const blob = await versBlob(r);
        return { blob, mode: i === 0 && ref ? "image+texte" : "texte" };
      } catch (e) { err = e; }
    }
    throw new Error("Vidéo refusée : " + (err?.message || err?.error?.message || "erreur inconnue"));
  }

  async function transcrire(blob) {
    if (!dispo() || typeof puter.ai.speech2txt !== "function") return null;
    try {
      const r = await puter.ai.speech2txt(new File([blob], "audio.webm", { type: blob.type || "video/mp4" }));
      return typeof r === "string" ? r : (r?.text || null);
    } catch (e) { return null; }
  }

  /* Métadonnées publiques d'un lien (titre, auteur, miniature). */
  async function lireLien(url) {
    const out = { url, titre: "", auteur: "", miniature: "", plateforme: "" };
    const yt = url.match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{6,})/);
    if (yt) out.miniature = "https://img.youtube.com/vi/" + yt[1] + "/hqdefault.jpg";
    const sources = ["https://noembed.com/embed?url=" + encodeURIComponent(url)];
    if (/tiktok\.com/.test(url)) sources.unshift("https://www.tiktok.com/oembed?url=" + encodeURIComponent(url));
    for (const s of sources) {
      try {
        const r = await fetch(s);
        if (!r.ok) continue;
        const j = await r.json();
        if (j.error) continue;
        out.titre = out.titre || j.title || "";
        out.auteur = out.auteur || j.author_name || "";
        out.miniature = out.miniature || j.thumbnail_url || "";
        out.plateforme = out.plateforme || j.provider_name || "";
      } catch (e) { /* source suivante */ }
    }
    return out;
  }

  return { dispo, connecter, connecte, utilisateur, discuter, json, image, video, transcrire, lireLien, versBlob, blobVersDataURL };
})();
