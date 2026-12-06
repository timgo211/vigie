// Défis et badges du carnet Spotter, calculés à partir des observations
// enregistrées sur le téléphone (rien n'est envoyé).
import { distanceKm } from "./distance.ts";

/** Ce dont les badges ont besoin d'une observation (la photo : seulement savoir s'il y en a une). */
export type ObsBadge = {
  date: number;
  genre: "avion" | "bateau" | "train" | "autre";
  libelle: string;
  details: string;
  latitude: number | null;
  longitude: number | null;
  photo: unknown;
};

export type Badge = {
  id: string;
  emoji: string;
  nom: string;
  description: string;
  /** Où on en est, et l'objectif. */
  progres: number;
  objectif: number;
  obtenu: boolean;
};

const GEANTS = /A380|A388|747|B74\d|AN-?124|AN-?225|A124|A225|BELUGA|A3ST|A337/i;
const heure = (t: number) => new Date(t).getHours();
const jour = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Début de la semaine en cours (lundi 0 h, heure locale). */
function debutSemaine(maintenant: number): number {
  const d = new Date(maintenant);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Plus grande distance entre deux observations (km), sur les 200 dernières. */
function etendue(obs: ObsBadge[]): number {
  const p = obs.filter((o) => o.latitude !== null && o.longitude !== null).slice(0, 200);
  let max = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
    max = Math.max(max, distanceKm({ latitude: p[i].latitude!, longitude: p[i].longitude! }, { latitude: p[j].latitude!, longitude: p[j].longitude! }));
  }
  return max;
}

export function badges(obs: ObsBadge[], maintenant = Date.now()): Badge[] {
  const genres = new Set(obs.map((o) => o.genre).filter((g) => g !== "autre"));
  const differents = new Set(obs.map((o) => o.libelle.trim().toUpperCase())).size;
  const avecPhoto = obs.filter((o) => !!o.photo).length;
  const nuit = obs.filter((o) => heure(o.date) >= 22 || heure(o.date) < 5).length;
  const matin = obs.filter((o) => heure(o.date) >= 5 && heure(o.date) < 7).length;
  const geants = obs.filter((o) => GEANTS.test(`${o.libelle} ${o.details}`)).length;
  const jours = new Set(obs.map((o) => jour(o.date))).size;
  const semaine = obs.filter((o) => o.date >= debutSemaine(maintenant)).length;
  const km = Math.round(etendue(obs));
  const liste: Omit<Badge, "obtenu">[] = [
    { id: "premier", emoji: "🐣", nom: "Premier pas", description: "Ta première observation", progres: obs.length, objectif: 1 },
    { id: "dix", emoji: "📒", nom: "Carnet bien rempli", description: "10 observations", progres: obs.length, objectif: 10 },
    { id: "cinquante", emoji: "🏅", nom: "Spotter confirmé", description: "50 observations", progres: obs.length, objectif: 50 },
    { id: "touche", emoji: "🧭", nom: "Touche-à-tout", description: "Un avion, un bateau et un train", progres: genres.size, objectif: 3 },
    { id: "collection", emoji: "🗂", nom: "Collectionneur", description: "10 noms différents", progres: differents, objectif: 10 },
    { id: "photo", emoji: "📸", nom: "Photographe", description: "5 observations avec photo", progres: avecPhoto, objectif: 5 },
    { id: "geant", emoji: "🐳", nom: "Géant des airs", description: "Voir un A380, un 747, un Antonov ou un Beluga", progres: geants, objectif: 1 },
    { id: "nuit", emoji: "🦉", nom: "Oiseau de nuit", description: "Une observation entre 22 h et 5 h", progres: nuit, objectif: 1 },
    { id: "matin", emoji: "🌅", nom: "Lève-tôt", description: "Une observation entre 5 h et 7 h", progres: matin, objectif: 1 },
    { id: "fidele", emoji: "📅", nom: "Fidèle au poste", description: "Des observations sur 7 jours différents", progres: jours, objectif: 7 },
    { id: "voyageur", emoji: "🗺", nom: "Voyageur", description: "Deux observations à plus de 100 km l'une de l'autre", progres: km, objectif: 100 },
    { id: "semaine", emoji: "🎯", nom: "Défi de la semaine", description: "5 observations cette semaine (repart à zéro chaque lundi)", progres: semaine, objectif: 5 },
  ];
  return liste.map((b) => ({ ...b, progres: Math.min(b.progres, b.objectif), obtenu: b.progres >= b.objectif }));
}
