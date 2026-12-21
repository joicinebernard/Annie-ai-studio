/* Annie Studio — sauvegarde automatique (IndexedDB + copie de secours localStorage). */
"use strict";

const Store = (() => {
  let dbP = null;
  const urls = new Map();

  function db() {
    if (dbP) return dbP;
    dbP = new Promise((ok, ko) => {
      const r = indexedDB.open("annie-studio", 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("projets")) d.createObjectStore("projets");
        if (!d.objectStoreNames.contains("fichiers")) d.createObjectStore("fichiers");
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
    return dbP;
  }

  async function tx(store, mode, fn) {
    const d = await db();
    const t = d.transaction(store, mode);
    const fin = new Promise((ok, ko) => {
      t.oncomplete = () => ok();
      t.onerror = () => ko(t.error);
      t.onabort = () => ko(t.error);
    });
    const res = await Promise.resolve(fn(t.objectStore(store)));
    await fin;
    return res;
  }
  const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

  return {
    async sauverProjet(p) {
      p.majLe = Date.now();
      const copie = JSON.parse(JSON.stringify(p));
      try { localStorage.setItem("annie-secours", JSON.stringify(copie)); } catch (e) { /* quota */ }
      await tx("projets", "readwrite", s => s.put(copie, p.id));
      await tx("meta", "readwrite", s => s.put(p.id, "courant"));
    },
    async chargerProjet(id) {
      return tx("projets", "readonly", s => req(s.get(id)));
    },
    async projetCourant() {
      try {
        const id = await tx("meta", "readonly", s => req(s.get("courant")));
        if (id) { const p = await this.chargerProjet(id); if (p) return p; }
      } catch (e) { /* IndexedDB indisponible */ }
      try { const s = localStorage.getItem("annie-secours"); return s ? JSON.parse(s) : null; } catch (e) { return null; }
    },
    async listeProjets() {
      const all = await tx("projets", "readonly", s => req(s.getAll()));
      return (all || []).sort((a, b) => (b.majLe || 0) - (a.majLe || 0));
    },
    async supprimerProjet(id) {
      await tx("projets", "readwrite", s => s.delete(id));
      const cles = await tx("fichiers", "readonly", s => req(s.getAllKeys()));
      await tx("fichiers", "readwrite", s => { for (const k of cles) if (String(k).startsWith(id + ":")) s.delete(k); });
    },
    async metaLire(cle) { return tx("meta", "readonly", s => req(s.get(cle))); },
    async metaEcrire(cle, v) { await tx("meta", "readwrite", s => s.put(v, cle)); },
    async definirCourant(id) { await tx("meta", "readwrite", s => s.put(id, "courant")); },
    async mettreFichier(cle, blob) {
      await tx("fichiers", "readwrite", s => s.put(blob, cle));
      if (urls.has(cle)) { URL.revokeObjectURL(urls.get(cle)); urls.delete(cle); }
      return cle;
    },
    async fichier(cle) {
      if (!cle) return null;
      return tx("fichiers", "readonly", s => req(s.get(cle)));
    },
    async url(cle) {
      if (!cle) return "";
      if (urls.has(cle)) return urls.get(cle);
      const b = await this.fichier(cle);
      if (!b) return "";
      const u = URL.createObjectURL(b);
      urls.set(cle, u);
      return u;
    },
    async supprimerFichier(cle) {
      if (!cle) return;
      await tx("fichiers", "readwrite", s => s.delete(cle));
      if (urls.has(cle)) { URL.revokeObjectURL(urls.get(cle)); urls.delete(cle); }
    }
  };
})();
