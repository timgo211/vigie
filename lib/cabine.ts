// Vue cockpit d'un train, d'un bateau ou d'un bus : la caméra est DANS la cabine, à
// quelques mètres du sol. Les bâtiments posés sur la voie (gares, halles, abris de quai)
// ou juste à côté devenaient des murs devant le pare-brise. On cache donc ceux qui sont
// près d'un « couloir » : la ligne droite que suit l'engin, un peu derrière et loin devant.
// Ce fichier ne contient que les calculs (testable sans carte).

const M_PAR_DEGRE = 111_320;

/** Le couloir devant l'engin : d'où il a été calculé, et sa ligne [longitude, latitude]. */
export type Couloir = { longitude: number; latitude: number; cap: number; ligne: [number, number][] };

/** Réglages du couloir (en mètres et en degrés). */
export const COULOIR = {
  /** Longueur derrière l'engin (la caméra est à l'avant). */
  arriereM: 100,
  /** Longueur devant l'engin. */
  avantM: 2000,
  /** Les bâtiments à moins de cette distance de la ligne sont cachés. */
  margeM: 20,
  /** On refait le couloir après avoir avancé de tant de mètres… */
  refaireApresM: 600,
  /** … ou tourné de tant de degrés. */
  refaireApresDeg: 25,
};

/** Le point à `distanceM` mètres dans la direction `cap` (0 = nord, 90 = est). */
export function pointVers(longitude: number, latitude: number, cap: number, distanceM: number): [number, number] {
  const a = (cap * Math.PI) / 180;
  const mLon = M_PAR_DEGRE * Math.cos((latitude * Math.PI) / 180);
  return [longitude + (Math.sin(a) * distanceM) / mLon, latitude + (Math.cos(a) * distanceM) / M_PAR_DEGRE];
}

/** Le couloir que va suivre l'engin, s'il garde son cap. */
export function couloirDevant(longitude: number, latitude: number, cap: number): Couloir {
  return {
    longitude, latitude, cap,
    ligne: [pointVers(longitude, latitude, cap, -COULOIR.arriereM), pointVers(longitude, latitude, cap, COULOIR.avantM)],
  };
}

/** Faut-il refaire le couloir (l'engin a assez avancé ou tourné) ? */
export function couloirARefaire(c: Couloir | null, longitude: number, latitude: number, cap: number): boolean {
  if (!c) return true;
  const mLon = M_PAR_DEGRE * Math.cos((latitude * Math.PI) / 180);
  const avance = Math.hypot((longitude - c.longitude) * mLon, (latitude - c.latitude) * M_PAR_DEGRE);
  const tourne = Math.abs(((cap - c.cap + 540) % 360) - 180);
  return avance > COULOIR.refaireApresM || tourne > COULOIR.refaireApresDeg;
}

/** Filtre de carte : seulement les bâtiments loin du couloir (expression « distance » de MapLibre). */
export function filtreHorsCouloir(c: Couloir): unknown[] {
  return [">", ["distance", { type: "LineString", coordinates: c.ligne }], COULOIR.margeM];
}
