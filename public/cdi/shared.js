const shapes = {
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  pulse: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
  book: '<path d="M12 6C9 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2Zm0 0v15"/>',
  scan: '<path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M7 9v6m3-6v6m4-6v6m3-6v6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  login: '<path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M4 12h11m-4-4 4 4-4 4"/>',
  logout: '<path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5m0-8h10m-4-4 4 4-4 4"/>',
  users: '<path d="M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-3.8M16 4a4 4 0 0 1 0 8"/><circle cx="9.5" cy="8" r="4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 20v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  wide: '<path d="M3 5h18v14H3zM9 22h6m-3-3v3M8 10h8m-8 4h8"/>',
  fullscreen: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
  settings: '<path d="M4 7h4m4 0h8M4 17h9m4 0h3"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  download: '<path d="M12 4v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  print: '<path d="M7 8V4h10v4M7 17H3v-7h18v7h-4M7 14h10v6H7zm10-3h1"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="m13 6 5 5M5 19l4-1 11-11-4-4L5 14z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7"/>',
  chart: '<path d="M4 19h16M6 15v-3m4 3V8m4 7V5m4 10V9"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  previous: '<path d="m15 6-6 6 6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  warning: '<path d="M12 3 2 20h20L12 3zm0 6v5m0 3h.01"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3z"/><path d="m9 12 2 2 4-4"/>',
};
export const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
const escapes = { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" };
export const e = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => escapes[char]);
export const fullName = (row) => `${e(row.first_name)} ${e(row.last_name)}`;
const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour:"2-digit", minute:"2-digit", timeZone:"Europe/Paris" });
const dayFormat = new Intl.DateTimeFormat("fr-FR", { day:"2-digit", month:"2-digit", year:"numeric", timeZone:"Europe/Paris" });
const isoFormat = new Intl.DateTimeFormat("en-CA", { year:"numeric", month:"2-digit", day:"2-digit", timeZone:"Europe/Paris" });
export const time = (value) => timeFormat.format(value);
export const day = (value) => dayFormat.format(new Date(typeof value === "string" ? value + "T12:00:00Z" : value));
export const today = () => isoFormat.format(new Date());
export const notice = (message, tone = "", symbol) => `<div class="notice ${tone}">${icon(symbol ?? (tone === "error" ? "warning" : tone === "success" ? "check" : "info"))}<div>${e(message)}</div></div>`;
const wordmark = new URL("./ticecdi-logo.webp", import.meta.url);
const mark = new URL("./ticecdi-icon.webp", import.meta.url);
export function brand(square=false,hero=false) {
  if(square) return `<img class="tice-brand-icon" src="${mark}" width="256" height="256" alt="TiceCDI">`;
  return `<picture class="${hero?"tice-hero-logo":"tice-wordmark"}">
    ${hero?"":`<source media="(max-width: 560px)" srcset="${mark}">`}
    <img src="${wordmark}" width="1200" height="376" alt="${hero?"TiceCDI — Une application de TiceConnect":"TiceCDI"}"></picture>`;
}

// Thème clair ou sombre : choix mémorisé sur ce navigateur, sinon réglage du système.
const themeKey = "ticecdi-theme";
const systemDark = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
function storedTheme() { try { return localStorage.getItem(themeKey); } catch { return null; } }
export function currentTheme() {
  const stored = storedTheme();
  // Thème clair par défaut ; le thème sombre s’active seulement sur demande (mémorisé par navigateur).
  return stored === "dark" ? "dark" : "light";
}
const themeControl = (theme) => icon(theme === "dark" ? "sun" : "moon") + `<span class="sr-label">${theme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"}</span>`;
function applyTheme() {
  if (!globalThis.document) return;
  const theme = currentTheme();
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0d1020" : "#000091");
  for (const control of document.querySelectorAll("[data-theme-toggle]")) {
    control.innerHTML = themeControl(theme);
    control.title = theme === "dark" ? "Thème clair" : "Thème sombre";
  }
}
export function themeButton() {
  const theme = currentTheme();
  return `<button type="button" class="theme-toggle" data-theme-toggle title="${theme === "dark" ? "Thème clair" : "Thème sombre"}">${themeControl(theme)}</button>`;
}
export function toggleTheme() {
  try { localStorage.setItem(themeKey, currentTheme() === "dark" ? "light" : "dark"); } catch { /* navigateur sans stockage */ }
  applyTheme();
}
applyTheme();
systemDark?.addEventListener?.("change", applyTheme);
globalThis.document?.addEventListener("click", (event) => { if (event.target.closest?.("[data-theme-toggle]")) toggleTheme(); });
export const refreshThemeControls = applyTheme;

const phpEntry = globalThis.document?.querySelector('meta[name="cdi-entry"]')?.content;

export function urlFor(path) {
  if (!phpEntry) return path;
  const url = new URL(path, location.origin);
  url.searchParams.set("route", url.pathname);
  return phpEntry + "?" + url.searchParams.toString() + url.hash;
}

export function routePath() {
  return phpEntry ? new URLSearchParams(location.search).get("route") || "/" : location.pathname;
}

// Lien de borne permanent : clé lue dans l'adresse de la borne (?cle=… ou #cle=…) et envoyée à chaque appel de la borne.
export function kioskKey() {
  const hash = new URLSearchParams(location.hash.slice(1)).get("cle");
  const key = new URLSearchParams(location.search).get("cle") || hash || "";
  return /^[a-f0-9]{64}$/.test(key) ? key : "";
}

export async function api(path, method = "GET", data, options = {}) {
  const sendsBody = data !== undefined;
  const linkKey = path.startsWith("/borne/") ? kioskKey() : "";
  const headers = { ...(sendsBody ? { "Content-Type": "application/json" } : {}), ...(options.background ? { "X-CDI-Background": "1" } : {}),
    ...(linkKey ? { "X-CDI-Borne": linkKey } : {}) };
  const response = await fetch(urlFor("/api" + path), {
    method,
    credentials: "same-origin",
    headers,
    ...(sendsBody ? { body: JSON.stringify(data) } : {}),
  });
  let result;
  try { result = await response.json(); }
  catch { throw new Error("Le serveur a renvoyé une réponse inattendue."); }
  if (!response.ok) {
    const error = new Error(result.error || "L’action a échoué.");
    error.status = response.status;
    throw error;
  }
  return result;
}

export function csvRows(text) {
  const source = text.replace(/^\uFEFF/, "");
  let inQuote = false;
  let firstLine = "";
  for (const char of source) {
    if (char === '"') inQuote = !inQuote;
    if (!inQuote && (char === "\n" || char === "\r")) break;
    if (!inQuote) firstLine += char;
  }
  const separator = [";", ",", "\t"].sort((a,b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const grid = [];
  let row = [], cell = "";
  inQuote = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"' && inQuote && source[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"' && (inQuote || !cell.trim())) inQuote = !inQuote;
    else if (!inQuote && char === separator) { row.push(cell.trim()); cell = ""; }
    else if (!inQuote && (char === "\n" || char === "\r")) {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell.trim());
      grid.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (inQuote) throw new Error("Un champ entre guillemets est incomplet dans le fichier.");
  row.push(cell.trim());
  grid.push(row);
  // Formats reconnus : modèle TiceCDI, exports Pronote (colonne « Élève » NOM Prénom acceptée) et SIECLE / ONDE en CSV.
  const simplify = (col) => col.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases = {
    last:["nom", "nomdefamille", "nomdusage", "nomusage", "nomeleve", "nomdeleve", "last", "lastname"],
    first:["prenom", "prenoms", "prenom1", "premierprenom", "prenomeleve", "prenomdeleve", "first", "firstname"],
    full:["eleve", "eleves", "nomprenom", "nometprenom", "nomprenomeleve", "identite"],
    group:["classe", "classes", "fullclass", "classname", "division", "divisions", "classedivision", "codedivision", "codestructure", "libelleclasse"],
    reference:["id", "identifiantinterne", "identifiant", "identifiantexterne", "numeroeleve", "externalid", "eleveid", "numerointerne", "idinterne"],
  };
  const headerAt = grid.slice(0, 6).findIndex((row) => {
    const names = row.map(simplify);
    return names.some((name) => aliases.group.includes(name))
      && (names.some((name) => aliases.full.includes(name)) || (names.some((name) => aliases.last.includes(name)) && names.some((name) => aliases.first.includes(name))));
  });
  if (headerAt < 0) throw new Error("Le fichier doit contenir les colonnes Nom, Prénom et Classe (ou Élève et Classe) dans ses premières lignes.");
  const headers = grid.splice(0, headerAt + 1).at(-1).map(simplify);
  const index = (names) => headers.findIndex((name) => names.includes(name));
  const last = index(aliases.last), first = index(aliases.first), full = index(aliases.full), group = index(aliases.group), reference = index(aliases.reference);
  const body = grid.filter((fields) => fields.some(Boolean));
  if (body.some((fields) => fields.length !== headers.length && fields.length !== headers.length - 1)) throw new Error("Certaines lignes n’ont pas le même nombre de colonnes que l’en-tête.");
  const pronote = last < 0 || first < 0;
  const rows = body.map((fields) => {
    let lastName = fields[last] ?? "", firstName = fields[first] ?? "";
    if (pronote) {
      // « DUPONT-MARTIN Jean-Luc » : les mots en capitales forment le nom.
      const words = (fields[full] ?? "").trim().split(/\s+/);
      const split = words.findIndex((word) => word !== word.toLocaleUpperCase("fr") || !/\p{L}/u.test(word));
      lastName = words.slice(0, split < 0 ? words.length : Math.max(split, 1)).join(" ");
      firstName = split < 0 ? "" : words.slice(Math.max(split, 1)).join(" ");
    }
    return { last_name:lastName, first_name:firstName, class_name:(fields[group] ?? "").split(/[,;]/)[0].trim(), external_id:fields[reference] ?? "" };
  });
  Object.defineProperty(rows, "format", { value:pronote ? "Pronote (colonne Élève)" : headers.includes("division") || headers.includes("codestructure") ? "SIECLE / ONDE (CSV)" : "CSV" });
  return rows;
}

// Export SIECLE « ElevesSansAdresses.xml » (ou ElevesAvecAdresses) : nom, prénom, division et identifiant SIECLE.
export function siecleRows(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("Le fichier XML est illisible.");
  const text = (node, name) => node.getElementsByTagName(name)[0]?.textContent.trim() ?? "";
  const divisions = new Map();
  for (const block of doc.getElementsByTagName("STRUCTURES_ELEVE")) {
    for (const structure of block.getElementsByTagName("STRUCTURE")) {
      if (text(structure, "TYPE_STRUCTURE") === "D") divisions.set(block.getAttribute("ELEVE_ID"), text(structure, "CODE_STRUCTURE"));
    }
  }
  const pupils = [...doc.getElementsByTagName("ELEVE")].filter((node) => node.getAttribute("ELEVE_ID"));
  if (!pupils.length) throw new Error("Aucun élève trouvé : utilisez l’export SIECLE « ElevesSansAdresses.xml ».");
  const rows = pupils.filter((node) => !text(node, "DATE_SORTIE") && divisions.has(node.getAttribute("ELEVE_ID"))).map((node) => ({
    last_name:text(node, "NOM_DE_FAMILLE") || text(node, "NOM"), first_name:text(node, "PRENOM"),
    class_name:divisions.get(node.getAttribute("ELEVE_ID")), external_id:"SIECLE-" + node.getAttribute("ELEVE_ID"),
  }));
  Object.defineProperty(rows, "format", { value:"SIECLE (XML)" });
  return rows;
}

// Code d’une carte CDI tel qu’il arrive d’une douchette. Une douchette réglée en clavier QWERTY sur un poste AZERTY
// tape « & é " ' ( - è _ ç à » au lieu des chiffres et « Q » au lieu de « A » ; le verrouillage majuscule inverse la casse ;
// certaines ajoutent un préfixe (identifiant AIM « ]C0 ») ou des espaces. Retourne « CDI » + 10 caractères hexadécimaux, ou null.
const azertyDigits = { "&":"1", "é":"2", "É":"2", "\"":"3", "'":"4", "(":"5", "-":"6", "§":"6", "è":"7", "È":"7", "_":"8", "!":"8", "ç":"9", "Ç":"9", "à":"0", "À":"0" };
export function cardCode(value) {
  const text = [...String(value ?? "").normalize("NFC").replace(/\s+/g, "")].map((char) => azertyDigits[char] ?? char).join("").toUpperCase();
  const at = text.indexOf("CDI");
  if (at < 0) return null;
  const body = text.slice(at + 3, at + 13).replace(/Q/g, "A");
  return /^[0-9A-F]{10}$/.test(body) ? "CDI" + body : null;
}

const codePatterns = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");
export function renderBarcode(value) {
  const values = [...value].map((char) => char.charCodeAt(0) - 32);
  const checksum = values.reduce((total, code, i) => total + code * (i + 1), 104) % 103;
  let x = 10;
  let bars = "";
  for (const symbol of [104, ...values, checksum, 106]) {
    [...codePatterns[symbol]].forEach((digit, i) => {
      const width = Number(digit);
      if (i % 2 === 0) bars += `<rect x="${x}" width="${width}" height="39"/>`;
      x += width;
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} 39" preserveAspectRatio="none" fill="#000" shape-rendering="crispEdges" aria-hidden="true">${bars}</svg>`;
}

// Écran de chargement : invisible pendant les 300 premières millisecondes (rien ne clignote si la page arrive vite).
export const loader = (text = "Chargement…") =>
  `<div class="page-loader" role="status" aria-live="polite"><span class="loader-ring" aria-hidden="true"></span><span>${text}</span></div>`;

// Couleurs de la borne : couleurs simples et journées de campagne (une campagne reprend la palette de sa couleur).
// Les identifiants sont aussi listés dans cdi/display.mjs et php/app/devices.php (vérifié par le smoke test).
export const BORNE_PALETTES = [["bleu","Bleu"],["rose","Rose"],["rouge","Rouge"],["vert","Vert"],["jaune","Jaune"],["or","Or"],
  ["orange","Orange"],["violet","Violet"],["turquoise","Turquoise"],["arc-en-ciel","Arc-en-ciel"]];
// [identifiant, nom affiché sur la borne, période, palette] — dans l’ordre de l’année scolaire.
export const BORNE_CAMPAIGNS = [
  ["septembre-en-or","Septembre en or","Septembre · cancers pédiatriques","or"],
  ["alzheimer","Journée mondiale Alzheimer","21 septembre","violet"],
  ["sante-mentale","Journée de la santé mentale","10 octobre","vert"],
  ["octobre-rose","Octobre rose","Octobre · cancer du sein","rose"],
  ["harcelement","Non au harcèlement","Début novembre","vert"],
  ["novembre-bleu","Novembre bleu","Novembre · santé des hommes","bleu"],
  ["diabete","Journée mondiale du diabète","14 novembre","bleu"],
  ["orange-day","Orange Day","25 novembre · violences faites aux femmes","orange"],
  ["sida","Journée mondiale de lutte contre le sida","1er décembre","rouge"],
  ["handicap","Journée des personnes handicapées","3 décembre","violet"],
  ["pieces-jaunes","Pièces jaunes","Janvier · février","jaune"],
  ["droits-femmes","Journée des droits des femmes","8 mars","violet"],
  ["mars-bleu","Mars bleu","Mars · cancer colorectal","bleu"],
  ["eau","Journée mondiale de l’eau","22 mars","turquoise"],
  ["sidaction","Sidaction","Printemps","rouge"],
  ["autisme","Journée de l’autisme","2 avril","bleu"],
  ["parcours-coeur","Parcours du cœur","Printemps","rouge"],
  ["terre","Jour de la Terre","22 avril","vert"],
  ["homophobie","Contre l’homophobie et la transphobie","17 mai","arc-en-ciel"],
  ["oceans","Journée des océans","8 juin","turquoise"],
  ["don-du-sang","Journée du don de sang","14 juin","rouge"],
];
export const BORNE_COLORS = [...BORNE_PALETTES.map(([id]) => id), ...BORNE_CAMPAIGNS.map(([id]) => id)];
// Palette et nom de campagne d’un réglage `color` (couleur inconnue : bleu).
export function borneColor(id) {
  const campaign = BORNE_CAMPAIGNS.find(([key]) => key === id);
  if (campaign) return { palette:campaign[3], campaign:campaign[1] };
  return { palette:BORNE_PALETTES.some(([key]) => key === id) ? id : "bleu", campaign:"" };
}
