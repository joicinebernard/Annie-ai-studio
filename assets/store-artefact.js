/* Annie Studio (artefact) — sauvegarde dans la base de l'artefact (db) et fichiers dans ses assets.
   Même interface que store.js : l'application n'y voit aucune différence. */
"use strict";

const Store = (() => {
  let dbP = null, asP = null;
  const memoire = { projets: new Map(), meta: new Map() };
  const urls = new Map();
  const file = new Map();       // une écriture à la fois par document

  const delai = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  function db() { if (!dbP) dbP = delai(window.claude?.use ? claude.use("db") : Promise.resolve(null), 30000).catch(() => null); return dbP; }
  function assets() { if (!asP) asP = delai(window.claude?.use ? claude.use("assets") : Promise.resolve(null), 30000).catch(() => null); return asP; }
  const copie = o => JSON.parse(JSON.stringify(o));

  async function ecrireDoc(chemin, valeur) {
    const d = await db();
    if (!d) return;
    const avant = file.get(chemin) || Promise.resolve();
    const p = avant.catch(() => {}).then(() => d.doc(chemin).set(valeur));
    file.set(chemin, p);
    return p;
  }
  async function lireDoc(chemin) {
    const d = await db();
    if (!d) return null;
    const s = await d.doc(chemin).get();
    return s.exists ? copie(s.data()) : null;
  }

  return {
    pret: async () => !!(await db()),
    async sauverProjet(p) {
      p.majLe = Date.now();
      const c = copie(p);
      memoire.projets.set(p.id, c);
      try { localStorage.setItem("annie-secours", JSON.stringify(c)); } catch (e) { /* facultatif */ }
      await ecrireDoc("projets/" + p.id, c);
      if (memoire.meta.get("courant") !== p.id) { memoire.meta.set("courant", p.id); await ecrireDoc("meta/courant", { id: p.id }); }
    },
    async chargerProjet(id) { return (await lireDoc("projets/" + id)) || memoire.projets.get(id) || null; },
    async projetCourant() {
      try {
        const m = await lireDoc("meta/courant");
        if (m?.id) { memoire.meta.set("courant", m.id); const p = await this.chargerProjet(m.id); if (p) return p; }
      } catch (e) { /* base indisponible */ }
      try { const s = localStorage.getItem("annie-secours"); return s ? JSON.parse(s) : null; } catch (e) { return null; }
    },
    async listeProjets() {
      const d = await db();
      if (!d) return [...memoire.projets.values()];
      const s = await d.collection("projets").get();
      return s.docs.map(x => copie(x.data())).sort((a, b) => (b.majLe || 0) - (a.majLe || 0));
    },
    async supprimerProjet(id) {
      const p = await this.chargerProjet(id);
      const d = await db(), a = await assets();
      if (p && a) {
        const ids = (JSON.stringify(p).match(/"a:[^"]+"/g) || []).map(x => x.slice(3, -1));
        for (const i of new Set(ids)) { try { await a.delete(i); } catch (e) { /* déjà parti */ } }
      }
      if (d) await d.doc("projets/" + id).delete();
      memoire.projets.delete(id);
    },
    async metaLire(cle) { return memoire.meta.get(cle) ?? null; },
    async metaEcrire(cle, v) { memoire.meta.set(cle, v); },
    async definirCourant(id) { memoire.meta.set("courant", id); await ecrireDoc("meta/courant", { id }); },
    async mettreFichier(cle, blob) {
      const a = await assets();
      if (!a) throw new Error("Stockage des fichiers indisponible : ouvre l'artefact connecté à ton compte Claude.");
      const r = await a.upload(blob);
      if (String(cle).startsWith("apercu:")) { await ecrireDoc("apercus/" + cle.slice(7), { asset: r.id, ts: Date.now() }); return cle; }
      const k = "a:" + r.id;
      urls.set(k, r.url || "/_blob/" + r.id);
      return k;
    },
    async url(cle) {
      if (!cle) return "";
      if (urls.has(cle)) return urls.get(cle);
      let u = "";
      if (cle.startsWith("a:")) u = "/_blob/" + cle.slice(2);
      else if (cle.startsWith("apercu:")) { const d = await lireDoc("apercus/" + cle.slice(7)).catch(() => null); if (d?.asset) u = "/_blob/" + d.asset; }
      if (u) urls.set(cle, u);
      return u;
    },
    async fichier(cle) {
      const u = await this.url(cle);
      if (!u) return null;
      const r = await fetch(u);
      return r.ok ? r.blob() : null;
    },
    async supprimerFichier(cle) {
      if (!cle || !cle.startsWith("a:")) return;
      const a = await assets();
      try { await a?.delete(cle.slice(2)); } catch (e) { /* déjà parti */ }
      urls.delete(cle);
    },
    db, assets, ecrireDoc, lireDoc
  };
})();
