/* Annie Studio — données : styles, langues, formats, résolutions, sous-titres, textes. */
"use strict";

const LANGUES = [
  { id: "fr", nom: "Français", natif: "Français", drapeau: "FR", ia: "French" },
  { id: "en", nom: "Anglais", natif: "English", drapeau: "EN", ia: "English" },
  { id: "de", nom: "Allemand", natif: "Deutsch", drapeau: "DE", ia: "German" },
  { id: "es", nom: "Espagnol", natif: "Español", drapeau: "ES", ia: "Spanish" },
  { id: "pt", nom: "Portugais", natif: "Português", drapeau: "PT", ia: "Portuguese" }
];

/* [id, nom, fragment de prompt, palette [ciel1, ciel2, accent, sol], motif visuel] */
const STYLES_BRUTS = [
  ["cine", "Cinéma réaliste", "cinematic photorealistic film still, anamorphic lens, natural film grain, dramatic lighting", ["#1d2b44", "#d98b5f", "#ffd59a", "#20150f"], "photo"],
  ["hyper", "Hyperréaliste 8K", "hyperrealistic 8K photography, ultra detailed skin and textures, sharp focus, studio-grade lighting", ["#2a6f97", "#a9d6e5", "#fff3b0", "#3d5a40"], "photo"],
  ["noir", "Film noir", "black and white film noir, high contrast chiaroscuro, venetian blind shadows, 1940s", ["#0d0d0d", "#6b6b6b", "#f2f2f2", "#000000"], "dark"],
  ["anim3d", "Animation 3D studio", "high-end 3D animated feature film style, soft global illumination, expressive stylized characters, subsurface scattering", ["#5ec2f2", "#ffd6a5", "#ffb703", "#6a994e"], "3d"],
  ["cartoon", "Dessin animé classique", "classic hand-drawn 2D animation, clean ink lines, cel shading, vibrant painted backgrounds", ["#4cc9f0", "#f9c74f", "#f94144", "#43aa8b"], "anime"],
  ["anime", "Anime japonais", "modern Japanese anime style, crisp cel shading, luminous skies, detailed eyes, dynamic composition", ["#3a86ff", "#ffbe0b", "#ff006e", "#2b2d42"], "anime"],
  ["pastoral", "Anime aquarelle pastorale", "pastoral hand-painted anime, soft watercolor backgrounds, gentle light, whimsical countryside", ["#a8dadc", "#f1faee", "#e9c46a", "#7fb069"], "water"],
  ["manga", "Manga noir et blanc", "black and white manga panel, screentone shading, bold ink lines, speed lines", ["#ffffff", "#dddddd", "#111111", "#222222"], "ink"],
  ["comics", "Comics américain", "american comic book art, bold inks, halftone dots, saturated primary colors, dynamic action", ["#1d4ed8", "#facc15", "#dc2626", "#111827"], "comic"],
  ["ligneclaire", "Ligne claire franco-belge", "franco-belgian ligne claire comic style, clean uniform outlines, flat bright colors, detailed backgrounds", ["#8ecae6", "#ffffff", "#e63946", "#f4a261"], "line"],
  ["aquarelle", "Aquarelle", "delicate watercolor painting, soft bleeding pigments, paper texture, loose brushwork", ["#bde0fe", "#ffc8dd", "#cdb4db", "#a2d2ff"], "water"],
  ["huile", "Peinture à l'huile", "classical oil painting, rich impasto brushstrokes, warm varnish, old master lighting", ["#3d2c1e", "#c08552", "#f3d9a4", "#4a3b2a"], "paint"],
  ["impression", "Impressionniste", "impressionist painting, visible dabs of color, shimmering natural light, plein air", ["#90caf9", "#fff59d", "#f48fb1", "#81c784"], "paint"],
  ["artnouveau", "Art nouveau", "art nouveau illustration, ornamental flowing lines, floral frames, muted gold and teal", ["#2a9d8f", "#e9c46a", "#b08968", "#264653"], "line"],
  ["popart", "Pop art", "pop art, Ben-Day dots, bold flat colors, thick black outlines, 1960s screen print", ["#ff006e", "#ffbe0b", "#3a86ff", "#111111"], "comic"],
  ["pixel", "Pixel art 16-bit", "16-bit pixel art, limited palette, crisp pixels, retro video game scene", ["#264653", "#2a9d8f", "#e9c46a", "#1b4332"], "pixel"],
  ["voxel", "Voxel", "voxel art, cubic 3D blocks, isometric diorama, soft ambient occlusion", ["#48cae4", "#caf0f8", "#ffb703", "#52b788"], "pixel"],
  ["clay", "Pâte à modeler", "claymation stop-motion, handmade plasticine characters, fingerprint textures, miniature set", ["#ffafcc", "#ffe5ec", "#fb8500", "#8ac926"], "clay"],
  ["papier", "Papier découpé", "layered cut paper art, paper craft diorama, soft drop shadows between layers", ["#f4a261", "#fefae0", "#e76f51", "#2a9d8f"], "paper"],
  ["origami", "Origami", "origami folded paper world, crisp geometric folds, soft studio light", ["#e0fbfc", "#c2dfe3", "#ee6c4d", "#3d5a80"], "mosaic"],
  ["crayon", "Croquis au crayon", "graphite pencil sketch, cross-hatching, sketchbook paper, expressive lines", ["#f5f5f0", "#d6d6cf", "#555555", "#888888"], "line"],
  ["fusain", "Fusain", "charcoal drawing, smudged shadows, dramatic tonal values, textured paper", ["#e8e4dc", "#9a948a", "#1a1a1a", "#3a3a3a"], "ink"],
  ["sumie", "Encre sumi-e", "japanese sumi-e ink wash painting, minimalist brush strokes, rice paper, negative space", ["#f8f4e9", "#d9d2c3", "#1b1b1b", "#b23a48"], "ink"],
  ["gravure", "Gravure ancienne", "antique copperplate engraving, fine line hatching, sepia tones, 19th century book illustration", ["#efe1c6", "#c9a66b", "#5c4033", "#7a5c3e"], "engrave"],
  ["vitrail", "Vitrail", "stained glass window art, glowing colored glass, thick lead lines, cathedral light", ["#3a0ca3", "#f72585", "#ffd60a", "#4361ee"], "mosaic"],
  ["mosaique", "Mosaïque", "ancient roman mosaic, small ceramic tesserae, earthy palette, grout lines", ["#bc6c25", "#fefae0", "#606c38", "#283618"], "mosaic"],
  ["cyberpunk", "Cyberpunk néon", "cyberpunk city at night, neon signs, rain-slick streets, magenta and cyan glow, volumetric haze", ["#0b0033", "#ff00a0", "#00f0ff", "#120024"], "neon"],
  ["synthwave", "Synthwave 80s", "synthwave retro 1980s, neon grid horizon, chrome sunset, VHS glow", ["#2b0b3f", "#ff6ad5", "#ffd319", "#1a0633"], "retro"],
  ["steampunk", "Steampunk", "steampunk victorian world, brass gears, copper pipes, steam, sepia warm light", ["#3e2723", "#bf8b5e", "#ffcc80", "#4e342e"], "retro"],
  ["darkfantasy", "Dark fantasy", "dark fantasy art, ominous atmosphere, gothic ruins, moody fog, painterly detail", ["#0f0f1a", "#3c1642", "#c1121f", "#05050a"], "dark"],
  ["epique", "Fantasy épique", "epic high fantasy concept art, sweeping landscapes, heroic lighting, majestic scale", ["#1e3a8a", "#f59e0b", "#fde68a", "#14532d"], "paint"],
  ["scifiretro", "Science-fiction rétro", "retro-futurism 1950s sci-fi pulp illustration, rocket ships, chrome, optimistic colors", ["#219ebc", "#ffb703", "#fb8500", "#023047"], "retro"],
  ["gothique", "Horreur gothique", "gothic horror, candlelit darkness, victorian mansion, eerie shadows, desaturated palette", ["#0b090a", "#3d0e0e", "#a4161a", "#161a1d"], "dark"],
  ["contefees", "Conte de fées", "enchanted fairy tale illustration, magical sparkles, storybook castle, soft glow", ["#cdb4db", "#ffc8dd", "#ffd166", "#90be6d"], "pastel"],
  ["enfant", "Livre pour enfants", "children's picture book illustration, gouache and colored pencil, warm and friendly, rounded shapes", ["#ffd6a5", "#fdffb6", "#ff8fab", "#a0c4ff"], "water"],
  ["chibi", "Chibi kawaii", "chibi kawaii style, super deformed cute characters, big heads, pastel colors, sparkles", ["#ffc6ff", "#fdffb6", "#ff8fab", "#bdb2ff"], "pastel"],
  ["lowpoly", "Low poly", "low poly 3D art, faceted geometric shapes, flat shading, clean gradient sky", ["#5390d9", "#80ffdb", "#ff9f1c", "#2d6a4f"], "mosaic"],
  ["iso", "Diorama isométrique", "isometric 3D miniature diorama, tilt shift, cute detailed world, soft shadows", ["#a0c4ff", "#caffbf", "#ffadad", "#6a994e"], "3d"],
  ["vaporwave", "Vaporwave", "vaporwave aesthetic, pastel pink and teal, greek statues, 90s computer graphics, palm trees", ["#ff71ce", "#01cdfe", "#fffb96", "#b967ff"], "neon"],
  ["glitch", "Glitch art", "glitch art, RGB channel shift, datamosh, scanlines, digital corruption", ["#0a0a0a", "#00ff9c", "#ff0055", "#111111"], "glitch"],
  ["doubleexpo", "Double exposition", "double exposure photography, silhouette blended with landscape, dreamy and poetic", ["#e0e1dd", "#778da9", "#1b263b", "#415a77"], "photo"],
  ["polaroid", "Polaroid vintage", "vintage polaroid photo, faded colors, light leaks, soft vignette, 1970s", ["#e9d8a6", "#ee9b00", "#ca6702", "#94d2bd"], "retro"],
  ["argentique", "Argentique 35 mm", "35mm analog film photography, Kodak Portra tones, natural grain, candid framing", ["#f2cc8f", "#e07a5f", "#f4f1de", "#3d405b"], "photo"],
  ["docu", "Documentaire", "documentary style, handheld camera, natural light, authentic real-life moment", ["#606c38", "#dda15e", "#fefae0", "#283618"], "photo"],
  ["western", "Western", "spaghetti western, dusty desert, golden hour, wide landscape, sun-bleached colors", ["#e76f51", "#f4a261", "#ffe8d6", "#6b4226"], "retro"],
  ["bollywood", "Couleurs festives", "vibrant festive colors, ornate costumes, rich saturated hues, celebratory atmosphere, marigolds", ["#ff006e", "#ffbe0b", "#fb5607", "#8338ec"], "pastel"],
  ["afrofutur", "Afrofuturisme", "afrofuturism, bold patterns, gold ornaments, futuristic architecture, regal and vibrant", ["#14213d", "#fca311", "#e5e5e5", "#7b2cbf"], "neon"],
  ["artdeco", "Art déco", "art deco poster, geometric symmetry, gold and black, elegant 1920s glamour", ["#0d1b2a", "#c9a227", "#f6e7b0", "#1b263b"], "line"],
  ["ukiyoe", "Ukiyo-e", "ukiyo-e japanese woodblock print, flat colors, wave patterns, Edo period", ["#f1e3c8", "#5b8fb9", "#c0392b", "#2c3e50"], "engrave"],
  ["flat", "Flat design minimaliste", "minimalist flat vector illustration, simple geometric shapes, limited palette, clean", ["#83c5be", "#edf6f9", "#e29578", "#006d77"], "flat"],
  ["brutal", "Néo-brutalisme", "neo-brutalist graphic design, bold blocks of color, thick black borders, raw typography feel", ["#ffde59", "#ff66c4", "#5ce1e6", "#000000"], "flat"],
  ["lignecontinue", "Ligne continue", "single continuous line art drawing, minimal elegant contour on plain background", ["#fbf8f1", "#f1ece1", "#1f1f1f", "#d4a373"], "line"],
  ["ombres", "Ombres chinoises", "shadow puppet silhouette theater, black silhouettes against glowing orange backdrop", ["#ff9e00", "#ffdd00", "#000000", "#000000"], "dark"],
  ["luxe", "Noir et or luxe", "luxury black and gold aesthetic, elegant lighting, glossy reflections, premium editorial", ["#0a0a0a", "#2b2b2b", "#d4af37", "#000000"], "dark"],
  ["pastelreve", "Pastel rêveur", "dreamy pastel aesthetic, soft haze, cotton candy clouds, ethereal light", ["#ffd6ff", "#e7c6ff", "#c8b6ff", "#bbd0ff"], "pastel"],
  ["gouache", "Gouache", "gouache painting, matte opaque colors, visible brush texture, mid-century illustration", ["#2a9d8f", "#e9c46a", "#e76f51", "#264653"], "paint"],
  ["craie", "Craie sur tableau", "chalk drawing on blackboard, dusty chalk strokes, hand-drawn, educational feel", ["#1f3a2e", "#2d4a3e", "#f1f1f1", "#16291f"], "ink"],
  ["graffiti", "Graffiti street art", "graffiti street art mural, spray paint, drips, bold outlines, urban wall", ["#7209b7", "#f72585", "#4cc9f0", "#3f3f3f"], "comic"],
  ["aaa", "Jeu vidéo AAA", "AAA video game cinematic, unreal engine 5 render, ray tracing, epic hero shot", ["#03045e", "#0096c7", "#ffb703", "#1b263b"], "3d"],
  ["tiltshift", "Miniature tilt-shift", "tilt-shift miniature photography, toy-like world, shallow depth of field, bright colors", ["#90e0ef", "#caf0f8", "#ffb4a2", "#52b788"], "photo"],
  ["stopmotion", "Marionnettes stop-motion", "stop-motion puppet animation, felt and wood textures, handcrafted miniature set, warm practical lights", ["#6d597a", "#e56b6f", "#eaac8b", "#355070"], "clay"],
  ["briques", "Briques de jeu", "toy building bricks world, plastic studs, glossy bricks, playful miniature scene", ["#e63946", "#ffd60a", "#1d3557", "#2a9d8f"], "pixel"],
  ["holo", "Holographique", "holographic iridescent aesthetic, prismatic reflections, chrome and pearl, futuristic glow", ["#a2d2ff", "#ffc8dd", "#cdb4db", "#bde0fe"], "neon"],
  ["fresque", "Fresque murale", "large painted mural fresco, plaster texture, monumental figures, earthy pigments", ["#9c6644", "#e6ccb2", "#7f5539", "#b08968"], "paint"]
];
const STYLES = STYLES_BRUTS.map(([id, nom, prompt, pal, motif], i) => ({ id, nom, prompt, pal, motif, num: i + 1 }));

const FORMATS_COUV = [
  { id: "3:4", nom: "3:4", usage: "Couverture · Pinterest", w: 3, h: 4 },
  { id: "9:16", nom: "9:16", usage: "TikTok · Reels · Shorts", w: 9, h: 16 },
  { id: "16:9", nom: "16:9", usage: "Miniature YouTube", w: 16, h: 9 },
  { id: "1:1", nom: "1:1", usage: "Instagram", w: 1, h: 1 },
  { id: "4:5", nom: "4:5", usage: "Fil Instagram", w: 4, h: 5 }
];

const FORMATS = [
  { id: "9:16", nom: "Vertical 9:16", usage: "TikTok · Reels · Shorts", w: 9, h: 16 },
  { id: "16:9", nom: "Paysage 16:9", usage: "YouTube · TV", w: 16, h: 9 },
  { id: "1:1", nom: "Carré 1:1", usage: "Instagram · Facebook", w: 1, h: 1 },
  { id: "4:5", nom: "Portrait 4:5", usage: "Fil Instagram", w: 4, h: 5 },
  { id: "3:4", nom: "Portrait 3:4", usage: "Pinterest · couverture", w: 3, h: 4 },
  { id: "4:3", nom: "Classique 4:3", usage: "Rétro · présentation", w: 4, h: 3 },
  { id: "21:9", nom: "Cinéma 21:9", usage: "Bande-annonce · film", w: 21, h: 9 }
];

const RESOLUTIONS = [
  { id: "720p", nom: "HD 720p", court: 720, note: "Rapide, léger, idéal pour tester" },
  { id: "1080p", nom: "Full HD 1080p", court: 1080, note: "Le standard des réseaux sociaux" },
  { id: "1440p", nom: "2K 1440p", court: 1440, note: "Très net, fichiers plus lourds" },
  { id: "2160p", nom: "4K 2160p", court: 2160, note: "Qualité maximale, montage plus long" }
];

const DUREES_RAPIDES = [
  { s: 15, nom: "15 s" }, { s: 30, nom: "30 s" }, { s: 60, nom: "1 min" },
  { s: 90, nom: "1 min 30" }, { s: 180, nom: "3 min" }, { s: 300, nom: "5 min" }, { s: 600, nom: "10 min" }
];

const GENRES = ["Drame", "Romance", "Comédie", "Thriller", "Fantastique", "Science-fiction", "Horreur", "Aventure", "Mystère", "Conte", "Famille", "Action"];

const TRANSITIONS = [
  { id: "cut", nom: "Coupe franche" }, { id: "fade", nom: "Fondu enchaîné" }, { id: "fadeblack", nom: "Fondu au noir" },
  { id: "slide", nom: "Glissement" }, { id: "zoom", nom: "Zoom" }, { id: "flash", nom: "Flash blanc" },
  { id: "wipe", nom: "Volet" }, { id: "blur", nom: "Flou" }
];

/* Modèles de sous-titres */
const SOUS_TITRES = [
  { id: "tiktok", nom: "Réseaux gras", anim: "karaoke", police: "Montserrat", graisse: 900, taille: 7, couleur: "#FFFFFF", accent: "#FFD23F", contour: "#000000", fond: "", maj: true, mots: 3, pos: "milieu" },
  { id: "motamot", nom: "Mot à mot", anim: "mot", police: "Anton", graisse: 400, taille: 10, couleur: "#FFFFFF", accent: "#FF4D8D", contour: "#000000", fond: "", maj: true, mots: 1, pos: "milieu" },
  { id: "degrade", nom: "Dégradé", anim: "degrade", police: "Poppins", graisse: 800, taille: 7, couleur: "#FFD23F", accent: "#FF4D8D", contour: "#1a0a12", fond: "", maj: false, mots: 4, pos: "bas" },
  { id: "classique", nom: "Classique", anim: "phrase", police: "Inter", graisse: 600, taille: 4.6, couleur: "#FFFFFF", accent: "#FFFFFF", contour: "#000000", fond: "", maj: false, mots: 8, pos: "bas" },
  { id: "boite", nom: "Encadré", anim: "phrase", police: "Poppins", graisse: 700, taille: 5, couleur: "#FFFFFF", accent: "#FFFFFF", contour: "", fond: "#000000B3", maj: false, mots: 6, pos: "bas" },
  { id: "neon", nom: "Néon", anim: "neon", police: "Poppins", graisse: 800, taille: 7, couleur: "#FFFFFF", accent: "#00F0FF", contour: "", fond: "", maj: true, mots: 3, pos: "milieu" },
  { id: "cinema", nom: "Cinéma", anim: "phrase", police: "Playfair Display", graisse: 600, taille: 4.4, couleur: "#F6E7B0", accent: "#F6E7B0", contour: "#000000", fond: "", maj: false, mots: 9, pos: "bas", italique: true },
  { id: "machine", nom: "Machine à écrire", anim: "machine", police: "Courier Prime", graisse: 700, taille: 5, couleur: "#FFFFFF", accent: "#FFFFFF", contour: "#000000", fond: "#00000080", maj: false, mots: 7, pos: "bas" },
  { id: "pop", nom: "Pop rebond", anim: "pop", police: "Luckiest Guy", graisse: 400, taille: 8, couleur: "#FFFFFF", accent: "#3EE0B0", contour: "#000000", fond: "", maj: true, mots: 2, pos: "milieu" },
  { id: "surligne", nom: "Surligneur", anim: "surligne", police: "Montserrat", graisse: 800, taille: 6.4, couleur: "#FFFFFF", accent: "#7B2CBF", contour: "", fond: "", maj: false, mots: 4, pos: "bas" }
];

const ANIMATIONS_ST = [
  { id: "phrase", nom: "Phrase entière" }, { id: "mot", nom: "Mot à mot" }, { id: "karaoke", nom: "Karaoké" },
  { id: "degrade", nom: "Dégradé" }, { id: "neon", nom: "Néon" }, { id: "machine", nom: "Machine à écrire" },
  { id: "pop", nom: "Pop rebond" }, { id: "surligne", nom: "Surligneur" }
];

const POLICES = ["Montserrat", "Anton", "Poppins", "Inter", "Playfair Display", "Courier Prime", "Luckiest Guy", "Bebas Neue", "Caveat"];

const PALETTES_ST = [
  ["#FFFFFF", "#FFD23F"], ["#FFFFFF", "#FF4D8D"], ["#FFFFFF", "#3EE0B0"], ["#FFFFFF", "#00F0FF"],
  ["#FFD23F", "#FF4D8D"], ["#00F0FF", "#B967FF"], ["#F6E7B0", "#D4AF37"], ["#000000", "#FFD23F"],
  ["#FF7A59", "#FFD23F"], ["#A2D2FF", "#FFC8DD"]
];

const TEXTES_PRESETS = {
  fr: ["Précédemment…", "Le lendemain", "Quelques heures plus tard", "4 jours plus tard", "1 semaine plus tard", "1 mois plus tard", "1 an plus tard", "Pendant ce temps…", "À suivre…", "Fin"],
  en: ["Previously…", "The next day", "A few hours later", "4 days later", "1 week later", "1 month later", "1 year later", "Meanwhile…", "To be continued…", "The End"],
  de: ["Zuvor…", "Am nächsten Tag", "Ein paar Stunden später", "4 Tage später", "1 Woche später", "1 Monat später", "1 Jahr später", "Unterdessen…", "Fortsetzung folgt…", "Ende"],
  es: ["Anteriormente…", "Al día siguiente", "Unas horas después", "4 días después", "1 semana después", "1 mes después", "1 año después", "Mientras tanto…", "Continuará…", "Fin"],
  pt: ["Anteriormente…", "No dia seguinte", "Algumas horas depois", "4 dias depois", "1 semana depois", "1 mês depois", "1 ano depois", "Enquanto isso…", "Continua…", "Fim"]
};

const STYLES_TEXTE = [
  { id: "titre", nom: "Titre élégant" }, { id: "machine", nom: "Machine à écrire" },
  { id: "bandeau", nom: "Bandeau" }, { id: "neon", nom: "Néon" }
];

/* Moteurs IA. Grok n'est utilisé QUE pour le texte (jamais Grok Imagine). */
const MOTEURS_TEXTE = {
  claude: { nom: "Claude", sous: "Anthropic", modeles: ["claude-sonnet-4-5", "claude-opus-4-5", "claude-sonnet-4", "claude-3-7-sonnet"] },
  gpt: { nom: "ChatGPT", sous: "OpenAI", modeles: ["gpt-5.1", "gpt-5", "gpt-4.1", "gpt-4o"] },
  grok: { nom: "Grok", sous: "xAI · écrit le scénario", modeles: ["x-ai/grok-4", "grok-4", "x-ai/grok-3", "grok-3", "grok-beta"] }
};
const MODELES_IMAGE = [
  { id: "chatgpt-chrome", nom: "ChatGPT via Claude in Chrome (ton abonnement)", ref: false, chrome: true },
  { id: "gpt-image-1", nom: "ChatGPT Images (gpt-image-1)", ref: false },
  { id: "gemini-2.5-flash-image-preview", nom: "Gemini Image (garde les visages)", ref: true },
  { id: "dall-e-3", nom: "DALL·E 3", ref: false },
  { id: "black-forest-labs/FLUX.1-schnell", nom: "FLUX schnell (rapide)", ref: false }
];
const MODELES_VIDEO = [
  { id: "grok-chrome", nom: "Grok Bot via Claude in Chrome (puis Grok Imagine)", durees: [6, 10], chrome: true },
  { id: "sora-2", nom: "Sora 2 (ChatGPT)", durees: [4, 8, 12] },
  { id: "sora-2-pro", nom: "Sora 2 Pro (ChatGPT)", durees: [4, 8, 12] },
  { id: "local", nom: "Animation locale (sans IA, gratuite)", durees: [3, 4, 5, 6, 8, 10] }
];
/* Pas d'appel automatique (API) à Grok pour l'image et la vidéo : Grok Bot, puis Grok Imagine
   quand Grok Bot n'a plus de crédit, passent uniquement par Claude in Chrome (abonnement de l'utilisateur). */
const INTERDIT_MEDIA = /grok|imagine|x-ai|xai/i;

const ETAPES = [
  { id: "accueil", nom: "Bienvenue" },
  { id: "histoire", nom: "Histoire" },
  { id: "langue", nom: "Langue" },
  { id: "style", nom: "Style" },
  { id: "format", nom: "Format" },
  { id: "duree", nom: "Durée" },
  { id: "resolution", nom: "Résolution" },
  { id: "production", nom: "Production" },
  { id: "montage", nom: "Montage" },
  { id: "soustitres", nom: "Sous-titres" },
  { id: "titre", nom: "Titre" },
  { id: "couverture", nom: "Couverture" },
  { id: "export", nom: "Enregistrer" }
];
