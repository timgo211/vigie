// Prépare les données des satellites pour la vue « Espace ».
// Lancé par GitHub Actions toutes les 6 heures (.github/workflows/espace.yml).
//
// Pour chaque groupe : les éléments orbitaux (GP, format JSON) et la fiche
// d'identité du catalogue (SATCAT : pays/propriétaire, date et lieu de lancement,
// type d'objet), fusionnés dans un fichier satellites-<groupe>.json.
// Règles de CelesTrak : au plus un téléchargement par groupe toutes les 2 heures,
// et on s'arrête dès qu'il répond autre chose que 200.
//
// Utilisation : node scripts/donnees-espace.mjs <dossier de sortie>
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const GROUPES = ["stations", "visual", "gnss", "weather", "science", "resource", "geo", "starlink", "oneweb"];
/** Seuls champs utiles au calcul (satellite.js) : fichiers plus légers (Starlink = 9 000 satellites). */
const CHAMPS = ["OBJECT_NAME", "NORAD_CAT_ID", "EPOCH", "MEAN_MOTION", "ECCENTRICITY", "INCLINATION", "RA_OF_ASC_NODE",
  "ARG_OF_PERICENTER", "MEAN_ANOMALY", "BSTAR", "MEAN_MOTION_DOT", "MEAN_MOTION_DDOT"];
const ENTETES = { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)", "Accept-Encoding": "gzip, br" };

async function lireJson(url) {
  const r = await fetch(url, { headers: ENTETES, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${url} → ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

const sortie = process.argv[2] ?? "donnees-espace";
await mkdir(sortie, { recursive: true });
const bilan = { date: new Date().toISOString(), groupes: {} };
for (const groupe of GROUPES) {
  const elements = await lireJson(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${groupe}&FORMAT=json`);
  if (!Array.isArray(elements)) throw new Error(`${groupe} : réponse inattendue`);
  // La fiche d'identité est un bonus : si elle manque, on garde les orbites.
  let fiches = [];
  try { fiches = await lireJson(`https://celestrak.org/satcat/records.php?GROUP=${groupe}&FORMAT=json`); }
  catch (e) { console.warn(`SATCAT ${groupe} :`, e.message); }
  const parNumero = new Map((Array.isArray(fiches) ? fiches : []).map((f) => [Number(f.NORAD_CAT_ID), f]));
  const fusion = elements.map((e) => {
    const f = parNumero.get(Number(e.NORAD_CAT_ID));
    const court = Object.fromEntries(CHAMPS.map((c) => [c, e[c]]));
    return f ? { ...court, OWNER: f.OWNER, OBJECT_TYPE: f.OBJECT_TYPE, LAUNCH_DATE: f.LAUNCH_DATE, LAUNCH_SITE: f.LAUNCH_SITE } : court;
  });
  await writeFile(join(sortie, `satellites-${groupe}.json`), JSON.stringify(fusion));
  bilan.groupes[groupe] = { satellites: fusion.length, fiches: parNumero.size };
  console.log(groupe, bilan.groupes[groupe]);
}
await writeFile(join(sortie, "bilan.json"), JSON.stringify(bilan, null, 1));
