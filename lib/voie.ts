// Cockpit d'un train : la position donnée par les horaires (Transitous) est estimée, elle
// tombe souvent à quelques dizaines de mètres des rails. On « accroche » donc la caméra à la
// voie ferrée la plus proche (lue dans les tuiles de la carte), dans son sens de marche, et
// on la pose à hauteur de cabine au-dessus du relief. Ce fichier ne contient que les calculs.

const M_PAR_DEGRE = 111_320;

/** Réglages (mètres). */
export const VOIE = {
  /** On n'accroche pas à une voie plus loin que ça (ce n'est sans doute pas la bonne). */
  rayonAccrocheM: 45,
  /** Hauteur des yeux du conducteur au-dessus des rails. */
  hauteurYeuxM: 4.5,
  /** Points du relief regardés devant la cabine (pour ne pas s'enfoncer dans une pente). */
  devantM: [0, 15, 40] as const,
};

export type PointCap = { longitude: number; latitude: number; cap: number };

/** Direction (0 = nord, 90 = est) de a vers b, en mètres locaux. */
function direction(ax: number, ay: number, bx: number, by: number): number {
  return ((Math.atan2(bx - ax, by - ay) * 180) / Math.PI + 360) % 360;
}

/** Écart entre deux caps (0 à 180°). */
export function ecartCap(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/**
 * Le point de voie le plus proche de la position (à moins de `rayonAccrocheM`), avec la
 * direction de la voie à cet endroit, dans le sens le plus proche du cap du train.
 * Les voies qui croisent celle du train (cap connu) sont ignorées.
 * null s'il n'y a pas de voie assez proche.
 */
export function accrocherALaVoie(
  position: { longitude: number; latitude: number },
  cap: number | null,
  lignes: [number, number][][],
  rayonM = VOIE.rayonAccrocheM,
): PointCap | null {
  const mLon = M_PAR_DEGRE * Math.cos((position.latitude * Math.PI) / 180);
  const enM = (p: [number, number]): [number, number] => [(p[0] - position.longitude) * mLon, (p[1] - position.latitude) * M_PAR_DEGRE];
  let meilleur: { d: number; x: number; y: number; dir: number } | null = null;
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
      // Une voie qui croise celle du train (plus de 35° d'écart avec son cap) n'est pas la sienne.
      if (cap !== null && ecartCap(dir, cap) > 35 && ecartCap(dir, cap) < 145) continue;
      if (d <= rayonM && (!meilleur || d < meilleur.d)) meilleur = { d, x, y, dir };
    }
  }
  if (!meilleur) return null;
  // La voie se parcourt dans les deux sens : on garde celui du train.
  const sens = cap === null || ecartCap(meilleur.dir, cap) <= 90 ? meilleur.dir : (meilleur.dir + 180) % 360;
  return { longitude: position.longitude + meilleur.x / mLon, latitude: position.latitude + meilleur.y / M_PAR_DEGRE, cap: sens };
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
