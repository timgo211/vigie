// Test de bout en bout : ouvre le cockpit d'un bus dans Paris et vérifie la vue en ville
// (problèmes vus par Tim le 07/12 avec les bus 3 et 38) :
//  - les immeubles qui bordent la rue sont visibles de près (avant, seuls ceux au loin restaient) ;
//  - le fond de carte n'est plus dessiné sur le sol : ni routes, ni voies en tunnel (des « rails »
//    sous le bus), ni noms de rues couchés au sol ;
//  - pas de rails dessinés sous un bus.
//
// À lancer avec l'appli démarrée en mode démo (même serveur que tests/cockpit-train.mjs) :
//   ADSB_DEMO=1 AIS_DEMO=1 TRAINS_DEMO=1 PORT=3005 npm start
//   npm run test:cockpit-bus
// Variables : VIGIE_URL, CHROME, CAPTURE (fichier .png), ECONOMIE=1 (économie de batterie).
//
// Fausses tuiles : une rue le long du trajet du bus de démonstration « demo-bus »
// (lib/exemple-trains.ts), bordée d'immeubles de 18 m à 9 m de l'axe, une route rouge vif et
// une voie ferrée en tunnel sous la rue (comme le RER B sous le boulevard Saint-Michel).
import { chromium, devices } from "playwright-core";
import { GeoJSONVT } from "@maplibre/geojson-vt";
import { fromGeojsonVt } from "@maplibre/vt-pbf";

const URL_APPLI = process.env.VIGIE_URL || "http://localhost:3005";
const CHROME = process.env.CHROME || "/usr/bin/google-chrome";
// Trajet du bus de démonstration (lib/exemple-trains.ts).
const TRACE = [[2.3383, 48.8396], [2.3417, 48.8487], [2.3451, 48.8578]];
const M = 111_320;
const mLon = M * Math.cos((48.85 * Math.PI) / 180);

/** Point à `avant` m le long du trajet (depuis son début) et `cote` m à droite. */
function surLaRue(avant, cote) {
  let reste = avant;
  for (let i = 0; i + 1 < TRACE.length; i++) {
    const [a, b] = [TRACE[i], TRACE[i + 1]];
    const dx = (b[0] - a[0]) * mLon, dy = (b[1] - a[1]) * M, l = Math.hypot(dx, dy);
    if (reste <= l || i === TRACE.length - 2) {
      const ux = dx / l, uy = dy / l;
      const x = ux * reste + uy * cote, y = uy * reste - ux * cote;
      return [a[0] + x / mLon, a[1] + y / M];
    }
    reste -= l;
  }
}
const polygone = (proprietes, anneau) => ({ type: "Feature", properties: proprietes, geometry: { type: "Polygon", coordinates: [anneau] } });
const ligne = (proprietes, points) => ({ type: "Feature", properties: proprietes, geometry: { type: "LineString", coordinates: points } });

// Immeubles des deux côtés de la rue, de 9 à 24 m de l'axe, par blocs de 30 m.
const batiments = [];
for (let a = 0; a < 2100; a += 36) {
  for (const [c0, c1] of [[9, 24], [-24, -9]]) {
    batiments.push(polygone({ render_height: 18 }, [surLaRue(a, c0), surLaRue(a + 30, c0), surLaRue(a + 30, c1), surLaRue(a, c1), surLaRue(a, c0)]));
  }
}
const axe = Array.from({ length: 43 }, (_, i) => surLaRue(i * 50, 0));
const couches = {
  building: batiments,
  transportation: [ligne({ class: "primary" }, axe), ligne({ class: "rail", brunnel: "tunnel" }, axe)],
  transportation_name: [ligne({ name: "Boulevard Saint-Michel" }, axe)],
};
const index = Object.fromEntries(Object.entries(couches).map(([nom, features]) => [nom,
  new GeoJSONVT({ type: "FeatureCollection", features }, { maxZoom: 14, indexMaxZoom: 4, extent: 4096, buffer: 64, tolerance: 1 })]));
const style = {
  version: 8, glyphs: "https://glyphes.local/{fontstack}/{range}.pbf",
  sources: { openmaptiles: { type: "vector", tiles: ["https://tuiles.local/{z}/{x}/{y}.pbf"], maxzoom: 14 } },
  layers: [
    { id: "fond", type: "background", paint: { "background-color": "#dfe8f0" } },
    // Le fond de carte, en couleurs voyantes : il ne doit plus se voir dans la cabine.
    { id: "batiments-plats", type: "fill", source: "openmaptiles", "source-layer": "building", paint: { "fill-color": "#000000" } },
    { id: "routes", type: "line", source: "openmaptiles", "source-layer": "transportation", filter: ["==", ["get", "class"], "primary"], paint: { "line-color": "#ff0000", "line-width": 30 } },
    { id: "tunnels", type: "line", source: "openmaptiles", "source-layer": "transportation", filter: ["==", ["get", "class"], "rail"], paint: { "line-color": "#ff00ff", "line-width": 12 } },
    { id: "noms-rues", type: "symbol", source: "openmaptiles", "source-layer": "transportation_name", layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"] } },
  ],
};

const navigateur = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const contexte = await navigateur.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 1 });
await contexte.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
await contexte.route(/tiles\.openfreemap\.org\/styles\//, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(style) }));
await contexte.route(/glyphes\.local/, (r) => r.fulfill({ status: 200, contentType: "application/x-protobuf", body: Buffer.alloc(0) }));
await contexte.route(/tuiles\.local/, (r) => {
  const [z, x, y] = new URL(r.request().url()).pathname.replace(".pbf", "").split("/").slice(1).map(Number);
  const tuile = {};
  for (const [nom, idx] of Object.entries(index)) { const t = idx.getTile(z, x, y); if (t) tuile[nom] = t; }
  r.fulfill({ status: 200, contentType: "application/x-protobuf", body: Buffer.from(fromGeojsonVt(tuile, { version: 2, extent: 4096 })) });
});
if (process.env.ECONOMIE) await contexte.addInitScript(() => localStorage.setItem("vigie-economie", JSON.stringify("oui")));

const page = await contexte.newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.message));
let rate = "";
try {
  const [lon, lat] = surLaRue(570, 0);
  await page.goto(`${URL_APPLI}/?train=demo-bus&lat=${lat}&lon=${lon}`);
  // Les bus ne sont montrés qu'avec le filtre « Bus, tram, métro » et de près (zoom 11 au moins).
  await page.getByRole("button", { name: /Bus, tram, métro/ }).first().click({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  const carte = page.locator("canvas.maplibregl-canvas").first();
  const boite = await carte.boundingBox();
  await page.mouse.move(boite.x + boite.width / 2, boite.y + boite.height / 2);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -500); await page.waitForTimeout(250); }
  // La fiche du bus peut être repliée : on la déplie.
  const cockpit = page.getByText(/Vue cockpit/).first();
  await cockpit.waitFor({ timeout: 8000 }).catch(() => page.getByText(/Détails/).first().click({ timeout: 20_000 }));
  await cockpit.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(2000);
  await page.getByText(/Vue cockpit/).first().dispatchEvent("click");
  await page.getByText(/cockpit simulé/).first().waitFor({ timeout: 10_000 });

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
      // La vue 3D occupe le haut de l'écran (jusqu'à 62 % environ).
      const part = (x, y, l, h, test) => {
        const px = g.getImageData(Math.round(img.width * x), Math.round(img.height * 0.62 * y), Math.round(img.width * l), Math.round(img.height * 0.62 * h)).data;
        let n = 0;
        for (let i = 0; i < px.length; i += 4) if (test(px[i], px[i + 1], px[i + 2])) n++;
        return n / (px.length / 4);
      };
      const estCiel = (r, v, b) => b > 150 && b > r + 30 && b > v + 5;
      // Côtés de la vue, au-dessus de l'horizon : des immeubles proches (pas du ciel).
      const cotes = Math.min(part(0.02, 0.2, 0.16, 0.25, (r, v, b) => !estCiel(r, v, b)), part(0.82, 0.2, 0.16, 0.25, (r, v, b) => !estCiel(r, v, b)));
      // Au milieu, en haut : le ciel au bout de la rue (les immeubles ne bouchent pas la vue).
      const ciel = part(0.4, 0.05, 0.2, 0.15, estCiel);
      // Sol : rouge vif (route), magenta (voie en tunnel), noir (bâtiments à plat) du fond de carte.
      const fond = part(0.1, 0.6, 0.8, 0.38, (r, v, b) => (r > 200 && v < 60) || (r < 12 && v < 12 && b < 12));
      return { cotes, ciel, fond };
    }, image.toString("base64"));
  };
  const debut = Date.now();
  const bon = (m) => (process.env.ECONOMIE || m.cotes >= 0.6) && m.ciel >= 0.4 && m.fond <= 0.02;
  await page.waitForTimeout(3000);
  let m = await mesurer();
  const suivi = [];
  const noter = () => suivi.push(`${Math.round((Date.now() - debut) / 1000)} s : immeubles sur les côtés ${Math.round(m.cotes * 100)} %, ciel ${Math.round(m.ciel * 100)} %, fond de carte au sol ${Math.round(m.fond * 100)} %`);
  noter();
  while (!bon(m) && Date.now() - debut < 40_000) {
    await page.waitForTimeout(1500);
    m = await mesurer();
    noter();
  }
  console.log("Suivi :", suivi.join(" ; "));
  const economie = !!process.env.ECONOMIE;
  // En économie de batterie, pas de bâtiments en cabine (règle de Tim) : on ne les vérifie pas.
  if (!economie && m.cotes < 0.6) rate = "les immeubles qui bordent la rue ne sont pas visibles de près";
  else if (m.ciel < 0.4) rate = "la vue au bout de la rue est bouchée";
  else if (m.fond > 0.02) rate = "le fond de carte (routes, voies en tunnel, bâtiments à plat) est dessiné sur le sol";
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
console.log("OK : le cockpit du bus s'ouvre, les immeubles de la rue sont là et le fond de carte ne couvre plus le sol.");
