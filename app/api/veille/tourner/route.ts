// /api/veille/tourner : un tour de vérification des veilles (alertes appli fermée).
// Appelé toutes les 5 minutes par GitHub Actions (.github/workflows/veille.yml) ;
// cet appel garde aussi le serveur Render éveillé (il s'endort après 15 min sans visite).
// Pas de mot de passe : un tour lancé trop tôt (moins de 4 min après le précédent) ne fait rien.
import { NextResponse } from "next/server";
import { boite, stockageDurable } from "@/lib/boite.ts";
import { verifierVeilles } from "@/lib/verifier-veilles.ts";
import { limiter } from "@/lib/securite.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ECART_MIN_MS = 4 * 60_000;
let dernierTour = 0;

export async function GET(requete: Request) {
  // Pas plus de 10 appels par minute et par IP (évite de faire lire le stockage en boucle).
  const refus = limiter(requete, "tourner", 10, 60_000);
  if (refus) return refus;
  if (!stockageDurable()) return NextResponse.json({ fait: false, raison: "pas de stockage" });
  // Date du dernier tour : en mémoire, et dans le stockage (survit aux redémarrages).
  const reglages = boite("reglages");
  const stocke = (await reglages.lire<number>("dernier-tour").catch(() => null)) ?? 0;
  const precedent = Math.max(dernierTour, stocke);
  if (Date.now() - precedent < ECART_MIN_MS) return NextResponse.json({ fait: false, raison: "trop tôt" });
  dernierTour = Date.now();
  await reglages.ecrire("dernier-tour", dernierTour).catch(() => {});
  const bilan = await verifierVeilles();
  console.log("Veille :", JSON.stringify(bilan));
  return NextResponse.json({ fait: true, ...bilan });
}

export const POST = GET;
