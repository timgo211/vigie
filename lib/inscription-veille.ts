// Côté serveur : allumer (POST) ou arrêter (DELETE) la veille d'un téléphone.
// Ce code tourne dans une fonction Netlify à part (netlify/functions/inscription-veille.mts)
// et pas dans Next.js : dans le serveur Next.js de Netlify, Netlify Blobs
// restait bloqué jusqu'au délai maximum (30 s), d'où « Le serveur ne répond pas ».
import { veilleConfiguree } from "./push.ts";
import { enregistrerVeille, supprimerVeille, type Abonnement } from "./stockage-veilles.ts";
import { lireReglages } from "./veille.ts";

function erreur(message: string, statut: number): Response {
  return Response.json({ erreur: message }, { status: statut });
}

/** Vérifie qu'on a bien reçu un abonnement de navigateur. */
function lireAbonnement(brut: unknown): Abonnement | null {
  const a = brut as Abonnement | null;
  if (!a || typeof a.endpoint !== "string" || !a.endpoint.startsWith("https://")) return null;
  if (typeof a.keys?.p256dh !== "string" || typeof a.keys?.auth !== "string") return null;
  return { endpoint: a.endpoint, keys: { p256dh: a.keys.p256dh, auth: a.keys.auth } };
}

export async function inscriptionVeille(requete: Request): Promise<Response> {
  if (!veilleConfiguree()) return erreur("Les alertes appli fermée ne sont pas encore configurées sur le serveur.", 503);
  const corps = await requete.json().catch(() => null);

  if (requete.method === "POST") {
    const abonnement = lireAbonnement(corps?.abonnement);
    const reglages = lireReglages(corps?.reglages);
    if (!abonnement || !reglages) return erreur("Demande invalide.", 400);
    try {
      const ok = await enregistrerVeille(abonnement, reglages);
      if (!ok) return erreur("Trop d'appareils inscrits.", 429);
      return Response.json({ ok: true });
    } catch (e) {
      console.error("Veille :", e);
      return erreur("Impossible d'enregistrer la veille pour l'instant.", 502);
    }
  }

  if (requete.method === "DELETE") {
    if (typeof corps?.endpoint !== "string") return erreur("Demande invalide.", 400);
    try {
      await supprimerVeille(corps.endpoint);
      return Response.json({ ok: true });
    } catch (e) {
      console.error("Veille :", e);
      return erreur("Impossible d'arrêter la veille pour l'instant.", 502);
    }
  }

  return erreur("Méthode non prise en charge.", 405);
}
