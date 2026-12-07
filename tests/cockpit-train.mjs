// Test de bout en bout : ouvre le cockpit d'un train et vérifie que la vue devant le
// pare-brise est dégagée (ni mur de gare, ni arbres sur les rails), que les rails sont
// dessinés sous le train et que la caméra reste au-dessus du relief, sans erreur.
//
// À lancer avec l'appli démarrée en mode démo :
//   ADSB_DEMO=1 AIS_DEMO=1 TRAINS_DEMO=1 PORT=3005 npm start
//   npm run test:cockpit
// Variables : VIGIE_URL (défaut http://localhost:3005), CHROME (chemin de Chrome),
// CAPTURE (fichier .png où garder les captures d'écran), GRILLE=1 (écran en lettres dans le journal),
// ECART (m entre la position estimée et la voie, 100 par défaut), ECONOMIE=1 (économie de batterie).
//
// Les vraies tuiles de la carte ne sont pas utilisées : on fabrique de fausses tuiles avec une
// voie à côté de la position estimée du train, une halle de gare posée SUR la voie, 60 m devant, des maisons le long de la voie et une
// forêt traversée par la voie. (geojson-vt et vt-pbf viennent avec maplibre-gl.)
// Le relief est faux lui aussi : un plateau à 180 m avec une colline devant, à droite. Si la
// caméra restait au niveau de la mer, elle serait sous le sol et ne verrait plus le ciel.
import { deflateSync } from "node:zlib";
import { chromium, devices } from "playwright-core";
import { GeoJSONVT } from "@maplibre/geojson-vt";
import { fromGeojsonVt } from "@maplibre/vt-pbf";

const URL_APPLI = process.env.VIGIE_URL || "http://localhost:3005";
const CHROME = process.env.CHROME || "/usr/bin/google-chrome";
// Le train de démonstration « demo-1 » (lib/exemple-trains.ts) : position et cap fixes.
const CENTRE = [1.9261319686757468, 49.006250966891336];
const CAP = 288.74;
// Comme sur le terrain, la position estimée (d'après les horaires) n'est pas tout à fait sur les
// rails : la vraie voie passe ECART m à gauche. La caméra doit s'y accrocher.
const ECART = Number(process.env.ECART ?? 100);

const M = 111_320;
/** Point à `avant` m devant et `cote` m à droite du centre, dans la direction du cap. */
function decale(avant, cote) {
  const a = (CAP * Math.PI) / 180, mLon = M * Math.cos((CENTRE[1] * Math.PI) / 180);
  const est = avant * Math.sin(a) + cote * Math.cos(a), nord = avant * Math.cos(a) - cote * Math.sin(a);
  return [CENTRE[0] + est / mLon, CENTRE[1] + nord / M];
}
/** Pareil, mais `cote` est compté depuis la vraie voie. */
const depuisVoie = (avant, cote) => decale(avant, cote - ECART);
const VOIE = Array.from({ length: 41 }, (_, i) => depuisVoie(-10_000 + i * 500, 0));
const rect = (a0, a1, c0, c1) => [[depuisVoie(a0, c0), depuisVoie(a1, c0), depuisVoie(a1, c1), depuisVoie(a0, c1), depuisVoie(a0, c0)]];
const polygone = (proprietes, coordonnees) => ({ type: "Feature", properties: proprietes, geometry: { type: "Polygon", coordinates: coordonnees } });

const batiments = [polygone({ render_height: 16 }, rect(60, 360, -30, 30))];
for (let a = 400; a <= 1500; a += 40) for (const c of [-60, -35, 35, 60]) batiments.push(polygone({ render_height: 8 + ((a + c) % 3) * 6 }, rect(a, a + 14, c - 7, c + 7)));
const couches = {
  building: batiments,
  landcover: [polygone({ class: "wood" }, rect(-300, 1400, -500, 500))],
  transportation: [{ type: "Feature", properties: { class: "rail" }, geometry: { type: "LineString", coordinates: VOIE } }],
};
const index = Object.fromEntries(Object.entries(couches).map(([nom, features]) => [nom,
  new GeoJSONVT({ type: "FeatureCollection", features }, { maxZoom: 14, indexMaxZoom: 4, extent: 4096, buffer: 64, tolerance: 1 })]));
const style = {
  version: 8, glyphs: "https://glyphes.local/{fontstack}/{range}.pbf",
  sources: { openmaptiles: { type: "vector", tiles: ["https://tuiles.local/{z}/{x}/{y}.pbf"], maxzoom: 14 } },
  layers: [
    { id: "fond", type: "background", paint: { "background-color": "#dfe8f0" } },
    { id: "bois", type: "fill", source: "openmaptiles", "source-layer": "landcover", paint: { "fill-color": "#8fb07a" } },
    { id: "rails", type: "line", source: "openmaptiles", "source-layer": "transportation", paint: { "line-color": "#555", "line-width": 2 } },
  ],
};

// --- Faux relief (tuiles « terrarium » : hauteur = R × 256 + V + B / 256 − 32768) ---
/** Hauteur du faux terrain (m) : plateau à 180 m, colline de +200 m à 3 km devant, 300 m à droite. */
function relief(lon, lat) {
  const a = (CAP * Math.PI) / 180, mLon = M * Math.cos((CENTRE[1] * Math.PI) / 180);
  const est = (lon - CENTRE[0]) * mLon, nord = (lat - CENTRE[1]) * M;
  const avant = est * Math.sin(a) + nord * Math.cos(a), cote = est * Math.cos(a) - nord * Math.sin(a);
  return 180 + 200 * Math.exp(-((avant - 3000) ** 2 + (cote - 300) ** 2) / (2 * 250 ** 2));
}
const TABLE_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (octets) => {
  let c = 0xffffffff;
  for (const o of octets) c = TABLE_CRC[(c ^ o) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function morceauPng(type, donnees) {
  const entete = Buffer.alloc(8);
  entete.writeUInt32BE(donnees.length, 0);
  entete.write(type, 4, "ascii");
  const fin = Buffer.alloc(4);
  fin.writeUInt32BE(crc32(Buffer.concat([entete.subarray(4), donnees])), 0);
  return Buffer.concat([entete, donnees, fin]);
}
/** Image PNG 256 × 256 (RVB) d'une tuile de faux relief. */
function tuileRelief(z, x, y) {
  const n = 2 ** z, ligne = 256 * 3 + 1, brut = Buffer.alloc(ligne * 256);
  for (let py = 0; py < 256; py++) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (py + 0.5) / 256)) / n))) * 180) / Math.PI;
    for (let px = 0; px < 256; px++) {
      const lon = ((x + (px + 0.5) / 256) / n) * 360 - 180;
      const v = relief(lon, lat) + 32768, i = py * ligne + 1 + px * 3;
      brut[i] = Math.floor(v / 256);
      brut[i + 1] = Math.floor(v) % 256;
      brut[i + 2] = Math.floor((v % 1) * 256);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(256, 0);
  ihdr.writeUInt32BE(256, 4);
  ihdr[8] = 8; // 8 bits par couleur
  ihdr[9] = 2; // RVB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), morceauPng("IHDR", ihdr), morceauPng("IDAT", deflateSync(brut)), morceauPng("IEND", Buffer.alloc(0))]);
}
const tuilesRelief = new Map();
let demandesRelief = 0;

/** Fausse photo aérienne (IGN) : un champ vert rayé, assez différent du ballast et du ciel. */
function photoChamp() {
  const ligne = 256 * 3 + 1, brut = Buffer.alloc(ligne * 256);
  for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
    const i = py * ligne + 1 + px * 3, raie = Math.floor((px + py) / 16) % 2;
    brut[i] = raie ? 96 : 120; brut[i + 1] = raie ? 138 : 160; brut[i + 2] = raie ? 70 : 88;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(256, 0);
  ihdr.writeUInt32BE(256, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), morceauPng("IHDR", ihdr), morceauPng("IDAT", deflateSync(brut)), morceauPng("IEND", Buffer.alloc(0))]);
}
const PHOTO = photoChamp();
let demandesPhotos = 0;

const navigateur = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
// Écran de téléphone, mais 1 pixel par point : le Chrome sans carte graphique de la CI dessine
// la 3D bien plus vite (avec les 2,6 pixels par point du Pixel 7, il lui fallait 15 s).
const contexte = await navigateur.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 1 });
// Rien d'extérieur (images satellite, avions en direct…) : le test ne dépend d'aucun autre site,
// et la page reste légère pour le Chrome sans carte graphique de la CI.
await contexte.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
await contexte.route(/tiles\.openfreemap\.org\/styles\//, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(style) }));
await contexte.route(/glyphes\.local/, (r) => r.fulfill({ status: 200, contentType: "application/x-protobuf", body: Buffer.alloc(0) }));
await contexte.route(/tuiles\.local/, (r) => {
  const [z, x, y] = new URL(r.request().url()).pathname.replace(".pbf", "").split("/").slice(1).map(Number);
  const tuile = {};
  for (const [nom, idx] of Object.entries(index)) { const t = idx.getTile(z, x, y); if (t) tuile[nom] = t; }
  r.fulfill({ status: 200, contentType: "application/x-protobuf", body: Buffer.from(fromGeojsonVt(tuile, { version: 2, extent: 4096 })) });
});

await contexte.route(/elevation-tiles-prod\/terrarium\/\d+\/\d+\/\d+\.png/, (r) => {
  const [z, x, y] = new URL(r.request().url()).pathname.replace(".png", "").split("/").slice(-3).map(Number);
  const cle = `${z}/${x}/${y}`;
  if (!tuilesRelief.has(cle)) tuilesRelief.set(cle, tuileRelief(z, x, y));
  demandesRelief++;
  r.fulfill({ status: 200, contentType: "image/png", body: tuilesRelief.get(cle) });
});

// Photos aériennes IGN (data.geopf.fr) : en mode détaillé, elles doivent être demandées.
await contexte.route(/data\.geopf\.fr\/wmts/, (r) => {
  demandesPhotos++;
  r.fulfill({ status: 200, contentType: "image/png", body: PHOTO });
});

// ECONOMIE=1 : même test en économie de batterie (moins de détails).
if (process.env.ECONOMIE) await contexte.addInitScript(() => localStorage.setItem("vigie-economie", JSON.stringify("oui")));
const page = await contexte.newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.message));
let rate = "";
try {
  await page.goto(`${URL_APPLI}/?train=demo-1&lat=${CENTRE[1]}&lon=${CENTRE[0]}`);
  await page.getByText(/Vue cockpit/).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(3000); // la carte finit d'aller jusqu'au train
  await page.getByText(/Vue cockpit/).first().dispatchEvent("click");
  await page.getByText(/cockpit simulé/).first().waitFor({ timeout: 10_000 });
  // Part de ciel bleu au milieu de l'écran, au-dessus de l'horizon : un mur ou un arbre devant
  // le pare-brise la fait chuter, et une caméra restée sous le relief ne voit plus le ciel.
  // Part de voie (ballast, traverses, rails) en bas au milieu de la vue : les rails sont dessinés
  // sous le train, à leur vraie taille (une caméra trop haute ne verrait qu'un fil).
  // On laisse à la caméra jusqu'à 40 s pour se mettre en place.
  const mesurer = async () => {
    const image = await page.screenshot({ path: process.env.CAPTURE || undefined });
    return page.evaluate(async (donnees) => {
      const img = new Image();
      img.src = "data:image/png;base64," + donnees;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const part = (x, y, l, h, test) => {
        const px = g.getImageData(Math.round(img.width * x), Math.round(img.height * y), Math.round(img.width * l), Math.round(img.height * h)).data;
        let n = 0;
        for (let i = 0; i < px.length; i += 4) if (test(px[i], px[i + 1], px[i + 2])) n++;
        return n / (px.length / 4);
      };
      const ciel = part(0.35, 0.08, 0.3, 0.22, (r, v, b) => b > 180 && b > r + 40 && b > v + 10);
      // Ballast et traverses (gris-brun : rouge ≥ vert ≥ bleu), pas l'herbe, ni le blanc du brouillard.
      const voie = part(0.42, 0.54, 0.16, 0.06, (r, v, b) => r >= v && v >= b && r - b >= 12 && r > 50 && r < 200);
      // Écartement des rails : sur une ligne de l'écran, tous les points sont à la même distance.
      // On mesure la distance entre les deux rails et la largeur du ballast autour d'eux : en
      // vrai, 1,507 m (1,435 m + un rail) pour 4,6 m de ballast, soit environ 0,33, bien centré.
      const estRail = (r, v, b) => r > 180 && Math.abs(r - b) < 30 && Math.abs(r - v) < 20 && !(b > r + 40);
      const estBallast = (r, v, b) => r >= v && v >= b && r - b >= 12 && r > 50 && r < 200;
      // Bords lissés (anticrénelage) : entre un rail et le ballast, des gris intermédiaires.
      const estVoie = (r, v, b) => estRail(r, v, b) || estBallast(r, v, b) || (Math.abs(r - v) < 20 && Math.abs(v - b) < 25 && r > 60 && r < 235);
      const rapports = [];
      for (let y = Math.round(img.height * 0.4); y < img.height * 0.6; y += 3) {
        const ligne = g.getImageData(0, y, img.width, 1).data;
        const sorte = (x) => (estRail(ligne[x * 4], ligne[x * 4 + 1], ligne[x * 4 + 2]) ? "R" : estVoie(ligne[x * 4], ligne[x * 4 + 1], ligne[x * 4 + 2]) ? "L" : ".");
        const milieu = Math.round(img.width / 2);
        let a = milieu, b = milieu;
        if (sorte(milieu) === ".") continue;
        while (a > 0 && sorte(a - 1) !== ".") a--;
        while (b < img.width - 1 && sorte(b + 1) !== ".") b++;
        if (a <= 2 || b >= img.width - 3 || b - a < 20) continue; // ballast pas entièrement visible
        const rails = [];
        for (let x = a; x <= b; x++) if (sorte(x) === "R" && (x === a || sorte(x - 1) !== "R")) { let f = x; while (f < b && sorte(f + 1) === "R") f++; rails.push((x + f) / 2); }
        if (rails.length < 2) continue;
        const [gauche, droite] = [rails[0], rails.at(-1)];
        rapports.push({ rapport: (droite - gauche) / (b - a), decentrage: Math.abs((gauche + droite) / 2 - (a + b) / 2) / (b - a) });
      }
      rapports.sort((p, q) => p.rapport - q.rapport);
      const ecartement = rapports.length ? rapports[Math.floor(rapports.length / 2)] : null;
      // Petite image de l'écran en lettres (C = ciel, V = vert, M = mur gris, B = blanc, . = autre), pour le journal.
      const lignes = [];
      for (let y = 0; y < 16; y++) {
        let l = "";
        for (let x = 0; x < 12; x++) {
          const [r, v, b] = g.getImageData(Math.round(((x + 0.5) / 12) * img.width), Math.round(((y + 0.5) / 16) * img.height * 0.62), 1, 1).data;
          l += b > 180 && b > r + 40 ? "C" : v > r + 15 && v > b ? "V" : Math.abs(r - v) < 20 && Math.abs(v - b) < 25 && r > 200 ? "B" : Math.abs(r - v) < 25 && Math.abs(v - b) < 30 && r > 70 ? "M" : ".";
        }
        lignes.push(l);
      }
      return { ciel, voie, ecartement, grille: lignes.join("\n") };
    }, image.toString("base64")).then((m) => { if (process.env.GRILLE) console.log(m.grille + "\n"); return m; });
  };
  const debut = Date.now();
  const suivi = [];
  const bon = (m) => m.ciel >= 0.6 && m.voie >= 0.4;
  await page.waitForTimeout(3000);
  let m = await mesurer();
  suivi.push(`${Math.round((Date.now() - debut) / 1000)} s : ciel ${Math.round(m.ciel * 100)} %, voie ${Math.round(m.voie * 100)} %`);
  while (!bon(m) && Date.now() - debut < 40_000) {
    await page.waitForTimeout(1500);
    m = await mesurer();
    suivi.push(`${Math.round((Date.now() - debut) / 1000)} s : ciel ${Math.round(m.ciel * 100)} %, voie ${Math.round(m.voie * 100)} %`);
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE.replace(".png", `-${suivi.length}.png`) });
  }
  console.log("Suivi :", suivi.join(" ; "));
  console.log(`Ciel visible devant le train : ${Math.round(m.ciel * 100)} %, voie sous le train : ${Math.round(m.voie * 100)} % (après ${Math.round((Date.now() - debut) / 1000)} s)`);
  console.log(`Tuiles de relief servies : ${demandesRelief}, photos aériennes : ${demandesPhotos}`);
  // Fluidité et coût : images par seconde et temps de calcul du navigateur sur 5 s
  // (le Chrome de la CI n'a pas de carte graphique : comparer seulement d'un lancement à l'autre).
  const cdp = await contexte.newCDPSession(page);
  await cdp.send("Performance.enable");
  const temps = async () => (await cdp.send("Performance.getMetrics")).metrics.find((x) => x.name === "TaskDuration").value;
  const t0 = await temps();
  const ips = await page.evaluate(() => new Promise((ok) => { let n = 0; const d = performance.now(); const f = () => { n++; if (performance.now() - d < 5000) requestAnimationFrame(f); else ok(n / 5); }; requestAnimationFrame(f); }));
  console.log(`Fluidité : ${Math.round(ips)} images/s affichées, calcul ${Math.round(((await temps()) - t0) / 5 * 100)} % du temps`);
  const e = m.ecartement;
  console.log(e ? `Écartement des rails / largeur du ballast : ${e.rapport.toFixed(2)} (vrai : 0,33), décentrage ${e.decentrage.toFixed(2)}` : "Écartement des rails : non mesuré");
  if (m.ciel < 0.6) rate = "la vue devant le train est bouchée (ou la caméra est sous le relief)";
  else if (m.voie < 0.4) rate = "les rails ne sont pas dessinés sous le train";
  else if (!demandesRelief) rate = "le relief n'a pas été chargé";
  else if (!demandesPhotos && !process.env.ECONOMIE) rate = "les photos aériennes IGN n'ont pas été demandées";
  else if (!e || e.rapport < 0.26 || e.rapport > 0.4 || e.decentrage > 0.1) rate = "les rails ne sont pas à l'écartement réel (ou pas centrés sur la voie)";
} catch (e) {
  rate = e.message.split("\n")[0];
  if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE }).catch(() => {});
}
if (rate) console.log("Texte de la page :", (await page.locator("body").innerText().catch(() => "")).slice(0, 300).replace(/\n/g, " | "));
if (erreurs.length) rate ||= "erreurs dans la page : " + erreurs.join(" / ");
await navigateur.close();
if (rate) {
  console.error("ÉCHEC :", rate);
  process.exit(1);
}
console.log("OK : le cockpit du train s'ouvre, la vue est dégagée, les rails et le relief sont là.");
