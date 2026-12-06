// Côté serveur : les veilles enregistrées dans Netlify Blobs, le petit
// stockage gratuit intégré à Netlify (rien à créer ni à configurer).
// Une veille = un fichier JSON, rangé sous un nom tiré de l'abonnement.
import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import type { DejaVus, ReglagesVeille } from "./veille.ts";
import type { EtatsFavoris } from "./suivi-favoris.ts";

/** Un abonnement aux notifications, tel que le navigateur le donne. */
export type Abonnement = { endpoint: string; keys: { p256dh: string; auth: string } };

export type Veille = { abonnement: Abonnement; reglages: ReglagesVeille; vus: DejaVus; etats?: EtatsFavoris };

/** Pas plus de veilles que ça (Vigie est à usage personnel). */
const VEILLES_MAX = Number(process.env.VEILLES_MAX ?? 10);

/** "strong" : on relit toujours la dernière version écrite. */
const boite = () => getStore({ name: "veilles", consistency: "strong" });

/** Le nom de fichier d'une veille (l'adresse de l'abonnement est trop longue). */
const cle = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 32);

/** Enregistre (ou met à jour) une veille. Renvoie false si la limite est atteinte. */
export async function enregistrerVeille(abonnement: Abonnement, reglages: ReglagesVeille): Promise<boolean> {
  const store = boite();
  const nom = cle(abonnement.endpoint);
  const avant = (await store.get(nom, { type: "json" })) as Veille | null;
  if (!avant) {
    const { blobs } = await store.list();
    if (blobs.length >= VEILLES_MAX) return false;
  }
  // Même lieu et même rayon : on garde ce qui a déjà été vu.
  // Sinon on repart de zéro (le premier tour ne prévient pas).
  const memeLieu =
    avant?.reglages.latitude === reglages.latitude &&
    avant?.reglages.longitude === reglages.longitude &&
    avant?.reglages.rayonKm === reglages.rayonKm;
  const veille: Veille = { abonnement, reglages, vus: memeLieu ? avant!.vus : null, etats: avant?.etats ?? {} };
  await store.setJSON(nom, veille);
  return true;
}

export async function supprimerVeille(endpoint: string): Promise<void> {
  await boite().delete(cle(endpoint));
}

/** Toutes les veilles, avec leur nom de fichier. */
export async function toutesLesVeilles(): Promise<{ nom: string; veille: Veille }[]> {
  const store = boite();
  const { blobs } = await store.list();
  const liste = await Promise.all(
    blobs.map(async (b) => ({ nom: b.key, veille: (await store.get(b.key, { type: "json" })) as Veille | null })),
  );
  return liste.filter((x): x is { nom: string; veille: Veille } => x.veille !== null);
}

export async function noterVus(nom: string, veille: Veille, vus: Record<string, number>, etats: EtatsFavoris = veille.etats ?? {}): Promise<void> {
  await boite().setJSON(nom, { ...veille, vus, etats });
}

export async function oublierVeille(nom: string): Promise<void> {
  await boite().delete(nom);
}
