// Historique des trajets : calculs sans réseau (testables).
//
// 1. Le « carnet » : les trajets que Vigie a vus lui-même (avions, bateaux,
//    trains, bus…), enregistrés sur le téléphone pendant que l'appli est ouverte.
//    Aucune source gratuite ne donne l'historique des vols d'un avion
//    (OpenSky demande un compte) : on garde donc ce qu'on voit.
// 2. Les escales d'un bateau, déduites de son trajet des derniers jours
//    (Open Waters donne jusqu'à un an de positions, avec l'heure et la vitesse).

/** Une position datée : [longitude, latitude, heure en ms]. */
export type PointDate = [number, number, number];

/** Un trajet vu dans Vigie. */
export type TrajetVu = {
  debut: number;
  fin: number;
  /** Départ et arrivée quand on les connaît (aéroports du vol, gares du train…). */
  depuis?: string | null;
  vers?: string | null;
  points: [number, number][];
};

/** Le carnet : pour chaque appareil (ex. "a-3c6444", "b-227000001", "t-…"), ses trajets, du plus récent au plus ancien. */
export type Carnet = Record<string, { nom: string; trajets: TrajetVu[] }>;

const MAX_TRAJETS = 15;
const MAX_POINTS = 300;
const MAX_APPAREILS = 60;
/** Sans nouvelle position pendant 45 minutes, la suivante commence un nouveau trajet. */
const PAUSE_MS = 45 * 60_000;
/** On n'ajoute pas un point à moins de 200 m du précédent (inutile). */
const ECART_MIN_KM = 0.2;

function distanceKm(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

/** Un point sur deux quand le trajet devient trop long (on garde le dernier). */
function alleger(points: [number, number][]): [number, number][] {
  if (points.length <= MAX_POINTS) return points;
  const garde = points.filter((_, i) => i % 2 === 0);
  if (garde[garde.length - 1] !== points[points.length - 1]) garde.push(points[points.length - 1]);
  return garde;
}

/**
 * Ajoute une position au carnet (renvoie un NOUVEAU carnet, ou le même si rien ne change).
 */
export function noterPosition(
  carnet: Carnet, id: string, nom: string, point: [number, number], quand: number,
  extremites?: { depuis?: string | null; vers?: string | null },
): Carnet {
  const actuel = carnet[id];
  const trajets = actuel?.trajets ?? [];
  const dernier = trajets[0];
  let suivants: TrajetVu[];
  if (dernier && quand - dernier.fin < PAUSE_MS) {
    const precedent = dernier.points[dernier.points.length - 1];
    const loin = !precedent || distanceKm(precedent, point) >= ECART_MIN_KM;
    if (!loin && dernier.vers === (extremites?.vers ?? dernier.vers)) {
      // Juste mettre l'heure à jour (pas de nouveau point).
      if (quand - dernier.fin < 60_000) return carnet;
      suivants = [{ ...dernier, fin: quand }, ...trajets.slice(1)];
    } else {
      suivants = [{
        ...dernier, fin: quand,
        depuis: dernier.depuis ?? extremites?.depuis ?? null,
        vers: extremites?.vers ?? dernier.vers ?? null,
        points: loin ? alleger([...dernier.points, point]) : dernier.points,
      }, ...trajets.slice(1)];
    }
  } else {
    const nouveau: TrajetVu = { debut: quand, fin: quand, depuis: extremites?.depuis ?? null, vers: extremites?.vers ?? null, points: [point] };
    suivants = [nouveau, ...trajets].slice(0, MAX_TRAJETS);
  }
  const resultat: Carnet = { ...carnet, [id]: { nom: nom || actuel?.nom || id, trajets: suivants } };
  // Trop d'appareils : on oublie ceux vus il y a le plus longtemps.
  const ids = Object.keys(resultat);
  if (ids.length > MAX_APPAREILS) {
    ids.sort((x, y) => (resultat[y].trajets[0]?.fin ?? 0) - (resultat[x].trajets[0]?.fin ?? 0));
    for (const vieux of ids.slice(MAX_APPAREILS)) delete resultat[vieux];
  }
  return resultat;
}

/** Une escale d'un bateau : arrêté au même endroit pendant au moins `dureeMin`. */
export type Escale = { longitude: number; latitude: number; debut: number; fin: number; lieu: string | null };

type LieuNomme = { nom: string; latitude: number; longitude: number };

/**
 * Les escales d'un bateau d'après ses positions datées et ses vitesses (nœuds).
 * Un arrêt = vitesse < 1 nœud (ou position qui ne bouge pas) pendant au moins 2 h.
 * Chaque escale reçoit le nom du port le plus proche (à moins de 15 km).
 */
export function escales(points: PointDate[], vitesses: (number | null)[], ports: LieuNomme[] = [], dureeMinMs = 2 * 3600_000): Escale[] {
  const resultat: Escale[] = [];
  let debutArret = -1;
  const fermer = (fin: number) => {
    if (debutArret < 0) return;
    const a = points[debutArret], b = points[fin];
    if (b[2] - a[2] >= dureeMinMs) {
      // Position moyenne de l'arrêt.
      const morceau = points.slice(debutArret, fin + 1);
      const lon = morceau.reduce((s, p) => s + p[0], 0) / morceau.length;
      const lat = morceau.reduce((s, p) => s + p[1], 0) / morceau.length;
      let lieu: string | null = null, meilleure = 15;
      for (const port of ports) {
        if (Math.abs(port.latitude - lat) > 0.2) continue;
        const d = distanceKm([lon, lat], [port.longitude, port.latitude]);
        if (d < meilleure) { meilleure = d; lieu = port.nom; }
      }
      resultat.push({ longitude: lon, latitude: lat, debut: a[2], fin: b[2], lieu });
    }
    debutArret = -1;
  };
  for (let i = 0; i < points.length; i++) {
    const v = vitesses[i];
    const immobile = v !== null && v !== undefined
      ? v < 1
      : i > 0 && distanceKm([points[i - 1][0], points[i - 1][1]], [points[i][0], points[i][1]]) < 0.3;
    if (immobile) { if (debutArret < 0) debutArret = i; }
    else fermer(i - 1);
  }
  fermer(points.length - 1);
  return resultat;
}

/** Les trajets entre deux escales (pour les afficher un par un sur la carte). */
export function trajetsEntreEscales(points: PointDate[], liste: Escale[]): TrajetVu[] {
  const bornes = [points[0]?.[2] ?? 0, ...liste.flatMap((e) => [e.debut, e.fin]), points[points.length - 1]?.[2] ?? 0];
  const trajets: TrajetVu[] = [];
  for (let i = 0; i + 1 < bornes.length; i += 2) {
    const [debut, fin] = [bornes[i], bornes[i + 1]];
    const morceau = points.filter((p) => p[2] >= debut && p[2] <= fin);
    if (morceau.length < 2 || fin - debut < 30 * 60_000) continue;
    trajets.push({
      debut, fin,
      depuis: i === 0 ? null : (liste[i / 2 - 1]?.lieu ?? "Mouillage"),
      vers: liste[i / 2] ? (liste[i / 2].lieu ?? "Mouillage") : null,
      points: morceau.map((p) => [p[0], p[1]]),
    });
  }
  return trajets.reverse();
}
