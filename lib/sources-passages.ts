// Côté serveur : les alertes de passage de l'ISS (et Tiangong, Hubble) au-dessus
// du lieu surveillé. Appelé à chaque tour de veille et par /api/autour (Android).
// Prévient une fois par passage, 5 à 12 minutes avant, et seulement s'il sera
// visible à l'œil nu (nuit chez soi, satellite éclairé).
import type { MessageAlerte } from "./alertes.ts";
import { dansHeureCalme } from "./calme.ts";
import { lireSatellites } from "./espace.ts";
import { messagePassage, passages, SATELLITES_PASSAGES } from "./passages.ts";
import { elementsGroupe } from "./sources-satellites.ts";
import type { ReglagesVeille } from "./veille.ts";

/** Fenêtre regardée à chaque tour (minutes) : la veille tourne toutes les 5 min. */
const FENETRE_MIN = 12;
const DEJA_PREVENU_MS = 30 * 60_000;

export async function alertesPassages(
  reglages: ReglagesVeille, vus: Record<string, number>, maintenant: number,
): Promise<{ messages: MessageAlerte[]; vus: Record<string, number> }> {
  if (!reglages.passages || dansHeureCalme(reglages.calme, new Date(maintenant))) return { messages: [], vus };
  const r = await elementsGroupe("stations");
  if ("erreur" in r) return { messages: [], vus };
  const sats = lireSatellites(r.elements, "stations").filter((s) => SATELLITES_PASSAGES.has(s.id));
  const messages: MessageAlerte[] = [];
  const nouveauxVus = { ...vus };
  for (const p of passages(sats, reglages.latitude, reglages.longitude, maintenant - 60_000, FENETRE_MIN, 10, 20)) {
    const id = `s-${p.id}`;
    if (!p.visible || (nouveauxVus[id] && maintenant - nouveauxVus[id] < DEJA_PREVENU_MS)) continue;
    nouveauxVus[id] = maintenant;
    messages.push({ ...messagePassage(p, maintenant), favori: false });
  }
  return { messages, vus: nouveauxVus };
}
