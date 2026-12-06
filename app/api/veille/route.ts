// /api/veille : allumer (POST) ou arrêter (DELETE) la veille d'un téléphone.
import { NextResponse } from "next/server";
import { veilleConfiguree } from "@/lib/push.ts";
import { enregistrerVeille, supprimerVeille, type Abonnement } from "@/lib/stockage-veilles.ts";
import { lireReglages } from "@/lib/veille.ts";

export const dynamic = "force-dynamic";

function erreur(message: string, statut: number) {
  return NextResponse.json({ erreur: message }, { status: statut });
}

/** Vérifie qu'on a bien reçu un abonnement de navigateur. */
function lireAbonnement(brut: unknown): Abonnement | null {
  const a = brut as Abonnement | null;
  if (!a || typeof a.endpoint !== "string" || !a.endpoint.startsWith("https://")) return null;
  if (typeof a.keys?.p256dh !== "string" || typeof a.keys?.auth !== "string") return null;
  return { endpoint: a.endpoint, keys: { p256dh: a.keys.p256dh, auth: a.keys.auth } };
}

export async function POST(requete: Request) {
  if (!veilleConfiguree()) return erreur("Les alertes appli fermée ne sont pas encore configurées sur le serveur.", 503);
  const corps = await requete.json().catch(() => null);
  const abonnement = lireAbonnement(corps?.abonnement);
  const reglages = lireReglages(corps?.reglages);
  if (!abonnement || !reglages) return erreur("Demande invalide.", 400);
  try {
    const ok = await enregistrerVeille(abonnement, reglages);
    if (!ok) return erreur("Trop d'appareils inscrits.", 429);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Veille :", e);
    return erreur("Impossible d'enregistrer la veille pour l'instant.", 502);
  }
}

export async function DELETE(requete: Request) {
  if (!veilleConfiguree()) return erreur("Non configuré.", 503);
  const corps = await requete.json().catch(() => null);
  if (typeof corps?.endpoint !== "string") return erreur("Demande invalide.", 400);
  try {
    await supprimerVeille(corps.endpoint);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Veille :", e);
    return erreur("Impossible d'arrêter la veille pour l'instant.", 502);
  }
}
