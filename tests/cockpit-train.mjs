// Test de bout en bout : ouvre le cockpit d'un train et vérifie que la vue devant le
// pare-brise est dégagée (ni mur de gare, ni arbres sur les rails), sans erreur.
//
// À lancer avec l'appli démarrée en mode démo :
//   ADSB_DEMO=1 AIS_DEMO=1 TRAINS_DEMO=1 PORT=3005 npm start
//   npm run test:cockpit
// Variables : VIGIE_URL (défaut http://localhost:3005), CHROME (chemin de Chrome),
// CAPTURE (fichier .png où garder les captures d'écran), GRILLE=1 (écran en lettres dans le journal).
//
// Les vraies tuiles de la carte ne sont pas utilisées : on fabrique de fausses tuiles avec une
// halle de gare posée SUR la voie, 60 m devant le train, des maisons le long de la voie et une
// forêt traversée par la voie. (geojson-vt et vt-pbf viennent avec maplibre-gl.)
import { chromium, devices } from "playwright-core";
import { GeoJSONVT } from "@maplibre/geojson-vt";
import { fromGeojsonVt } from "@maplibre/vt-pbf";

const URL_APPLI = process.env.VIGIE_URL || "http://localhost:3005";
const CHROME = process.env.CHROME || "/usr/bin/google-chrome";
// Le train de démonstration « demo-1 » (lib/exemple-trains.ts) : position et cap fixes.
const CENTRE = [1.9261319686757468, 49.006250966891336];
const CAP = 288.74;
const VOIE = [[2.325, 48.876], [2.0, 48.99], [1.5, 49.1], [1.094, 49.449]];

const M = 111_320;
/** Point à `avant` m devant et `cote` m à droite du centre, dans la direction du cap. */
function decale(avant, cote) {
  const a = (CAP * Math.PI) / 180, mLon = M * Math.cos((CENTRE[1] * Math.PI) / 180);
  const est = avant * Math.sin(a) + cote * Math.cos(a), nord = avant * Math.cos(a) - cote * Math.sin(a);
  return [CENTRE[0] + est / mLon, CENTRE[1] + nord / M];
}
const rect = (a0, a1, c0, c1) => [[decale(a0, c0), decale(a1, c0), decale(a1, c1), decale(a0, c1), decale(a0, c0)]];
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
  // le pare-brise la fait chuter. On laisse à la caméra jusqu'à 25 s pour se mettre en place.
  const mesurerCiel = async () => {
    const image = await page.screenshot({ path: process.env.CAPTURE || undefined });
    return page.evaluate(async (donnees) => {
      const img = new Image();
      img.src = "data:image/png;base64," + donnees;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const x0 = Math.round(img.width * 0.35), y0 = Math.round(img.height * 0.08);
      const px = g.getImageData(x0, y0, Math.round(img.width * 0.3), Math.round(img.height * 0.22)).data;
      let bleu = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i + 2] > 180 && px[i + 2] > px[i] + 40 && px[i + 2] > px[i + 1] + 10) bleu++;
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
      return { part: bleu / (px.length / 4), grille: lignes.join("\n") };
    }, image.toString("base64")).then((m) => { if (process.env.GRILLE) console.log(m.grille + "\n"); return m.part; });
  };
  const debut = Date.now();
  const suivi = [];
  await page.waitForTimeout(3000);
  let ciel = await mesurerCiel();
  suivi.push(`${Math.round((Date.now() - debut) / 1000)} s : ${Math.round(ciel * 100)} %`);
  while (ciel < 0.6 && Date.now() - debut < 40_000) {
    await page.waitForTimeout(1500);
    ciel = await mesurerCiel();
    suivi.push(`${Math.round((Date.now() - debut) / 1000)} s : ${Math.round(ciel * 100)} %`);
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE.replace(".png", `-${suivi.length}.png`) });
  }
  console.log("Suivi :", suivi.join(", "));
  console.log(`Ciel visible devant le train : ${Math.round(ciel * 100)} % (après ${Math.round((Date.now() - debut) / 1000)} s)`);
  if (ciel < 0.6) rate = "la vue devant le train est bouchée";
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
console.log("OK : le cockpit du train s'ouvre et la vue est dégagée.");
