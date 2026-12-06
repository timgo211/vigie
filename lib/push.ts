// Côté serveur : envoyer une notification "push" à un téléphone.
// Les clés VAPID identifient Vigie auprès des services de notification
// (Google, Apple, Mozilla). Deux possibilités :
//  - les mettre dans VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (créées avec
//    `npx web-push generate-vapid-keys`) ;
//  - sinon, Vigie les crée tout seul la première fois et les garde dans son
//    stockage (lib/boite.ts) : rien à recopier à la main.
import { generateVAPIDKeys, sendNotification, setVapidDetails } from "web-push";
import { boite, stockageDurable } from "./boite.ts";
import type { Abonnement } from "./stockage-veilles.ts";

type Cles = { publicKey: string; privateKey: string };
let cles: Cles | null = null;

/** Les clés VAPID (variables d'environnement, ou stockage), ou null si impossible. */
export async function clesVapid(): Promise<Cles | null> {
  if (cles) return cles;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cles = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else if (stockageDurable()) {
    const b = boite("reglages");
    cles = await b.lire<Cles>("vapid");
    if (!cles) {
      cles = generateVAPIDKeys();
      await b.ecrire("vapid", cles);
    }
  } else {
    return null; // Sans stockage durable, des clés recréées à chaque redémarrage ne servent à rien.
  }
  setVapidDetails(
    // Un contact exigé par les services de notification : l'adresse du site suffit.
    process.env.VAPID_SUJET ?? "https://github.com/timgo211/vigie",
    cles.publicKey,
    cles.privateKey,
  );
  return cles;
}

/** Tout ce qu'il faut pour la veille est-il configuré ? */
export async function veilleConfiguree(): Promise<boolean> {
  return stockageDurable() && (await clesVapid().catch(() => null)) !== null;
}

/**
 * Envoie une notification. Renvoie "perime" si le téléphone s'est désabonné
 * (l'appli a été désinstallée, par exemple) : il faut alors oublier la veille.
 */
export async function envoyerPush(abonnement: Abonnement, titre: string, corps: string, etiquette: string) {
  await clesVapid();
  try {
    await sendNotification(abonnement, JSON.stringify({ titre, corps, etiquette }), { TTL: 600 });
    return "ok" as const;
  } catch (e) {
    const statut = (e as { statusCode?: number }).statusCode;
    if (statut === 404 || statut === 410) return "perime" as const;
    throw e;
  }
}
