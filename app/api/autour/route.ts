// /api/autour : pour l'appli Android. Elle envoie sa position et ce qu'elle a
// déjà vu ; on répond par les alertes à afficher (ce qui vient d'entrer dans
// le rayon). Rien n'est enregistré sur le serveur.
import { NextResponse } from "next/server";
import { limiter, lireJson } from "@/lib/securite.ts";
import { avionsAutour, bateauxAutour, trainsAutour } from "@/lib/sources-veille.ts";
import { lireReglages, lireVus, prochesDuLieu, tourDeVeille } from "@/lib/veille.ts";
import { suivreFavoris } from "@/lib/sources-favoris.ts";
import { lireEtats } from "@/lib/suivi-favoris.ts";
import { alertesPassages } from "@/lib/sources-passages.ts";

export const dynamic = "force-dynamic";

export async function POST(requete: Request) {
  // L'appli Android appelle au plus 1 fois par minute : 6 par minute laisse de la marge.
  const refus = limiter(requete, "autour", 6, 60_000);
  if (refus) return refus;
  const corps = (await lireJson(requete, 64_000)) as Record<string, unknown> | null;
  const reglages = lireReglages(corps?.reglages);
  if (!reglages) return NextResponse.json({ erreur: "Demande invalide." }, { status: 400 });
  // Si une source ne répond pas, on fait avec les autres.
  const [avions, bateaux, trains] = await Promise.all([
    reglages.avions ? avionsAutour(reglages).catch(() => []) : [],
    reglages.bateaux ? bateauxAutour(reglages).catch(() => []) : [],
    reglages.trains ? trainsAutour(reglages).catch(() => []) : [],
  ]);
  const resultat = tourDeVeille(reglages, prochesDuLieu(reglages, avions, bateaux, trains), lireVus(corps?.vus), Date.now());
  // Favoris où qu'ils soient : décollage d'un avion, départ d'un bateau.
  const favoris = await suivreFavoris(reglages, lireEtats(corps?.etats));
  // Passages visibles de l'ISS au-dessus de la position (si demandé).
  const ciel = await alertesPassages(reglages, resultat.vus, Date.now()).catch(() => ({ messages: [], vus: resultat.vus }));
  return NextResponse.json({ messages: [...favoris.messages, ...resultat.messages, ...ciel.messages], vus: ciel.vus, etats: favoris.etats });
}
