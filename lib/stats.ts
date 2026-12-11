// Statistiques perso : ce qui est passé près de toi (gardé sur le téléphone).
// Ce fichier ne contient que la logique (testable sans réseau).
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import { vitessePlausible, type Train } from "./trains-monde.ts";
import { distanceKm, type Point } from "./distance.ts";
import { codeCompagnie } from "./filtres.ts";
import { appareilRemarquable } from "./vols-speciaux.ts";
import { serviceTrain } from "./fiche-stats.ts";
import { pavillonDuMmsi } from "./pavillons.ts";

/** Un record : la valeur, ce qui l'a fait (son code hex pour un avion, son MMSI pour un bateau) et quand. */
export type Record_ = { valeur: number; nom: string; date: number; hex?: string; mmsi?: number; genre?: string };

/** Un avion vu près de chez toi (pour les listes où l'on peut le toucher pour voir sa fiche). */
export type AppareilVu = {
  hex: string;
  /** Indicatif du vol (ou immatriculation) au moment du passage. */
  nom: string;
  immat: string | null;
  /** Code du modèle (A20N, B738…). */
  type: string | null;
  /** Code de la compagnie (AFR, EZY…). */
  compagnie: string | null;
  date: number;
};

/** Un appareil rare vu près de chez toi (A380, Beluga, militaire, avion historique…). */
export type AppareilRare = AppareilVu & {
  /** Pourquoi il est rare, avec son emoji (voir vols-speciaux.ts). */
  raison: string;
  emoji: string;
  passages: number;
  premier: number;
};

/** Un bateau vu près de chez toi. */
export type BateauVu = { mmsi: number; nom: string; type: string | null; date: number };

/** Un bateau remarquable (militaire, police, sauvetage, grande vitesse…), avec son nombre de passages. */
export type BateauRemarquable = BateauVu & { passages: number; premier: number };

/** Un train vu près de chez toi (son identifiant change chaque jour : on garde de quoi l'afficher). */
export type TrainVu = { id: string; nom: string; genre: string; depuis: string; vers: string; retardMin: number; date: number };

/** Un train ou une ligne rare (train de nuit, Eurostar, téléphérique…), avec son nombre de passages. */
export type TrainRare = TrainVu & { raison: string; emoji: string; passages: number; premier: number };

/** Services de trains rares (internationaux ou à l'étranger), d'après le nom (voir TRAINS_CONNUS). */
const SERVICES_RARES = new Set(["eurostar", "lyria", "ice", "railjet", "nightjet", "frecciarossa", "italo", "iryo", "avlo", "ave", "alvia", "x2000", "shinkansen", "acela", "eurocity"]);
/** Transports urbains rares près de chez soi. */
const URBAINS_RARES: Record<string, string> = { Funiculaire: "🚞", "Téléphérique": "🚡", "Navette fluviale": "⛴️" };

/** Pourquoi ce train est rare (avec un emoji), ou null. */
export function trainRare(t: { nom: string; genre: string; urbain?: boolean }): { raison: string; emoji: string } | null {
  if (t.urbain) {
    if (URBAINS_RARES[t.genre]) return { raison: t.genre, emoji: URBAINS_RARES[t.genre] };
    // Bus de nuit : Noctilien N01, N140…
    if (/^(Bus\s+)?N\d{1,3}$/i.test(t.nom.trim())) return { raison: "Bus de nuit", emoji: "🌙" };
    return null;
  }
  if (t.genre === "Train de nuit") return { raison: "Train de nuit", emoji: "🌙" };
  const service = serviceTrain(t.nom);
  if (service && SERVICES_RARES.has(service.cle)) return { raison: service.nom, emoji: "🌍" };
  return null;
}

/** Les types de bateaux qu'on met de côté (rares près de chez soi). */
export const TYPES_REMARQUABLES = new Set(["Militaire", "Police", "Sauvetage", "Grande vitesse", "Pilote"]);

export type Stats = {
  depuis: number;
  /** Identifiants déjà comptés ("a-<hex>", "b-<mmsi>", "t-<id>") → dernière fois vus. */
  vus: Record<string, number>;
  avions: number;
  bateaux: number;
  trains: number;
  /** Nombre d'avions par code de compagnie (3 lettres de l'indicatif). */
  compagnies: Record<string, number>;
  /** Nombre d'avions par type d'appareil. */
  types: Record<string, number>;
  records: { plusHaut?: Record_; plusRapide?: Record_; plusProche?: Record_; plusLent?: Record_ };
  /** Appareils rares, par code hex (absent des stats enregistrées avant leur ajout). */
  rares?: Record<string, AppareilRare>;
  /** Les derniers avions passés, du plus récent au plus ancien. */
  derniers?: AppareilVu[];

  // Les champs suivants sont absents des stats enregistrées avant les onglets par véhicule.
  /** Bus, trams, métros… passés près de toi. */
  urbains?: number;
  /** Nombre de bateaux par type (Cargo, Voilier…). */
  bateauxTypes?: Record<string, number>;
  bateauxDerniers?: BateauVu[];
  bateauxRemarquables?: Record<string, BateauRemarquable>;
  recordsBateaux?: { plusRapide?: Record_; plusProche?: Record_ };
  /** Nombre de bateaux par pavillon (code pays d'après le MMSI). */
  bateauxPavillons?: Record<string, number>;
  /** Nombre de trains par service connu (inoui, ter, ouigo…, voir TRAINS_CONNUS). */
  trainsServices?: Record<string, number>;
  /** Trains rares, par nom (le numéro du train). */
  trainsRares?: Record<string, TrainRare>;
  /** Nombre de trains par genre (Grande vitesse, Régional…). */
  trainsGenres?: Record<string, number>;
  trainsDerniers?: TrainVu[];
  recordsTrains?: { plusRapide?: Record_; plusEnRetard?: Record_; plusProche?: Record_ };
  /** Nombre de bus, trams, métros… par genre, par ligne et par réseau. */
  urbainsGenres?: Record<string, number>;
  urbainsLignes?: Record<string, number>;
  urbainsReseaux?: Record<string, number>;
  urbainsDerniers?: TrainVu[];
  urbainsRares?: Record<string, TrainRare>;
  recordsUrbains?: { plusRapide?: Record_; plusProche?: Record_ };
};

/** Rayon compté comme "près de chez toi", en km. */
export const RAYON_STATS_KM = 25;
/** Un même avion revu après ce délai compte comme un nouveau passage. */
const NOUVEAU_PASSAGE_MS = 6 * 3_600_000;
/** On ne garde pas plus d'identifiants que ça (le plus ancien part). */
const VUS_MAX = 5000;
/** On garde au plus tant d'appareils rares (les plus anciens partent). */
const RARES_MAX = 100;
/** Nombre de derniers passages gardés. */
export const DERNIERS_MAX = 10;
/** Au-delà, on garde les lignes les plus vues (les autres partent). */
const LIGNES_MAX = 200;
/** Au-dessus de cette vitesse (nœuds), l'AIS se trompe (102,3 = « inconnue »). */
const VITESSE_BATEAU_MAX = 60;

export function statsVides(maintenant = Date.now()): Stats {
  return {
    depuis: maintenant, vus: {}, avions: 0, bateaux: 0, trains: 0, compagnies: {}, types: {}, records: {}, rares: {}, derniers: [],
    urbains: 0, bateauxTypes: {}, bateauxDerniers: [], bateauxRemarquables: {}, recordsBateaux: {},
    trainsGenres: {}, trainsDerniers: [], recordsTrains: {}, urbainsGenres: {}, urbainsLignes: {}, urbainsReseaux: {},
    bateauxPavillons: {}, trainsServices: {}, trainsRares: {}, urbainsDerniers: [], urbainsRares: {}, recordsUrbains: {},
  };
}

function battre(actuel: Record_ | undefined, valeur: number, nom: string, date: number, plusGrand: boolean, hex?: string, plus?: Partial<Record_>): Record_ | undefined {
  if (!actuel || (plusGrand ? valeur > actuel.valeur : valeur < actuel.valeur)) return { valeur, nom, date, ...(hex ? { hex } : {}), ...plus };
  return actuel;
}

const ajouter = (comptes: Record<string, number>, cle: string) => { comptes[cle] = (comptes[cle] ?? 0) + 1; };

/** Garde les `max` entrées les plus fréquentes d'un tableau de comptes. */
function garderLesPlusVus(comptes: Record<string, number>, max: number) {
  const entrees = Object.entries(comptes);
  if (entrees.length <= max) return;
  for (const [cle] of entrees.sort((a, b) => a[1] - b[1]).slice(0, entrees.length - max)) delete comptes[cle];
}

/**
 * Retire les records de vitesse impossibles enregistrés avant le plafond par genre
 * (ex. un bus « à 595 km/h » dû à un bout de tronçon trop court). Renvoie les mêmes stats si rien ne change.
 */
export function nettoyerStats(stats: Stats): Stats {
  const ru = stats.recordsUrbains?.plusRapide, rt = stats.recordsTrains?.plusRapide, rb = stats.recordsBateaux?.plusRapide;
  const urbainFaux = ru && !vitessePlausible(ru.valeur, ru.genre, true);
  const trainFaux = rt && !vitessePlausible(rt.valeur, rt.genre);
  const bateauFaux = rb && !(rb.valeur > 0 && rb.valeur < VITESSE_BATEAU_MAX);
  if (!urbainFaux && !trainFaux && !bateauFaux) return stats;
  const s = { ...stats };
  if (urbainFaux) { s.recordsUrbains = { ...s.recordsUrbains }; delete s.recordsUrbains.plusRapide; }
  if (trainFaux) { s.recordsTrains = { ...s.recordsTrains }; delete s.recordsTrains.plusRapide; }
  if (bateauFaux) { s.recordsBateaux = { ...s.recordsBateaux }; delete s.recordsBateaux.plusRapide; }
  return s;
}

/**
 * Ajoute ce qui est dans le rayon autour de `ici`. Renvoie de nouvelles stats (ou les mêmes si rien n'a changé).
 * `trains` contient aussi les transports urbains (urbain: true), comptés à part.
 */
export function noterPassages(statsLues: Stats, ici: Point, avions: Avion[], bateaux: Bateau[], trains: Train[], maintenant = Date.now()): Stats {
  const stats = nettoyerStats(statsLues);
  const s: Stats = {
    ...stats, vus: { ...stats.vus }, compagnies: { ...stats.compagnies }, types: { ...stats.types }, records: { ...stats.records },
    rares: { ...(stats.rares ?? {}) }, derniers: [...(stats.derniers ?? [])],
    urbains: stats.urbains ?? 0,
    bateauxTypes: { ...(stats.bateauxTypes ?? {}) }, bateauxDerniers: [...(stats.bateauxDerniers ?? [])],
    bateauxRemarquables: { ...(stats.bateauxRemarquables ?? {}) }, recordsBateaux: { ...(stats.recordsBateaux ?? {}) },
    trainsGenres: { ...(stats.trainsGenres ?? {}) }, trainsDerniers: [...(stats.trainsDerniers ?? [])], recordsTrains: { ...(stats.recordsTrains ?? {}) },
    urbainsGenres: { ...(stats.urbainsGenres ?? {}) }, urbainsLignes: { ...(stats.urbainsLignes ?? {}) }, urbainsReseaux: { ...(stats.urbainsReseaux ?? {}) },
    bateauxPavillons: { ...(stats.bateauxPavillons ?? {}) }, trainsServices: { ...(stats.trainsServices ?? {}) },
    trainsRares: { ...(stats.trainsRares ?? {}) }, urbainsDerniers: [...(stats.urbainsDerniers ?? [])],
    urbainsRares: { ...(stats.urbainsRares ?? {}) }, recordsUrbains: { ...(stats.recordsUrbains ?? {}) },
  };
  /** Note un train ou une ligne rare (et compte ses passages). */
  const noterRare = (liste: Record<string, TrainRare>, vu: TrainVu, t: { nom: string; genre: string; urbain?: boolean }) => {
    const rare = trainRare(t);
    if (!rare) return;
    const avant = liste[vu.nom];
    liste[vu.nom] = { ...vu, ...rare, passages: (avant?.passages ?? 0) + 1, premier: avant?.premier ?? maintenant };
  };
  const rares = s.rares!;
  let change = false;
  const nouveau = (id: string) => {
    const avant = s.vus[id];
    s.vus[id] = maintenant;
    return avant === undefined || maintenant - avant > NOUVEAU_PASSAGE_MS;
  };

  for (const a of avions) {
    const d = distanceKm(ici, a);
    if (d > RAYON_STATS_KM) continue;
    change = true;
    const nom = a.indicatif || a.immatriculation || a.hex;
    const compagnie = codeCompagnie(a.indicatif);
    const vu: AppareilVu = { hex: a.hex, nom, immat: a.immatriculation, type: a.type, compagnie, date: maintenant };
    if (nouveau(`a-${a.hex}`)) {
      s.avions++;
      if (compagnie) s.compagnies[compagnie] = (s.compagnies[compagnie] ?? 0) + 1;
      if (a.type) s.types[a.type] = (s.types[a.type] ?? 0) + 1;
      // Derniers passages : le plus récent en tête, sans doublon.
      s.derniers = [vu, ...s.derniers!.filter((x) => x.hex !== a.hex)].slice(0, DERNIERS_MAX);
      // Appareil rare : on le note (et on compte ses passages).
      const special = appareilRemarquable(a);
      if (special) {
        const avant = rares[a.hex];
        rares[a.hex] = { ...vu, raison: special.nom, emoji: special.emoji, passages: (avant?.passages ?? 0) + 1, premier: avant?.premier ?? maintenant };
      }
    }
    if (typeof a.altitude === "number") s.records.plusHaut = battre(s.records.plusHaut, a.altitude, nom, maintenant, true, a.hex);
    if (typeof a.vitesse === "number" && a.altitude !== "sol") s.records.plusRapide = battre(s.records.plusRapide, a.vitesse, nom, maintenant, true, a.hex);
    if (a.altitude !== "sol") s.records.plusProche = battre(s.records.plusProche, Math.round(d * 10) / 10, nom, maintenant, false, a.hex);
  }
  const rb = s.recordsBateaux!;
  for (const b of bateaux) {
    const d = distanceKm(ici, b);
    if (d > RAYON_STATS_KM) continue;
    change = true;
    const nom = b.nom?.trim() || `MMSI ${b.mmsi}`;
    if (nouveau(`b-${b.mmsi}`)) {
      s.bateaux++;
      const vu: BateauVu = { mmsi: b.mmsi, nom, type: b.type, date: maintenant };
      if (b.type) ajouter(s.bateauxTypes!, b.type);
      const pavillon = pavillonDuMmsi(b.mmsi);
      if (pavillon) ajouter(s.bateauxPavillons!, pavillon);
      s.bateauxDerniers = [vu, ...s.bateauxDerniers!.filter((x) => x.mmsi !== b.mmsi)].slice(0, DERNIERS_MAX);
      if (b.type && TYPES_REMARQUABLES.has(b.type)) {
        const avant = s.bateauxRemarquables![b.mmsi];
        s.bateauxRemarquables![b.mmsi] = { ...vu, passages: (avant?.passages ?? 0) + 1, premier: avant?.premier ?? maintenant };
      }
    }
    if (typeof b.vitesse === "number" && b.vitesse < VITESSE_BATEAU_MAX) rb.plusRapide = battre(rb.plusRapide, b.vitesse, nom, maintenant, true, undefined, { mmsi: b.mmsi });
    rb.plusProche = battre(rb.plusProche, Math.round(d * 10) / 10, nom, maintenant, false, undefined, { mmsi: b.mmsi });
  }
  const rt = s.recordsTrains!;
  const ru = s.recordsUrbains!;
  for (const t of trains) {
    const d = distanceKm(ici, t);
    if (d > RAYON_STATS_KM) continue;
    change = true;
    const vu: TrainVu = { id: t.id, nom: t.nom, genre: t.genre, depuis: t.depuis, vers: t.vers, retardMin: t.retardMin, date: maintenant };
    const plus = { genre: t.genre };
    if (t.urbain) {
      if (nouveau(`u-${t.id}`)) {
        s.urbains!++;
        ajouter(s.urbainsGenres!, t.genre);
        if (t.nom && t.nom !== t.genre) ajouter(s.urbainsLignes!, t.nom);
        if (t.gps) ajouter(s.urbainsReseaux!, t.gps);
        s.urbainsDerniers = [vu, ...s.urbainsDerniers!.filter((x) => x.id !== t.id)].slice(0, DERNIERS_MAX);
        noterRare(s.urbainsRares!, vu, t);
      }
      if (typeof t.vitesseKmh === "number" && vitessePlausible(t.vitesseKmh, t.genre, true)) ru.plusRapide = battre(ru.plusRapide, t.vitesseKmh, t.nom, maintenant, true, undefined, plus);
      ru.plusProche = battre(ru.plusProche, Math.round(d * 10) / 10, t.nom, maintenant, false, undefined, plus);
      continue;
    }
    if (nouveau(`t-${t.id}`)) {
      s.trains++;
      ajouter(s.trainsGenres!, t.genre);
      const service = serviceTrain(t.nom);
      if (service) ajouter(s.trainsServices!, service.cle);
      noterRare(s.trainsRares!, vu, t);
      s.trainsDerniers = [vu, ...s.trainsDerniers!.filter((x) => x.id !== t.id)].slice(0, DERNIERS_MAX);
    }
    if (typeof t.vitesseKmh === "number" && vitessePlausible(t.vitesseKmh, t.genre)) rt.plusRapide = battre(rt.plusRapide, t.vitesseKmh, t.nom, maintenant, true, undefined, plus);
    if (t.tempsReel && t.retardMin > 0) rt.plusEnRetard = battre(rt.plusEnRetard, t.retardMin, t.nom, maintenant, true, undefined, plus);
    rt.plusProche = battre(rt.plusProche, Math.round(d * 10) / 10, t.nom, maintenant, false, undefined, plus);
  }
  if (!change) return stats;

  // Garder les listes raisonnables.
  const hexRares = Object.keys(rares);
  if (hexRares.length > RARES_MAX) {
    for (const r of Object.values(rares).sort((x, y) => x.date - y.date).slice(0, hexRares.length - RARES_MAX)) delete rares[r.hex];
  }
  const remarquables = Object.values(s.bateauxRemarquables!);
  if (remarquables.length > RARES_MAX) {
    for (const r of remarquables.sort((x, y) => x.date - y.date).slice(0, remarquables.length - RARES_MAX)) delete s.bateauxRemarquables![r.mmsi];
  }
  garderLesPlusVus(s.urbainsLignes!, LIGNES_MAX);
  for (const liste of [s.trainsRares!, s.urbainsRares!]) {
    const tous = Object.values(liste);
    if (tous.length > RARES_MAX) for (const r of tous.sort((x, y) => x.date - y.date).slice(0, tous.length - RARES_MAX)) delete liste[r.nom];
  }
  const ids = Object.keys(s.vus);
  if (ids.length > VUS_MAX) {
    for (const [id] of Object.entries(s.vus).sort((x, y) => x[1] - y[1]).slice(0, ids.length - VUS_MAX)) delete s.vus[id];
  }
  return s;
}

/** Les `n` plus fréquents d'un tableau de comptes, du plus grand au plus petit. */
export function lesPlusFrequents(comptes: Record<string, number>, n = 5): [string, number][] {
  return Object.entries(comptes).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}

/** Les bateaux remarquables, du plus récemment vu au plus ancien. */
export function listeBateauxRemarquables(stats: Stats): BateauRemarquable[] {
  return Object.values(stats.bateauxRemarquables ?? {}).sort((a, b) => b.date - a.date);
}

/** Trains ou lignes rares, du plus récemment vu au plus ancien. */
export function listeTrainsRares(liste: Record<string, TrainRare> | undefined): TrainRare[] {
  return Object.values(liste ?? {}).sort((a, b) => b.date - a.date);
}

/** Les appareils rares, du plus récemment vu au plus ancien. */
export function listeRares(stats: Stats): AppareilRare[] {
  return Object.values(stats.rares ?? {}).sort((a, b) => b.date - a.date);
}
