// /api/autour : pour l'appli Android. Elle envoie sa position et ce qu'elle a
// déjà vu ; on répond par les alertes à afficher (ce qui vient d'entrer dans
// le rayon). Rien n'est enregistré sur le serveur.
import { NextResponse } from "next/server";
import { avionsAutour, bateauxAutour } from "@/lib/sources-veille.ts";
import { lireReglages, lireVus, prochesDuLieu, tourDeVeille } from "@/lib/veille.ts";

export const dynamic = "force-dynamic";

export async function POST(requete: Request) {
  const corps = await requete.json().catch(() => null);
  const reglages = lireReglages(corps?.reglages);
  if (!reglages) return NextResponse.json({ erreur: "Demande invalide." }, { status: 400 });
  // Si une source ne répond pas, on fait avec l'autre.
  const [avions, bateaux] = await Promise.all([
    reglages.avions ? avionsAutour(reglages).catch(() => []) : [],
    reglages.bateaux ? bateauxAutour(reglages).catch(() => []) : [],
  ]);
  const resultat = tourDeVeille(reglages, prochesDuLieu(reglages, avions, bateaux), lireVus(corps?.vus), Date.now());
  return NextResponse.json(resultat);
}
