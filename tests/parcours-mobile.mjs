// Test de bout en bout : un parcours complet sur un téléphone, bouton par bouton.
// Chaque étape doit afficher ce qu'on attend, sans erreur dans la page. À la fin, on mesure
// aussi la fluidité (requêtes par minute, mémoire) : si ça dérape, le test échoue.
//
// À lancer avec l'appli démarrée en mode démo :
//   ADSB_DEMO=1 AIS_DEMO=1 TRAINS_DEMO=1 PORT=3005 npm start
//   npm run test:parcours
// Variables : VIGIE_URL (défaut http://localhost:3005), CHROME (chemin de Chrome).
//
// Rien d'extérieur n'est chargé (fond de carte vide, sites extérieurs bloqués) : le test ne
// dépend d'aucun autre service. Les pannes de ces services doivent être bien supportées.
import { chromium, devices } from "playwright-core";

const URL_APPLI = process.env.VIGIE_URL || "http://localhost:3005";
const CHROME = process.env.CHROME || "/usr/bin/google-chrome";
const STYLE = { version: 8, sources: {}, layers: [{ id: "fond", type: "background", paint: { "background-color": "#dfe8f0" } }] };

const navigateur = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const contexte = await navigateur.newContext({
  ...devices["Pixel 7"], deviceScaleFactor: 1,
  geolocation: { latitude: 48.85, longitude: 2.35 }, permissions: ["geolocation"],
});
await contexte.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
await contexte.route(/tiles\.openfreemap\.org\/styles\//, (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(STYLE) }));
const page = await contexte.newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.message));
const requetes = [];
page.on("request", (r) => { if (r.url().includes("/api/")) requetes.push({ t: Date.now(), u: new URL(r.url()).pathname }); });

const bouton = (nom) => page.getByRole("button", { name: nom, exact: true }).first();
const texte = (t) => page.getByText(t).first();
const fermer = () => page.getByRole("button", { name: "Fermer" }).first().click();
const etapes = [];
let rate = "";

/** Une étape : son nom, et ce qu'elle fait (lève une erreur si quelque chose manque). */
async function etape(nom, faire) {
  if (rate) return;
  const debut = Date.now();
  const avant = erreurs.length;
  try {
    await faire();
    if (erreurs.length > avant) throw new Error("erreur dans la page : " + erreurs.slice(avant).join(" / "));
    etapes.push(`✓ ${nom} (${Date.now() - debut} ms)`);
  } catch (e) {
    const log = (e.message.match(/waiting for (.+)/) ?? [])[1] ?? "";
    rate = `${nom} : ${e.message.split("\n")[0]} ${log}`;
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE }).catch(() => {});
    etapes.push(`✗ ${rate}`);
  }
}

await etape("Ouverture de l'appli", async () => {
  const debut = Date.now();
  const avions = page.waitForResponse((r) => r.url().includes("/api/aircraft") && r.ok(), { timeout: 30_000 });
  await page.goto(URL_APPLI + "/");
  await avions;
  await bouton("Chercher").waitFor();
  console.log(`  premiers avions reçus après ${Date.now() - debut} ms`);
});
await etape("Les calques Avions, Bateaux et Trains se coupent et reviennent", async () => {
  for (const nom of ["Avions", "Bateaux", "Trains"]) {
    const b = bouton(nom);
    const avant = await b.getAttribute("class");
    await b.click();
    await page.waitForTimeout(300);
    if ((await b.getAttribute("class")) === avant) throw new Error(`le bouton ${nom} ne change pas`);
    await b.click();
  }
});
await etape("Recherche d'un vol (AFR1234)", async () => {
  await page.getByPlaceholder(/Vol, nom de bateau/).fill("AFR1234");
  await bouton("Chercher").click();
  await texte(/AFR1234/).waitFor({ timeout: 10_000 });
});
await etape("Fiche d'un avion (lien partagé)", async () => {
  await page.goto(`${URL_APPLI}/?avion=39856a&lat=48.95&lon=2.45`);
  await texte(/AFR1234|F-HBNA/).waitFor({ timeout: 20_000 });
});
await etape("Fiche d'un bateau (lien partagé)", async () => {
  await page.goto(`${URL_APPLI}/?bateau=227000001&lat=49.45&lon=0.05`);
  await texte(/BELLE ILE/).waitFor({ timeout: 20_000 });
});
await etape("Fiche d'un train (lien partagé)", async () => {
  await page.goto(`${URL_APPLI}/?train=demo-1&lat=49.006&lon=1.926`);
  await texte(/Vue cockpit/).waitFor({ timeout: 20_000 });
});
await etape("Retour à la carte", async () => {
  await page.goto(URL_APPLI + "/");
  await bouton("Autour de moi").waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1500);
});
await etape("Autour de moi : rayons, historique et stats", async () => {
  await bouton("Autour de moi").click();
  for (const r of ["10 km", "25 km", "50 km", "100 km"]) await bouton(r).click();
  for (const [n, attendu] of [["🕘 Historique", /Historique des alertes/], ["📊 Stats", /Stats|appareils/i]]) {
    if (!(await bouton(n).isVisible())) await bouton("Autour de moi").click();
    await bouton(n).click();
    await texte(attendu).waitFor({ timeout: 10_000 });
    await fermer();
  }
  if (await bouton("10 km").isVisible()) await fermer();
});
await etape("Stats : un onglet par type de véhicule", async () => {
  if (!(await bouton("📊 Stats").isVisible())) await bouton("Autour de moi").click();
  await bouton("📊 Stats").click();
  for (const [onglet, attendu] of [[/Bateaux/, /bateaux passés/], [/Trains/, /trains passés/], [/Bus, trams/, /bus, trams et métros passés/], [/Satellites/, /passages|Satellites|indisponibles|Calcul/], [/Avions/, /avions passés/]]) {
    await page.getByRole("tab", { name: onglet }).click();
    await texte(attendu).waitFor({ timeout: 10_000 });
  }
  await fermer();
  if (await bouton("10 km").isVisible()) await fermer();
});
await etape("Filtres détaillés", async () => {
  await bouton("🔎 Filtres").click();
  await texte(/Type d.appareil/).waitFor();
  await bouton("Tout afficher").click();
  await fermer();
});
await etape("Météo (radar indisponible : message clair, pas de plantage)", async () => {
  await bouton("🌧 Météo").click();
  await page.waitForTimeout(1500);
  await bouton("🌧 Météo").click();
});
await etape("Mode Ciel", async () => {
  await bouton("🔭 Ciel").click();
  await texte(/Ce que je vois/).waitFor();
  for (const n of ["✈ Avions", "🛰 Stations", "🪐 Lune et planètes"]) await bouton(n).click();
  await fermer();
});
await etape("Outils : Spotter, replay, plus chargés, survols", async () => {
  for (const n of ["Carnet Spotter", "Replay 24 h", "Les plus chargés", "Survols et bruit"]) {
    await bouton("🧰 Outils").click();
    await page.getByText(n).first().click();
    await page.waitForTimeout(800);
    const f = page.getByRole("button", { name: "Fermer" }).first();
    if (await f.count()) await f.click();
  }
});
await etape("Espace : Terre 3D, satellites, lancements, météo spatiale", async () => {
  await bouton("🪐 Espace").click();
  await page.locator("canvas[data-engine^='three']").waitFor({ timeout: 20_000 });
  for (const n of [/Satellites/, /Lancements/, /Météo spatiale/, /Passages/]) {
    await page.getByRole("button", { name: n }).first().click();
    await page.waitForTimeout(800);
  }
  await page.getByText("← Carte").first().click();
  await bouton("🪐 Espace").waitFor();
});
await etape("Paramètres : économie de batterie et état des sources", async () => {
  await page.getByRole("button", { name: /^Paramètres/ }).first().click();
  await page.getByLabel(/Toujours/).check();
  await texte(/Économie de batterie \(active\)/).waitFor({ timeout: 5_000 });
  const sources = page.getByRole("button", { name: /sources/i }).first();
  if (await sources.count()) {
    await sources.click();
    await texte(/Avions \(adsb/).waitFor({ timeout: 10_000 });
  }
  await fermer();
});
await etape("Vue 3D puis retour", async () => {
  await bouton("3D").click();
  await bouton("2D").waitFor({ timeout: 5_000 }); // le bouton propose alors de revenir en 2D
  await page.waitForTimeout(2000);
  await bouton("2D").click();
  await bouton("3D").waitFor({ timeout: 5_000 });
  await page.waitForTimeout(1000);
});

// Sobriété : 40 s sans toucher, sans économie de batterie (le cas le plus gourmand).
let bilan = "";
await etape("Sobriété : requêtes et mémoire en 40 s (sans économie de batterie)", async () => {
  await page.evaluate(() => localStorage.setItem("vigie-economie", JSON.stringify("non")));
  // Page vide d'abord : sinon une réponse de l'ancienne page pouvait lancer la mesure trop tôt,
  // et les appels de l'ouverture étaient comptés en plus.
  await page.goto("about:blank");
  const avions = page.waitForResponse((r) => r.url().includes("/api/aircraft"), { timeout: 30_000 });
  await page.goto(URL_APPLI + "/");
  await avions;
  const cdp = await contexte.newCDPSession(page);
  await cdp.send("Performance.enable");
  const tas = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "JSHeapUsedSize").value / 1e6;
  const debut = Date.now(), tas0 = await tas();
  await page.waitForTimeout(40_000);
  const faites = requetes.filter((r) => r.t >= debut);
  const parRoute = faites.reduce((a, r) => { a[r.u] = (a[r.u] ?? 0) + 1; return a; }, {});
  const tas1 = await tas();
  bilan = `${faites.length} requêtes en 40 s (${Object.entries(parRoute).map(([u, n]) => `${u} ×${n}`).join(", ")}), mémoire ${tas0.toFixed(1)} → ${tas1.toFixed(1)} Mo`;
  // Au plus un tour toutes les 5 s pour les avions, et les bateaux pas à chaque tour.
  if ((parRoute["/api/aircraft"] ?? 0) > 9) throw new Error("trop d'appels aux avions : " + bilan);
  if ((parRoute["/api/vessels"] ?? 0) > 4) throw new Error("trop d'appels aux bateaux : " + bilan);
  if (tas1 > tas0 + 25) throw new Error("la mémoire grimpe : " + bilan);
});

await navigateur.close();
console.log(etapes.join("\n"));
if (bilan) console.log("Sobriété :", bilan);
if (rate) {
  console.error("ÉCHEC :", rate);
  process.exit(1);
}
console.log(`OK : ${etapes.length} étapes du parcours mobile, sans erreur.`);
