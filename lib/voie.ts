// Cockpit d'un train : la position donnée par les horaires (Transitous) est estimée, elle
// tombe souvent à quelques dizaines (parfois plus de cent) de mètres des rails. On « accroche » donc la caméra à la
// voie ferrée la plus proche (lue dans les tuiles de la carte), dans son sens de marche, et
// on la pose à hauteur de cabine au-dessus du relief. Ce fichier ne contient que les calculs.

const M_PAR_DEGRE = 111_320;

/** Réglages (mètres). */
export const VOIE = {
  /**
   * On cherche la voie jusqu'à cette distance : la position estimée d'après les horaires
   * peut tomber à plus de 100 m des rails (tracé simplifié entre deux gares).
   */
  rayonAccrocheM: 150,
  /** Une voie qui fait un plus grand angle (degrés) avec le cap du train la croise : ce n'est pas la sienne. */
  ecartMaxDeg: 50,
  /** Pénalité par degré d'écart avec le cap : une voie parallèle un peu plus loin vaut mieux qu'une voie en biais. */
  penaliteParDegreM: 1.5,
  /** Avantage donné à la voie suivie au tour d'avant (pas de saut d'une voie à sa voisine). */
  bonusMemeVoieM: 25,
  /** À moins de cette distance du prolongement de la voie d'avant, c'est la même voie. */
  memeVoieM: 2.5,
  /**
   * Voies d'une même ligne (double voie) : leurs axes sont à 3,5 à 4,5 m. On cherche une voie
   * voisine parallèle jusqu'à cette distance de la voie trouvée.
   */
  voisineM: 6,
  /** Une voie voisine fait au plus cet angle (degrés) avec la voie trouvée. */
  voisineAngleDeg: 12,
  /** Hauteur des yeux du conducteur au-dessus des rails (poste de conduite d'un TER, d'un TGV). */
  hauteurYeuxM: 3,
  /** Points du relief regardés devant la cabine (pour ne pas s'enfoncer dans une pente). */
  devantM: [0, 15, 40] as const,
};

/**
 * Dimensions réelles d'une voie normale (mètres), pour dessiner les rails à l'échelle.
 * L'écartement (1,435 m) se mesure entre les bords intérieurs des deux rails ; le milieu de
 * chaque rail est donc à (1,435 + 0,072) / 2 du milieu de la voie.
 */
export const RAILS = {
  ecartementM: 1.435,
  /** Largeur du champignon (le dessus) d'un rail UIC 60. */
  railM: 0.072,
  /** Longueur d'une traverse en béton. */
  traverseM: 2.6,
  /**
   * Largeur du ballast (dessus et talus). Entre deux voies voisines (4 m à 4,5 m d'axe en axe),
   * les deux ballasts se rejoignent, comme en vrai.
   */
  ballastM: 4.6,
  /** Traverses : 0,26 m de large tous les 0,6 m (en multiples de la longueur d'une traverse). */
  traversesTirets: [0.1, 0.13] as [number, number],
} as const;

/** Milieu de chaque rail, depuis le milieu de la voie (m). */
export const DEMI_VOIE_M = (RAILS.ecartementM + RAILS.railM) / 2;

/**
 * Une longueur en mètres sur le terrain, convertie en pixels selon le zoom (expression MapLibre),
 * à la latitude donnée. Négative = à gauche (pour line-offset). `minPx` : jamais plus fin que ça.
 */
export function enMetres(metres: number, latitude: number, minPx = 0): number {
  const metresParPixelZ0 = 78_271.517 * Math.cos((latitude * Math.PI) / 180);
  const px = (z: number) => Math.sign(metres) * Math.max(minPx, (Math.abs(metres) * 2 ** z) / metresParPixelZ0);
  return ["interpolate", ["exponential", 2], ["zoom"], 15, px(15), 24, px(24)] as unknown as number;
}

export type PointCap = { longitude: number; latitude: number; cap: number };

/** Direction (0 = nord, 90 = est) de a vers b, en mètres locaux. */
function direction(ax: number, ay: number, bx: number, by: number): number {
  return ((Math.atan2(bx - ax, by - ay) * 180) / Math.PI + 360) % 360;
}

/** Écart entre deux caps (0 à 180°). */
export function ecartCap(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/** Angle entre deux directions de voie, sans tenir compte du sens (0 à 90°). */
function biais(a: number, b: number): number {
  const e = ecartCap(a, b);
  return Math.min(e, 180 - e);
}

/**
 * La voie du train : le point de voie le mieux placé autour de la position (à moins de
 * `rayonM`), avec la direction de la voie à cet endroit, dans le sens de marche du train.
 * « Mieux placé » : le plus proche, en préférant les voies parallèles au cap (celles qui
 * croisent sont ignorées) et la voie suivie au tour d'avant (`precedent`).
 * Sur une double voie (`gauche`), la voie de gauche dans le sens de marche, comme en France.
 * null s'il n'y a pas de voie assez proche.
 */
export function accrocherALaVoie(
  position: { longitude: number; latitude: number },
  cap: number | null,
  lignes: [number, number][][],
  rayonM = VOIE.rayonAccrocheM,
  precedent: PointCap | null = null,
  gauche = true,
): PointCap | null {
  const mLon = M_PAR_DEGRE * Math.cos((position.latitude * Math.PI) / 180);
  const enM = (p: [number, number]): [number, number] => [(p[0] - position.longitude) * mLon, (p[1] - position.latitude) * M_PAR_DEGRE];
  const avant = precedent ? enM([precedent.longitude, precedent.latitude]) : null;
  let meilleur: { score: number; x: number; y: number; dir: number } | null = null;
  for (const ligne of lignes) {
    for (let k = 1; k < ligne.length; k++) {
      const [ax, ay] = enM(ligne[k - 1]);
      const [bx, by] = enM(ligne[k]);
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
      if (l2 === 0) continue;
      // Point du segment le plus proche de la position (qui est à l'origine 0, 0).
      const t = Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l2));
      const x = ax + t * (bx - ax), y = ay + t * (by - ay);
      const d = Math.hypot(x, y);
      const dir = direction(ax, ay, bx, by);
      const angle = cap === null ? 0 : biais(dir, cap);
      if (d > rayonM || angle > VOIE.ecartMaxDeg) continue;
      let score = d + angle * VOIE.penaliteParDegreM;
      // Le point d'avant est-il sur le prolongement de ce bout de voie ? Alors c'est la même voie.
      if (avant && Math.abs((avant[0] - ax) * (by - ay) - (avant[1] - ay) * (bx - ax)) / Math.sqrt(l2) < VOIE.memeVoieM) {
        score -= VOIE.bonusMemeVoieM;
      }
      if (!meilleur || score < meilleur.score) meilleur = { score, x, y, dir };
    }
  }
  if (!meilleur) return null;
  // La voie se parcourt dans les deux sens : on garde celui du train.
  const sens = cap === null || ecartCap(meilleur.dir, cap) <= 90 ? meilleur.dir : (meilleur.dir + 180) % 360;
  let { x, y } = meilleur;
  // Double voie : en France, les trains roulent à gauche. Deux trains de sens opposés sont
  // donc sur deux voies différentes ; sans ça, ils s'accrochaient à la même et se fonçaient dessus.
  // On prend la voie voisine la plus à gauche (dans le sens de marche), s'il y en a une.
  if (gauche && cap !== null) {
    const a = (sens * Math.PI) / 180;
    const gx = -Math.cos(a), gy = Math.sin(a); // vecteur « à gauche » (est, nord)
    let mieux = 0;
    for (const ligne of lignes) {
      for (let k = 1; k < ligne.length; k++) {
        const [ax, ay] = enM(ligne[k - 1]);
        const [bx, by] = enM(ligne[k]);
        const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
        if (l2 === 0 || biais(direction(ax, ay, bx, by), sens) > VOIE.voisineAngleDeg) continue;
        // Point de ce segment le plus proche du point trouvé.
        const t = Math.max(0, Math.min(1, ((meilleur.x - ax) * (bx - ax) + (meilleur.y - ay) * (by - ay)) / l2));
        const px = ax + t * (bx - ax), py = ay + t * (by - ay);
        const d = Math.hypot(px - meilleur.x, py - meilleur.y);
        const cote = (px - meilleur.x) * gx + (py - meilleur.y) * gy;
        if (d > VOIE.voisineM || cote < 1.5 || cote < d * 0.8 || cote <= mieux) continue;
        mieux = cote; x = px; y = py;
      }
    }
  }
  return { longitude: position.longitude + x / mLon, latitude: position.latitude + y / M_PAR_DEGRE, cap: sens };
}

/**
 * Altitude de la caméra en cabine : le point le plus haut du relief sous la cabine et juste
 * devant (pour ne pas voir l'intérieur d'une pente), plus la hauteur des yeux.
 * Relief pas encore chargé (aucune valeur) : on garde la dernière altitude connue.
 */
export function altitudeCabine(reliefs: (number | null)[], derniere: number | null, hauteurYeuxM = VOIE.hauteurYeuxM): number | null {
  const connus = reliefs.filter((e): e is number => typeof e === "number" && Number.isFinite(e));
  if (connus.length === 0) return derniere;
  return Math.max(...connus) + hauteurYeuxM;
}

/**
 * Décalage (pixels écran, x vers la droite, y vers le bas) d'un train sur la carte : vers la
 * gauche de son sens de marche, comme sur une double voie en France. Ainsi deux trains de sens
 * opposés sur le même tracé sont côte à côte au lieu de se superposer. `orientation` : rotation
 * de la carte (0 = nord en haut). Cap inconnu : pas de décalage.
 */
export function decalageGauche(cap: number | null, orientation: number, px: number): [number, number] {
  if (cap === null || !Number.isFinite(cap)) return [0, 0];
  const a = ((cap - orientation) * Math.PI) / 180;
  // Sens de marche à l'écran : (sin a, -cos a) ; sa gauche : (-cos a, -sin a).
  const r = (v: number) => Math.round(v * 100) / 100 + 0;
  return [r(-Math.cos(a) * px), r(-Math.sin(a) * px)];
}
