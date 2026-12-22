/* Annie Studio (artefact) — l'écriture est faite par Claude, directement dans l'artefact (capacité « sample »).
   Les images et vidéos passent par l'atelier Claude in Chrome (ChatGPT, Grok Bot puis Grok Imagine). */
"use strict";

const IA = (() => {
  let sP = null;
  const sample = () => { if (!sP) sP = (window.claude?.use ? claude.use("sample") : Promise.resolve(null)).catch(() => null); return sP; };

  function lireJSON(t) {
    if (t && typeof t === "object") return t;
    let s = String(t).trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    try { return JSON.parse(s); } catch (e) { /* bloc */ }
    const a = s.search(/[\[{]/), fin = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
    if (a >= 0 && fin > a) { try { return JSON.parse(s.slice(a, fin + 1)); } catch (e) { /* rien */ } }
    throw new Error("Réponse illisible de Claude (JSON attendu).");
  }
  function erreur(e) {
    if (e?.code === "not_granted") return new Error("Autorise l'artefact à utiliser Claude (fenêtre de confirmation), puis réessaie.");
    if (e?.code === "rate_limited") return new Error("Claude est très sollicité : attends une minute puis réessaie.");
    return new Error("Claude n'a pas répondu : " + (e?.message || e?.code || "erreur"));
  }
  function dataURLVersBlob(d) {
    const [t, b] = d.split(","), mime = (t.match(/data:([^;]+)/) || [])[1] || "image/jpeg";
    const bin = atob(b), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: mime });
  }
  async function imagesPossibles(imgs) {
    const s = await sample();
    const ok = imgs.length && s && (await s.limits?.().catch(() => null))?.images;
    return ok ? imgs.filter(x => typeof x === "string" && x.startsWith("data:")).map(dataURLVersBlob) : [];
  }

  return {
    dispo: () => true,
    connecte: () => true,
    async connecter() { return true; },
    async discuter(prompt, { images = [] } = {}) {
      const s = await sample();
      if (!s) throw new Error("Claude n'est pas disponible dans cette vue : ouvre l'artefact sur claude.ai, connecté à ton compte.");
      try { const im = await imagesPossibles(images); const r = await s(prompt, { modelTier: "complex", ...(im.length ? { images: im } : {}) }); return { texte: r.text, modele: "claude" }; }
      catch (e) { throw erreur(e); }
    },
    async json(prompt, { images = [] } = {}) {
      const s = await sample();
      if (!s) throw new Error("Claude n'est pas disponible dans cette vue : ouvre l'artefact sur claude.ai, connecté à ton compte.");
      const consigne = prompt + "\n\nRéponds UNIQUEMENT avec du JSON valide, sans texte autour.";
      const im = await imagesPossibles(images);
      let err;
      for (let i = 0; i < 2; i++) {
        try { const r = await s(consigne, { modelTier: "complex", ...(im.length ? { images: im } : {}) }); return lireJSON(r.text); }
        catch (e) { err = e?.code ? erreur(e) : e; if (e?.code === "not_granted" || e?.code === "rate_limited") break; }
      }
      throw err;
    },
    async image() { throw new Error("Dans l'artefact, les images passent par l'atelier Claude in Chrome (ChatGPT)."); },
    async video() { throw new Error("Dans l'artefact, les vidéos passent par l'atelier Claude in Chrome (Grok Bot)."); },
    async transcrire() { return null; },
    async lireLien(url) { return { url, titre: "", auteur: "", miniature: "", plateforme: "" }; },
    async versBlob(src) { if (src instanceof Blob) return src; const r = await fetch(src); return r.blob(); },
    blobVersDataURL: b => new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = ko; f.readAsDataURL(b); })
  };
})();
