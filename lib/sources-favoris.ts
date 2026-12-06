// Côté serveur : où en sont les favoris, où qu'ils soient dans le monde.
// Avions : adsb.fi / adsb.lol par code hexadécimal. Bateaux : Open Waters par MMSI.
import { avionParHex } from "./sources-avions.ts";
import { etatAvion, etatBateau, comparerFavoris, type EtatsFavoris, type VueFavori } from "./suivi-favoris.ts";
import { dansHeureCalme } from "./calme.ts";
import type { MessageAlerte } from "./alertes.ts";
import type { ReglagesVeille } from "./veille.ts";

const API_BATEAUX = process.env.AIS_API_URL ?? "https://ais.openwaters.io";
/** Pas plus de favoris suivis que ça par tour (les services gratuits ont des limites). */
const FAVORIS_MAX = 10;

async function vueAvion(hex: string): Promise<VueFavori> {
  const { ac } = await avionParHex(hex);
  const a = ac?.[0] as { alt_baro?: unknown; gs?: unknown; flight?: string; r?: string } | undefined;
  const etat = a ? etatAvion(a.alt_baro, a.gs) : null;
  return etat ? { etat, libelle: a?.flight?.trim() || a?.r || hex.toUpperCase() } : null;
}

async function vueBateau(mmsi: string): Promise<VueFavori> {
  const reponse = await fetch(`${API_BATEAUX}/v1/vessels/${mmsi}`, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
  if (!reponse.ok) return null;
  const p = ((await reponse.json()) as { properties?: { sog?: number; nav_status?: number; name?: string } } | null)?.properties;
  const etat = p ? etatBateau(p.sog, p.nav_status) : null;
  return etat ? { etat, libelle: p?.name?.trim() || mmsi } : null;
}

/** Ce qu'on voit maintenant de chaque favori (null si invisible ou en erreur). */
export async function vuesFavoris(favoris: string[]): Promise<Record<string, VueFavori>> {
  if (process.env.ADSB_DEMO === "1") return {};
  const vues: Record<string, VueFavori> = {};
  // L'un après l'autre : adsb.fi n'accepte qu'une demande par seconde.
  for (const id of favoris.slice(0, FAVORIS_MAX)) {
    const [genre, code] = [id.slice(0, 1), id.slice(2)];
    try {
      if (genre === "a") vues[id] = await vueAvion(code);
      else if (genre === "b") vues[id] = await vueBateau(code);
    } catch {
      vues[id] = null;
    }
  }
  return vues;
}

/** Un tour de suivi des favoris : alertes "a décollé" / "est parti" et nouveaux états. */
export async function suivreFavoris(r: ReglagesVeille, avant: EtatsFavoris): Promise<{ messages: MessageAlerte[]; etats: EtatsFavoris }> {
  const vues = await vuesFavoris(r.favoris).catch(() => ({}));
  const { messages, etats } = comparerFavoris(avant, vues);
  return { messages: dansHeureCalme(r.calme) ? [] : messages, etats };
}
