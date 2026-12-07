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

/**
 * Plante les arbres autour du centre. La grille est accrochée à la Terre (pas à la caméra) :
 * en se déplaçant, les arbres déjà plantés restent à la même place.
 */
export function planterArbres(vegetation: Vegetation[], centre: { latitude: number; longitude: number }, detail: DetailArbres): Arbre[] {
  const mLon = M_PAR_DEGRE * Math.cos((centre.latitude * Math.PI) / 180);
  // Pour la grille, une latitude arrondie au degré : elle ne bouge pas quand la caméra avance.
  const mLonGrille = M_PAR_DEGRE * Math.cos((Math.round(centre.latitude) * Math.PI) / 180);
  const arbres: (Arbre & { d: number })[] = [];
  const vus = new Set<string>();
  for (const v of vegetation) {
    const densite = DENSITE[v.classe];
    if (!densite || v.anneaux.length === 0) continue;
    const pas = detail.espacementForetM * densite.facteur;
    // Rectangle du polygone, réduit au cercle autour du centre.
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of v.anneaux[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const r = detail.rayonM;
    x0 = Math.max(x0, centre.longitude - r / mLon); x1 = Math.min(x1, centre.longitude + r / mLon);
    y0 = Math.max(y0, centre.latitude - r / M_PAR_DEGRE); y1 = Math.min(y1, centre.latitude + r / M_PAR_DEGRE);
    if (x0 > x1 || y0 > y1) continue;
    // Cases de la grille (en mètres depuis 0°, 0°) qui touchent ce rectangle.
    const [i0, i1] = [Math.floor((x0 * mLonGrille) / pas), Math.ceil((x1 * mLonGrille) / pas)];
    const [j0, j1] = [Math.floor((y0 * M_PAR_DEGRE) / pas), Math.ceil((y1 * M_PAR_DEGRE) / pas)];
    if ((i1 - i0) * (j1 - j0) > 40_000) continue; // très grand polygone mal découpé : on évite de bloquer
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        if (hasard(i, j, pas) > densite.chance) continue;
        // Un peu de désordre dans la case, pour ne pas planter en rangs.
        const lon = ((i + hasard(i, j, 1)) * pas) / mLonGrille;
        const lat = ((j + hasard(i, j, 2)) * pas) / M_PAR_DEGRE;
        const d = Math.hypot((lon - centre.longitude) * mLon, (lat - centre.latitude) * M_PAR_DEGRE);
        if (d > r) continue;
        const cle = `${pas}:${i}:${j}`;
        if (vus.has(cle) || !dansPolygone(lon, lat, v.anneaux)) continue;
        vus.add(cle);
        const conifere = hasard(i, j, 3) < (v.classe === "farmland" || v.classe === "park" ? 0.2 : 0.55);
        arbres.push({
          longitude: lon, latitude: lat, d,
          hauteur: Math.round((conifere ? 12 : 8) + hasard(i, j, 4) * (conifere ? 14 : 10)),
          rayon: Math.round(((conifere ? 2.2 : 3.2) + hasard(i, j, 5) * 2.5) * 10) / 10,
          conifere, teinte: Math.floor(hasard(i, j, 6) * 3),
        });
      }
    }
  }
  // Les plus proches d'abord, dans la limite du niveau de détail.
  return arbres.sort((a, b) => a.d - b.d).slice(0, detail.max).map(({ d: _d, ...a }) => a);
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
