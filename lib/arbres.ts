// Arbres en 3D pour la vue cockpit et la vue 3D : on « plante » des arbres dans les
// forêts (serrés) et dans les prés (épars), autour de la caméra seulement.
// Ce fichier ne contient que les calculs (testable sans carte).

/** Un polygone de végétation lu dans les tuiles : sa classe et ses anneaux [longitude, latitude]. */
export type Vegetation = { classe: string; anneaux: [number, number][][] };

/** Un arbre : position, hauteur (m), rayon de la couronne (m), conifère ou feuillu, teinte (0 à 2). */
export type Arbre = { longitude: number; latitude: number; hauteur: number; rayon: number; conifere: boolean; teinte: number };

/** Réglages selon le niveau de détail (économie de batterie ou non). */
export type DetailArbres = { rayonM: number; max: number; espacementForetM: number };
export const DETAIL_ARBRES: Record<"econome" | "detaille", DetailArbres> = {
  econome: { rayonM: 700, max: 180, espacementForetM: 45 },
  detaille: { rayonM: 1500, max: 900, espacementForetM: 28 },
};

/** Densité selon le type de végétation : écart entre arbres (en multiple de l'espacement forêt) et chance d'y planter. */
const DENSITE: Record<string, { facteur: number; chance: number }> = {
  wood: { facteur: 1, chance: 0.9 },
  forest: { facteur: 1, chance: 0.9 },
  scrub: { facteur: 2, chance: 0.5 },
  grass: { facteur: 4, chance: 0.18 },
  park: { facteur: 3, chance: 0.4 },
  farmland: { facteur: 6, chance: 0.08 },
};

const M_PAR_DEGRE = 111_320;

/** Les classes de végétation où l'on plante : on ne lit que celles-là dans les tuiles. */
export const CLASSES_VEGETATION = Object.keys(DENSITE);
/** Les voies où l'on ne plante pas (classes de la couche « transportation » des tuiles OpenMapTiles). */
export const CLASSES_VOIES = ["rail", "transit", "motorway", "trunk", "primary", "secondary", "tertiary", "minor"];

/** Une tuile de carte (niveau de zoom z, colonne x, ligne y). */
export type Tuile = { z: number; x: number; y: number };

/** La tuile touche-t-elle le carré de `rayonM` mètres autour du centre ? */
export function tuileProche(t: Tuile, centre: { latitude: number; longitude: number }, rayonM: number): boolean {
  const n = 2 ** t.z;
  const lon0 = (t.x / n) * 360 - 180, lon1 = ((t.x + 1) / n) * 360 - 180;
  const lat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  const lat1 = lat(t.y), lat0 = lat(t.y + 1);
  const dLat = rayonM / M_PAR_DEGRE;
  const dLon = rayonM / (M_PAR_DEGRE * Math.cos((centre.latitude * Math.PI) / 180));
  return centre.longitude + dLon >= lon0 && centre.longitude - dLon <= lon1 && centre.latitude + dLat >= lat0 && centre.latitude - dLat <= lat1;
}

/**
 * Ne garde que les éléments des tuiles proches, et seulement des plus détaillées.
 * Quand la caméra regarde l'horizon (cockpit), la carte charge des dizaines de tuiles
 * lointaines : lire leurs formes bloquait le téléphone. Ici, on trie AVANT de lire les formes.
 */
export function garderTuilesProches<T extends { tile?: Tuile }>(elements: T[], centre: { latitude: number; longitude: number }, rayonM: number): T[] {
  const proches = elements.filter((e) => !e.tile || tuileProche(e.tile, centre, rayonM));
  const zMax = proches.reduce((m, e) => Math.max(m, e.tile?.z ?? -1), -1);
  return proches.filter((e) => !e.tile || e.tile.z === zMax);
}

/** Petit hasard stable : le même endroit donne toujours le même arbre (pas de clignotement). */
export function hasard(x: number, y: number, graine = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(graine, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Le point est-il dans le polygone (règle pair-impair, trous compris) ? */
export function dansPolygone(lon: number, lat: number, anneaux: [number, number][][]): boolean {
  let dedans = false;
  for (const anneau of anneaux) {
    for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
      const [xi, yi] = anneau[i], [xj, yj] = anneau[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
    }
  }
  return dedans;
}

/** Au-delà de ce nombre de sommets, on allège le contour (un sommet sur n) : le calcul reste rapide. */
const SOMMETS_MAX = 400;
/** Pas d'arbre à moins de cette distance d'une voie ferrée ou d'une route (en mètres). */
export const MARGE_VOIE_M = 9;

function alleger(anneau: [number, number][]): [number, number][] {
  if (anneau.length <= SOMMETS_MAX) return anneau;
  const pas = Math.ceil(anneau.length / SOMMETS_MAX);
  const r = anneau.filter((_, k) => k % pas === 0);
  r.push(anneau[0]);
  return r;
}

/**
 * Plante les arbres autour du centre. La grille est accrochée à la Terre (pas à la caméra) :
 * en se déplaçant, les arbres déjà plantés restent à la même place.
 * Pour rester rapide sur téléphone : on trie d'abord les emplacements par distance, puis on ne
 * vérifie « dans la forêt ? » que jusqu'à avoir assez d'arbres, dans un temps limité (`budgetMs`).
 * `voies` : lignes (voies ferrées, routes) où il ne faut pas planter.
 */
export function planterArbres(
  vegetation: Vegetation[],
  centre: { latitude: number; longitude: number },
  detail: DetailArbres,
  voies: [number, number][][] = [],
  budgetMs = Infinity,
  horloge: () => number = () => performance.now(),
): Arbre[] {
  const debut = horloge();
  const mLon = M_PAR_DEGRE * Math.cos((centre.latitude * Math.PI) / 180);
  // Pour la grille, une latitude arrondie au degré : elle ne bouge pas quand la caméra avance.
  const mLonGrille = M_PAR_DEGRE * Math.cos((Math.round(centre.latitude) * Math.PI) / 180);
  const r = detail.rayonM;
  // En mètres autour du centre (x vers l'est, y vers le nord).
  const enM = (lon: number, lat: number): [number, number] => [(lon - centre.longitude) * mLon, (lat - centre.latitude) * M_PAR_DEGRE];

  // 1. Les emplacements possibles (sans encore vérifier qu'ils sont dans la forêt).
  type Candidat = { d: number; lon: number; lat: number; i: number; j: number; pas: number; v: number };
  const candidats: Candidat[] = [];
  const polygones: { classe: string; anneaux: [number, number][][] }[] = [];
  for (const v of vegetation) {
    const densite = DENSITE[v.classe];
    if (!densite || v.anneaux.length === 0 || v.anneaux[0].length < 4) continue;
    const pas = detail.espacementForetM * densite.facteur;
    // Rectangle du polygone, réduit au cercle autour du centre.
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of v.anneaux[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    x0 = Math.max(x0, centre.longitude - r / mLon); x1 = Math.min(x1, centre.longitude + r / mLon);
    y0 = Math.max(y0, centre.latitude - r / M_PAR_DEGRE); y1 = Math.min(y1, centre.latitude + r / M_PAR_DEGRE);
    if (x0 > x1 || y0 > y1) continue;
    const [i0, i1] = [Math.floor((x0 * mLonGrille) / pas), Math.ceil((x1 * mLonGrille) / pas)];
    const [j0, j1] = [Math.floor((y0 * M_PAR_DEGRE) / pas), Math.ceil((y1 * M_PAR_DEGRE) / pas)];
    if ((i1 - i0) * (j1 - j0) > 40_000) continue; // très grand polygone mal découpé : on évite de bloquer
    const indice = polygones.push({ classe: v.classe, anneaux: v.anneaux.map(alleger) }) - 1;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        if (hasard(i, j, pas) > densite.chance) continue;
        // Un peu de désordre dans la case, pour ne pas planter en rangs.
        const lon = ((i + hasard(i, j, 1)) * pas) / mLonGrille;
        const lat = ((j + hasard(i, j, 2)) * pas) / M_PAR_DEGRE;
        const [x, y] = enM(lon, lat);
        const d = Math.hypot(x, y);
        if (d <= r) candidats.push({ d, lon, lat, i, j, pas, v: indice });
      }
    }
  }
  candidats.sort((a, b) => a.d - b.d);

  // 2. Les voies (rails, routes) rangées dans une grille de 50 m, pour tester vite la distance.
  const CASE = 50;
  const cases = new Map<string, [number, number, number, number][]>();
  for (const ligne of voies) {
    for (let k = 1; k < ligne.length; k++) {
      const [ax, ay] = enM(ligne[k - 1][0], ligne[k - 1][1]);
      const [bx, by] = enM(ligne[k][0], ligne[k][1]);
      if (Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) > r + 2000) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / CASE));
      for (let t = 0; t <= n; t++) {
        const cle = `${Math.floor((ax + ((bx - ax) * t) / n) / CASE)},${Math.floor((ay + ((by - ay) * t) / n) / CASE)}`;
        const liste = cases.get(cle) ?? [];
        if (liste.at(-1)?.[0] !== ax || liste.at(-1)?.[1] !== ay) liste.push([ax, ay, bx, by]);
        cases.set(cle, liste);
      }
    }
  }
  const presDUneVoie = (x: number, y: number): boolean => {
    const [cx, cy] = [Math.floor(x / CASE), Math.floor(y / CASE)];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const [ax, ay, bx, by] of cases.get(`${cx + dx},${cy + dy}`) ?? []) {
        const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
        if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < MARGE_VOIE_M) return true;
      }
    }
    return false;
  };

  // 3. Du plus proche au plus loin : dans la forêt ? loin des voies ? Jusqu'à en avoir assez.
  const arbres: Arbre[] = [];
  const vus = new Set<string>();
  for (let k = 0; k < candidats.length && arbres.length < detail.max; k++) {
    if ((k & 63) === 0 && horloge() - debut > budgetMs) break;
    const c = candidats[k];
    const cle = `${c.pas}:${c.i}:${c.j}`;
    if (vus.has(cle)) continue;
    const poly = polygones[c.v];
    if (!dansPolygone(c.lon, c.lat, poly.anneaux)) continue;
    vus.add(cle);
    const [x, y] = enM(c.lon, c.lat);
    if (cases.size > 0 && presDUneVoie(x, y)) continue;
    const { i, j } = c;
    const conifere = hasard(i, j, 3) < (poly.classe === "farmland" || poly.classe === "park" ? 0.2 : 0.55);
    arbres.push({
      longitude: c.lon, latitude: c.lat,
      hauteur: Math.round((conifere ? 12 : 8) + hasard(i, j, 4) * (conifere ? 14 : 10)),
      rayon: Math.round(((conifere ? 2.2 : 3.2) + hasard(i, j, 5) * 2.5) * 10) / 10,
      conifere, teinte: Math.floor(hasard(i, j, 6) * 3),
    });
  }
  return arbres;
}

const COULEURS_FEUILLUS = ["#4f7d3a", "#5f8f45", "#6b9a4b"];
const COULEURS_CONIFERES = ["#2f5a34", "#2b5130", "#36643a"];
const TRONC = "#6b4b2e";

/** Un cercle approximatif (polygone à `cotes` côtés) autour d'un point, rayon en mètres. */
function disque(lon: number, lat: number, rayonM: number, cotes: number): [number, number][] {
  const mLon = M_PAR_DEGRE * Math.cos((lat * Math.PI) / 180);
  const points: [number, number][] = [];
  for (let k = 0; k <= cotes; k++) {
    const a = (k / cotes) * 2 * Math.PI;
    points.push([lon + (Math.cos(a) * rayonM) / mLon, lat + (Math.sin(a) * rayonM) / M_PAR_DEGRE]);
  }
  return points;
}

/**
 * Les arbres en volumes empilés (la carte ne sait dessiner que des prismes) :
 * un tronc, puis 2 étages de feuillage (feuillu) ou 3 étages qui rétrécissent (conifère).
 * `cotes` : 6 en économie, 8 en détaillé.
 */
export function arbresVersGeoJSON(arbres: Arbre[], cotes = 8): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  const arrondi = (x: number) => Math.round(x * 10) / 10;
  const ajouter = (lon: number, lat: number, rayon: number, bas: number, haut: number, couleur: string, n: number) =>
    features.push({ type: "Feature", properties: { bas: arrondi(bas), haut: arrondi(haut), couleur }, geometry: { type: "Polygon", coordinates: [disque(lon, lat, rayon, n)] } });
  for (const a of arbres) {
    const h = a.hauteur;
    ajouter(a.longitude, a.latitude, 0.35, 0, h * 0.3, TRONC, 4);
    if (a.conifere) {
      const c = COULEURS_CONIFERES[a.teinte];
      ajouter(a.longitude, a.latitude, a.rayon, h * 0.2, h * 0.5, c, cotes);
      ajouter(a.longitude, a.latitude, a.rayon * 0.65, h * 0.5, h * 0.78, c, cotes);
      ajouter(a.longitude, a.latitude, a.rayon * 0.3, h * 0.78, h, c, cotes);
    } else {
      const c = COULEURS_FEUILLUS[a.teinte];
      ajouter(a.longitude, a.latitude, a.rayon * 0.8, h * 0.3, h * 0.5, c, cotes);
      ajouter(a.longitude, a.latitude, a.rayon, h * 0.5, h * 0.85, c, cotes);
      ajouter(a.longitude, a.latitude, a.rayon * 0.6, h * 0.85, h, c, cotes);
    }
  }
  return { type: "FeatureCollection", features };
}
