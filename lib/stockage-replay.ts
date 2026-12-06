// Côté serveur : garde les photos du replay (voir lib/replay.ts) dans le stockage.
import { boite } from "./boite.ts";
import { ajouter, cleHeure, clesJournee, DUREE_REPLAY_H, lieuReplay, type Instantane } from "./replay.ts";

const stockage = boite("replay");

export async function enregistrerInstantane(lieu: string, photo: Instantane): Promise<void> {
  const cle = cleHeure(lieu, photo.t);
  const liste = await stockage.lire<Instantane[]>(cle).catch(() => null);
  await stockage.ecrire(cle, ajouter(liste, photo));
  // L'heure qui sort de la fenêtre de 24 h est effacée.
  await stockage.effacer(cleHeure(lieu, photo.t - (DUREE_REPLAY_H + 1) * 3_600_000)).catch(() => {});
}

export async function journee(lieu: string, maintenant = Date.now()): Promise<Instantane[]> {
  const listes = await Promise.all(clesJournee(lieu, maintenant).map((c) => stockage.lire<Instantane[]>(c).catch(() => null)));
  return listes.flatMap((l) => l ?? []).filter((x) => maintenant - x.t <= DUREE_REPLAY_H * 3_600_000).sort((a, b) => a.t - b.t);
}

/** Les lieux enregistrés à la demande (en plus des lieux de veille), 3 au plus. */
export type LieuReplay = { latitude: number; longitude: number; rayonKm: number; depuis: number };
const MAX_LIEUX = 3;

export async function lieuxReplay(): Promise<LieuReplay[]> {
  return (await stockage.lire<LieuReplay[]>("lieux").catch(() => null)) ?? [];
}

export async function ajouterLieuReplay(l: Omit<LieuReplay, "depuis">): Promise<LieuReplay[]> {
  const cle = lieuReplay(l);
  const liste = (await lieuxReplay()).filter((x) => lieuReplay(x) !== cle);
  const nouvelle = [...liste, { ...l, depuis: Date.now() }].slice(-MAX_LIEUX);
  await stockage.ecrire("lieux", nouvelle);
  return nouvelle;
}

export async function retirerLieuReplay(p: { latitude: number; longitude: number }): Promise<void> {
  const cle = lieuReplay(p);
  await stockage.ecrire("lieux", (await lieuxReplay()).filter((x) => lieuReplay(x) !== cle));
}
