// Côté serveur : envoyer une notification "push" à un téléphone.
// Les clés VAPID identifient Vigie auprès des services de notification
// (Google, Apple, Mozilla). Elles se créent gratuitement avec :
//   npx web-push generate-vapid-keys
import { sendNotification, setVapidDetails } from "web-push";
import type { Abonnement } from "./stockage-veilles.ts";

/** Tout ce qu'il faut pour la veille est-il configuré ? */
export function veilleConfiguree(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let pret = false;
function preparer() {
  if (pret) return;
  setVapidDetails(
    // Un contact exigé par les services de notification : l'adresse du site suffit.
    process.env.VAPID_SUJET ?? "https://vigie-ten-xi.vercel.app",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  pret = true;
}

/**
 * Envoie une notification. Renvoie "perime" si le téléphone s'est désabonné
 * (l'appli a été désinstallée, par exemple) : il faut alors oublier la veille.
 */
export async function envoyerPush(abonnement: Abonnement, titre: string, corps: string, etiquette: string) {
  preparer();
  try {
    await sendNotification(abonnement, JSON.stringify({ titre, corps, etiquette }), { TTL: 600 });
    return "ok" as const;
  } catch (e) {
    const statut = (e as { statusCode?: number }).statusCode;
    if (statut === 404 || statut === 410) return "perime" as const;
    throw e;
  }
}
