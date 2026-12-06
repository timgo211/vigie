// Côté serveur : allumer (POST) ou arrêter (DELETE) la veille d'un téléphone.
// Adresse : /api/veille/inscription (app/api/veille/inscription/route.ts).
import { veilleConfiguree } from "./push.ts";
import { clesPushValides, endpointPushValide, limiter, lireJson } from "./securite.ts";
import { enregistrerVeille, supprimerVeille, type Abonnement } from "./stockage-veilles.ts";
import { lireReglages } from "./veille.ts";

function erreur(message: string, statut: number): Response {
  return Response.json({ erreur: message }, { status: statut });
}

/** Vérifie qu'on a bien reçu un abonnement de navigateur. */
function lireAbonnement(brut: unknown): Abonnement | null {
  const a = brut as Abonnement | null;
  // Seulement vers un vrai service de notification, avec des clés de la bonne forme.
  if (!a || !endpointPushValide(a.endpoint) || !clesPushValides(a.keys)) return null;
  return { endpoint: a.endpoint, keys: { p256dh: a.keys.p256dh, auth: a.keys.auth } };
}

export async function inscriptionVeille(requete: Request): Promise<Response> {
  if (!(await veilleConfiguree())) return erreur("Les alertes appli fermée ne sont pas encore configurées sur le serveur.", 503);
  // 10 demandes par 10 minutes et par adresse IP : largement assez pour un téléphone.
  const refus = limiter(requete, "inscription", 10, 10 * 60_000);
  if (refus) return refus;
  const corps = (await lireJson(requete)) as Record<string, unknown> | null;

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
    if (!endpointPushValide(corps?.endpoint)) return erreur("Demande invalide.", 400);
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
