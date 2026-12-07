// Vue cockpit d'un train, d'un bateau ou d'un bus : la caméra est DANS la cabine, à
// quelques mètres du sol. Les bâtiments posés sur la voie (gares, halles, abris de quai)
// ou juste à côté devenaient des murs devant le pare-brise. On cache donc ceux qui sont
// près d'un « couloir » : la ligne droite que suit l'engin, un peu derrière et loin devant.
// Ce fichier ne contient que les calculs (testable sans carte).

const M_PAR_DEGRE = 111_320;

/** Réglages d'un couloir (en mètres et en degrés). */
export type ReglageCouloir = { arriereM: number; avantM: number; margeM: number; refaireApresM: number; refaireApresDeg: number };

/** Le couloir devant l'engin : d'où il a été calculé, sa ligne [longitude, latitude] et ses réglages. */
export type Couloir = { longitude: number; latitude: number; cap: number; ligne: [number, number][]; reglage: ReglageCouloir };

/** Réglages du couloir d'un train ou d'un bateau (en mètres et en degrés). */
export const COULOIR: ReglageCouloir = {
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

/**
 * Couloir d'un bus ou d'un tram en ville. Les façades bordent la rue à quelques mètres de
 * l'engin : avec la marge de 20 m des trains, toutes les maisons de la rue disparaissaient et on
 * ne voyait plus que les immeubles au loin (Tim, Paris, 07/12). Ici, seuls les bâtiments que
 * l'engin traverserait (position estimée un peu à côté de la rue) sont cachés, et le couloir
 * suit le trajet de la ligne, qui tourne souvent.
 */
export const COULOIR_VILLE: ReglageCouloir = { arriereM: 30, avantM: 500, margeM: 4, refaireApresM: 120, refaireApresDeg: 12 };

/** Distance en mètres entre deux points proches. */
function ecartM(a: [number, number], b: [number, number]): number {
  const mLon = M_PAR_DEGRE * Math.cos((a[1] * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * mLon, (a[1] - b[1]) * M_PAR_DEGRE);
}

/**
 * Le couloir que va suivre l'engin : le long de son trajet (`trace`) s'il passe près de lui
 * (à moins de 40 m), sinon tout droit s'il garde son cap.
 */
export function couloirDevant(
  longitude: number, latitude: number, cap: number, reglage: ReglageCouloir = COULOIR, trace?: [number, number][] | null,
): Couloir {
  const ici: [number, number] = [longitude, latitude];
  const derriere = pointVers(longitude, latitude, cap, -reglage.arriereM);
  if (trace && trace.length >= 2) {
    // Le tronçon du trajet le plus proche de l'engin (distance au segment, en mètres à plat).
    const mLon = M_PAR_DEGRE * Math.cos((latitude * Math.PI) / 180);
    const xy = (p: [number, number]) => [(p[0] - longitude) * mLon, (p[1] - latitude) * M_PAR_DEGRE];
    let meilleur = -1, ecartMin = Infinity;
    for (let i = 0; i + 1 < trace.length; i++) {
      const [ax, ay] = xy(trace[i]), [bx, by] = xy(trace[i + 1]);
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = l2 > 0 ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l2)) : 0;
      const d = Math.hypot(ax + t * (bx - ax), ay + t * (by - ay));
      if (d < ecartMin) { ecartMin = d; meilleur = i; }
    }
    if (ecartMin < 40) {
      const ligne: [number, number][] = [derriere, ici];
      let parcouru = 0, precedent = ici;
      for (let i = meilleur + 1; i < trace.length && parcouru < reglage.avantM; i++) {
        parcouru += ecartM(precedent, trace[i]);
        ligne.push(trace[i]);
        precedent = trace[i];
      }
      if (ligne.length > 2) return { longitude, latitude, cap, ligne, reglage };
    }
  }
  return { longitude, latitude, cap, ligne: [derriere, pointVers(longitude, latitude, cap, reglage.avantM)], reglage };
}

/** Faut-il refaire le couloir (l'engin a assez avancé ou tourné, ou il change de réglages) ? */
export function couloirARefaire(c: Couloir | null, longitude: number, latitude: number, cap: number, reglage: ReglageCouloir = COULOIR): boolean {
  if (!c || c.reglage !== reglage) return true;
  const avance = ecartM([longitude, latitude], [c.longitude, c.latitude]);
  const tourne = Math.abs(((cap - c.cap + 540) % 360) - 180);
  return avance > reglage.refaireApresM || tourne > reglage.refaireApresDeg;
}

/** Filtre de carte : seulement les bâtiments loin du couloir (expression « distance » de MapLibre). */
export function filtreHorsCouloir(c: Couloir): unknown[] {
  return [">", ["distance", { type: "LineString", coordinates: c.ligne }], c.reglage.margeM];
}
