/* Annie Studio — vignette illustrée pour chacun des 64 styles (SVG généré, sans image externe). */
"use strict";

function vignetteStyle(st) {
  const [c1, c2, ac, sol] = st.pal;
  const id = "v" + st.num;
  const m = st.motif;
  const fond = m === "line" || m === "ink" || m === "engrave" ? c1 : null;
  let defs = `<linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;
  let filtre = "";
  let surcouche = "";
  const contour = { comic: "#111", anime: "#1b1b2b", line: ac, ink: ac, engrave: ac, flat: "#000", mosaic: "rgba(0,0,0,.35)" }[m] || "none";
  const ep = { comic: 3, anime: 1.6, line: 2.2, ink: 2.6, engrave: 1.4, flat: m === "flat" && st.id === "brutal" ? 4 : 0, mosaic: 1 }[m] || 0;

  if (m === "paint" || m === "water") {
    defs += `<filter id="${id}f"><feTurbulence type="fractalNoise" baseFrequency="${m === "water" ? 0.035 : 0.06}" numOctaves="3" seed="${st.num}"/><feDisplacementMap in="SourceGraphic" scale="${m === "water" ? 9 : 6}"/>${m === "water" ? '<feGaussianBlur stdDeviation="1.4"/>' : ""}</filter>`;
    filtre = `filter="url(#${id}f)"`;
  }
  if (m === "neon") {
    defs += `<filter id="${id}f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    filtre = `filter="url(#${id}f)"`;
  }
  if (m === "comic") {
    defs += `<pattern id="${id}p" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.3" fill="rgba(0,0,0,.28)"/></pattern>`;
    surcouche += `<rect width="160" height="200" fill="url(#${id}p)"/>`;
  }
  if (m === "engrave") {
    defs += `<pattern id="${id}p" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="4" stroke="${ac}" stroke-width=".7" opacity=".55"/></pattern>`;
    surcouche += `<rect width="160" height="200" fill="url(#${id}p)" opacity=".7"/>`;
  }
  if (m === "photo" || m === "dark" || m === "3d" || m === "retro") {
    defs += `<radialGradient id="${id}v" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${m === "dark" ? 0.75 : 0.45}"/></radialGradient>`;
    surcouche += `<rect width="160" height="200" fill="url(#${id}v)"/>`;
  }
  if (m === "retro" || m === "photo" || m === "ink") {
    defs += `<filter id="${id}g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="1" seed="${st.num}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/></filter>`;
    surcouche += `<rect width="160" height="200" filter="url(#${id}g)"/>`;
  }
  if (m === "glitch") {
    surcouche += [18, 64, 102, 150].map((y, i) => `<rect x="${i % 2 ? -6 : 8}" y="${y}" width="160" height="${3 + i}" fill="${i % 2 ? ac : c2}" opacity=".55"/>`).join("");
  }
  if (m === "mosaic") {
    let tri = "";
    for (let y = 0; y < 200; y += 20) for (let x = 0; x < 160; x += 20) tri += `<path d="M${x} ${y}L${x + 20} ${y}L${x} ${y + 20}Z" fill="#fff" opacity="${((x * 7 + y * 3 + st.num) % 9) / 60}"/>`;
    surcouche += tri + `<g stroke="rgba(0,0,0,.25)" stroke-width=".8">${Array.from({ length: 10 }, (_, i) => `<line x1="${i * 20}" y1="0" x2="${i * 20}" y2="200"/><line x1="0" y1="${i * 20}" x2="160" y2="${i * 20}"/>`).join("")}</g>`;
  }
  if (m === "paper") defs += `<filter id="${id}s"><feDropShadow dx="0" dy="-2" stdDeviation="2" flood-opacity=".35"/></filter>`;
  if (m === "clay") defs += `<filter id="${id}s"><feDropShadow dx="1" dy="3" stdDeviation="2.5" flood-opacity=".35"/></filter><radialGradient id="${id}h" cx=".35" cy=".3" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;

  const ombre = m === "paper" || m === "clay" ? `filter="url(#${id}s)"` : "";
  const trait = contour !== "none" && ep ? `stroke="${contour}" stroke-width="${ep}" stroke-linejoin="round"` : "";
  const remp = (c) => (m === "line" ? "none" : c);
  const ciel = fond ? `<rect width="160" height="200" fill="${fond}"/>` : `<rect width="160" height="200" fill="url(#${id}c)"/>`;

  let soleil = `<circle cx="112" cy="58" r="22" fill="${remp(ac)}" ${trait}/>`;
  if (m === "retro" || st.id === "synthwave") soleil = `<g><circle cx="80" cy="96" r="34" fill="${ac}"/>${[0, 1, 2, 3].map(i => `<rect x="40" y="${100 + i * 7}" width="80" height="${2 + i}" fill="${c2}"/>`).join("")}</g>`;
  if (m === "clay") soleil += `<circle cx="112" cy="58" r="22" fill="url(#${id}h)"/>`;

  let montagnes = `<path d="M-5 150 L38 92 L70 132 L104 80 L165 150 Z" fill="${remp(sol)}" opacity="${m === "line" ? 1 : 0.85}" ${trait} ${ombre}/>`;
  let montagnes2 = `<path d="M-5 165 L30 128 L62 152 L98 118 L132 146 L165 126 L165 200 L-5 200 Z" fill="${remp(c2 === sol ? ac : sol)}" ${trait} ${ombre} style="filter:brightness(.7)"/>`;
  if (m === "pixel") {
    montagnes = "";
    const h = [6, 7, 8, 9, 8, 7, 6, 7, 8, 10, 11, 10, 9, 8, 7, 6];
    h.forEach((v, i) => { montagnes += `<rect x="${i * 10}" y="${200 - v * 10 - 40}" width="10" height="${v * 10 + 40}" fill="${sol}"/>`; });
    montagnes2 = h.map((v, i) => `<rect x="${i * 10}" y="${200 - Math.max(3, v - 4) * 10}" width="10" height="${Math.max(3, v - 4) * 10}" fill="${ac}" opacity=".55"/>`).join("");
    soleil = `<rect x="100" y="38" width="30" height="30" fill="${ac}"/>`;
  }
  if (m === "neon") {
    montagnes = `<path d="M-5 150 L38 92 L70 132 L104 80 L165 150" fill="none" stroke="${ac}" stroke-width="2.4"/>`;
    montagnes2 = `<g stroke="${c2}" stroke-width="1.2" opacity=".8">${Array.from({ length: 9 }, (_, i) => `<line x1="${80 + (i - 4) * 12}" y1="150" x2="${80 + (i - 4) * 60}" y2="200"/>`).join("")}${[155, 163, 174, 190].map(y => `<line x1="0" y1="${y}" x2="160" y2="${y}"/>`).join("")}</g>`;
    soleil = `<circle cx="112" cy="58" r="20" fill="none" stroke="${c2}" stroke-width="3"/>`;
  }
  // personnage
  const peau = m === "dark" || st.id === "ombres" ? "#000" : m === "line" ? "none" : ac;
  const habit = m === "line" ? "none" : m === "dark" ? "#000" : sol === c1 ? ac : sol;
  let perso = `<g ${ombre} ${trait}><circle cx="54" cy="128" r="9" fill="${peau === "none" ? "none" : peau}" style="filter:brightness(1.1)"/><path d="M42 172 Q44 140 54 139 Q64 140 66 172 Z" fill="${habit}" style="filter:brightness(.85)"/></g>`;
  if (m === "pixel") perso = `<rect x="48" y="118" width="12" height="12" fill="${c1}"/><rect x="45" y="130" width="18" height="22" fill="${c1}" style="filter:brightness(.6)"/>`;
  if (m === "neon") perso = `<g fill="none" stroke="${ac}" stroke-width="2"><circle cx="54" cy="128" r="9"/><path d="M42 172 Q44 140 54 139 Q64 140 66 172 Z"/></g>`;

  const nuages = m === "anime" || m === "pastel" || m === "3d" ? `<g fill="#fff" opacity=".85"><ellipse cx="36" cy="44" rx="22" ry="8"/><ellipse cx="50" cy="38" rx="14" ry="9"/><ellipse cx="128" cy="100" rx="18" ry="6"/></g>` : "";
  const etoiles = m === "dark" || m === "neon" ? Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 47 + st.num * 13) % 160}" cy="${(i * 29 + st.num * 7) % 90}" r="${i % 3 ? 0.6 : 1.1}" fill="#fff" opacity=".8"/>`).join("") : "";

  return `<svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>${defs}</defs><g ${filtre}>${ciel}${etoiles}${nuages}${soleil}${montagnes}${montagnes2}${perso}</g>${surcouche}</svg>`;
}
