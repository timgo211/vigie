// Notifications du téléphone (ou de l'ordinateur), côté navigateur.
// Utilisé seulement dans le navigateur (composants "use client").

import { autorisationAppli, dansLAppli, notifierAppli } from "./appli.ts";

/** Le navigateur sait-il afficher des notifications ? */
export function notificationsPossibles(): boolean {
  if (dansLAppli()) return true;
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

/**
 * Explique comment autoriser les notifications à la main, selon le navigateur.
 * (Samsung Internet n'affiche parfois jamais la question.)
 */
export function aideNotifications(cas: "bloquees" | "sans-reponse"): string {
  const debut = cas === "bloquees"
    ? "Les notifications de Vigie sont bloquées."
    : "Le navigateur n'a pas affiché la demande de notifications.";
  const samsung = typeof navigator !== "undefined" && /SamsungBrowser/i.test(navigator.userAgent);
  const reglages = samsung
    ? "Dans Samsung Internet : ≡ → Paramètres → Sites et téléchargements → Notifications (mettre « Demander »), et ≡ → Paramètres → Notifications → Gérer les notifications des sites → Vigie sur Autoriser."
    : "Dans le navigateur : menu → Paramètres → Paramètres des sites (ou Autorisations du site) → Notifications → Vigie sur Autoriser.";
  return `${debut} ${reglages} Vérifie aussi Android → Paramètres → Applications → Vigie (et le navigateur) → Notifications activées. Puis ferme et rouvre Vigie, et réessaie.`;
}

/**
 * Installe le service worker et demande la permission d'envoyer des notifications.
 * Renvoie true si on a le droit d'en envoyer.
 */
export async function preparerNotifications(): Promise<boolean> {
  if (dansLAppli()) return autorisationAppli().catch(() => false);
  if (!notificationsPossibles()) return false;
  try {
    await navigator.serviceWorker.register("/sw.js");
    if (Notification.permission === "granted") return true;
    if (Notification.permission === "denied") return false;
    // Certains navigateurs ne répondent jamais : on n'attend pas plus de 20 s.
    const reponse = await Promise.race([
      Promise.resolve(Notification.requestPermission()),
      new Promise<string>((r) => setTimeout(() => r("sans-reponse"), 20_000)),
    ]);
    return reponse === "granted";
  } catch (e) {
    console.error("Notifications indisponibles :", e);
    return false;
  }
}

/** Affiche une notification (ne fait rien si la permission manque). */
export async function notifier(titre: string, corps: string, etiquette: string): Promise<void> {
  if (dansLAppli()) return notifierAppli(titre, corps);
  if (!notificationsPossibles() || Notification.permission !== "granted") return;
  try {
    const inscription = await navigator.serviceWorker.ready;
    // `tag` : une nouvelle notification de même étiquette remplace l'ancienne.
    await inscription.showNotification(titre, { body: corps, tag: etiquette, icon: "/avion.svg" });
  } catch (e) {
    console.error("Notification impossible :", e);
  }
}

// --- Alertes appli fermée ("veille") ---

/** Les réglages envoyés au serveur (même forme que ReglagesVeille). */
type Reglages = {
  latitude: number; longitude: number; rayonKm: number;
  avions: boolean; bateaux: boolean; trains: boolean; favorisSeulement: boolean; favoris: string[];
  calme: unknown; filtres: unknown;
};

/** Convertit la clé publique (texte base64url) dans le format attendu par le navigateur. */
function cleEnOctets(cle: string): Uint8Array<ArrayBuffer> {
  const base64 = (cle + "=".repeat((4 - (cle.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const brut = atob(base64);
  const octets = new Uint8Array(new ArrayBuffer(brut.length));
  for (let i = 0; i < brut.length; i++) octets[i] = brut.charCodeAt(i);
  return octets;
}

/** Le navigateur sait-il recevoir des notifications appli fermée ? */
export function pushPossible(): boolean {
  return notificationsPossibles() && "PushManager" in window;
}

/** Attend une promesse, mais pas plus de `ms` : sinon on lève une erreur lisible. */
function avecDelai<T>(promesse: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resoudre, rejeter) => {
    const minuteur = setTimeout(() => rejeter(new Error(message)), ms);
    promesse.then(
      (v) => { clearTimeout(minuteur); resoudre(v); },
      (e) => { clearTimeout(minuteur); rejeter(e); },
    );
  });
}

/**
 * Abonne ce téléphone aux notifications du serveur et enregistre le lieu surveillé.
 * Renvoie null si tout va bien, sinon un message d'erreur à afficher.
 * Chaque étape a un délai maximum : si le téléphone ne répond pas, on dit
 * laquelle a bloqué au lieu de rester sur « Activation… ».
 */
export async function activerVeille(
  reglages: Reglages,
  /** Appelée à chaque étape, pour afficher où on en est. */
  etape: (texte: string) => void = () => {},
): Promise<string | null> {
  if (!pushPossible()) {
    return "Ce navigateur ne reçoit pas les notifications appli fermée. Sur iPhone, installe d'abord Vigie sur l'écran d'accueil.";
  }
  try {
    // 1. La permission d'abord, tant que le toucher du bouton est « frais »
    //    (sinon certains navigateurs n'affichent pas la question).
    if (Notification.permission === "denied") return aideNotifications("bloquees");
    if (Notification.permission !== "granted") {
      etape("1/4 : demande d'autorisation des notifications…");
      const reponse = await avecDelai(
        Promise.resolve(Notification.requestPermission()),
        20_000,
        aideNotifications("sans-reponse"),
      );
      if (reponse !== "granted") return aideNotifications("bloquees");
    }

    // 2. La clé publique du serveur.
    etape("2/4 : contact du serveur…");
    const reponseCle = await avecDelai(fetch("/api/veille/cle"), 15_000, "Le serveur ne répond pas.");
    const { cle, erreur } = await reponseCle.json();
    if (!reponseCle.ok) return erreur ?? "Serveur indisponible.";

    // 3. Le service worker, installé et actif.
    etape("3/4 : préparation du téléphone…");
    await avecDelai(navigator.serviceWorker.register("/sw.js"), 15_000, "Le service worker ne s'installe pas. Recharge la page et réessaie.");
    const inscription = await avecDelai(navigator.serviceWorker.ready, 15_000, "Le service worker ne démarre pas. Recharge la page et réessaie.");

    etape("4/4 : abonnement aux notifications…");
    // 4. L'abonnement aux notifications (le navigateur contacte Google, Apple ou Mozilla).
    const abonnement = await avecDelai(
      (async () =>
        (await inscription.pushManager.getSubscription()) ??
        (await inscription.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(cle) })))(),
      20_000,
      "Le navigateur n'arrive pas à s'abonner aux notifications. Essaie avec Chrome.",
    );

    // 5. Enregistrer le lieu surveillé sur le serveur.
    const reponse = await avecDelai(
      fetch("/.netlify/functions/inscription-veille", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ abonnement: abonnement.toJSON(), reglages }),
      }),
      15_000,
      "Le serveur ne répond pas.",
    );
    if (!reponse.ok) return (await reponse.json().catch(() => ({}))).erreur ?? "Impossible d'activer la veille.";
    return null;
  } catch (e) {
    console.error("Veille :", e);
    return e instanceof Error ? e.message : "Impossible d'activer la veille.";
  }
}

/** Arrête la veille de ce téléphone. */
export async function arreterVeille(): Promise<void> {
  if (!pushPossible()) return;
  const inscription = await navigator.serviceWorker.getRegistration();
  const abonnement = await inscription?.pushManager.getSubscription();
  if (!abonnement) return;
  await fetch("/.netlify/functions/inscription-veille", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: abonnement.endpoint }),
  }).catch(() => {});
  await abonnement.unsubscribe();
}
