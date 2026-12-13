// Fabrique les listes d'aéroports et de ports affichées sur la carte.
//
//   node scripts/donnees-lieux.mjs <dossier des fichiers téléchargés>
//
// Fichiers à mettre dans ce dossier (données ouvertes, gratuites) :
// - airports.csv et runways.csv d'OurAirports (domaine public) :
//   https://github.com/davidmegginson/ourairports-data
// - code-list.csv de l'UN/LOCODE (Nations unies, licence ODC-PDDL) :
//   https://github.com/datasets/un-locode
//
// Résultat : public/donnees/aeroports.json et public/donnees/ports.json.
// Ensuite, lancer scripts/ports-eau.py pour retirer les « ports » qui ne sont pas au bord de l'eau.
// Le format compact (des listes plutôt que des objets) est décrit dans lib/lieux.ts.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dossier = process.argv[2];
if (!dossier) throw new Error("Indique le dossier qui contient les fichiers CSV.");

/** Lit un CSV simple (guillemets doubles) en liste d'objets. */
function lireCSV(fichier) {
  const texte = readFileSync(join(dossier, fichier), "utf8");
  const lignes = [];
  let champ = "", ligne = [], guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') guillemets = false;
      else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === ",") { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = "";
    } else champ += c;
  }
  if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  const [entete, ...reste] = lignes;
  return reste.filter((l) => l.length > 1).map((l) => Object.fromEntries(entete.map((nom, i) => [nom, l[i] ?? ""])));
}

const arrondi = (n, chiffres) => Number(Number(n).toFixed(chiffres));

// --- Aéroports : grands et moyens, plus les petits qui ont des vols réguliers.
const pistes = new Map();
for (const p of lireCSV("runways.csv")) {
  if (p.closed === "1") continue;
  const ids = [p.le_ident, p.he_ident].filter(Boolean).join("/");
  const longueur = p.length_ft ? Math.round(Number(p.length_ft) * 0.3048) : 0;
  if (!pistes.has(p.airport_ref)) pistes.set(p.airport_ref, []);
  pistes.get(p.airport_ref).push([ids, longueur, p.surface || ""]);
}
const TYPES = { large_airport: "G", medium_airport: "M", small_airport: "P" };
const aeroports = [];
for (const a of lireCSV("airports.csv")) {
  const type = TYPES[a.type];
  if (!type) continue;
  if (type === "P" && !(a.scheduled_service === "yes" && a.iata_code)) continue;
  aeroports.push([
    a.icao_code || a.ident, a.iata_code, a.name, arrondi(a.latitude_deg, 4), arrondi(a.longitude_deg, 4),
    a.elevation_ft ? Number(a.elevation_ft) : null, type, a.iso_country, a.municipality,
    a.scheduled_service === "yes" ? 1 : 0, a.wikipedia_link, a.home_link,
    (pistes.get(a.id) ?? []).sort((x, y) => y[1] - x[1]),
  ]);
}

// --- Ports : lieux UN/LOCODE dont la fonction 1 = "port", avec coordonnées.
/** "4230N 00131E" → [42.5, 1.5167] */
function coordonnees(texte) {
  const m = /^(\d{2})(\d{2})([NS])\s+(\d{3})(\d{2})([EW])$/.exec(texte.trim());
  if (!m) return null;
  const lat = (Number(m[1]) + Number(m[2]) / 60) * (m[3] === "S" ? -1 : 1);
  const lon = (Number(m[4]) + Number(m[5]) / 60) * (m[6] === "W" ? -1 : 1);
  return [arrondi(lat, 4), arrondi(lon, 4)];
}
const ports = [];
for (const p of lireCSV("code-list.csv")) {
  if (!p.Function.startsWith("1") || p.Change === "X") continue;
  const c = coordonnees(p.Coordinates);
  if (!c) continue;
  ports.push([`${p.Country}${p.Location}`, p.Name, c[0], c[1], p.Country, p.Subdivision, p.Function]);
}

writeFileSync("public/donnees/aeroports.json", JSON.stringify(aeroports));
writeFileSync("public/donnees/ports.json", JSON.stringify(ports));
console.log(`${aeroports.length} aéroports, ${ports.length} ports.`);
