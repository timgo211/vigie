// Notifications du téléphone (ou de l'ordinateur), côté navigateur.
// Utilisé seulement dans le navigateur (composants "use client").

/** Le navigateur sait-il afficher des notifications ? */
export function notificationsPossibles(): boolean {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

/**
 * Installe le service worker et demande la permission d'envoyer des notifications.
 * Renvoie true si on a le droit d'en envoyer.
 */
export async function preparerNotifications(): Promise<boolean> {
  if (!notificationsPossibles()) return false;
  try {
    await navigator.serviceWorker.register("/sw.js");
    if (Notification.permission === "granted") return true;
    if (Notification.permission === "denied") return false;
    return (await Notification.requestPermission()) === "granted";
  } catch (e) {
    console.error("Notifications indisponibles :", e);
    return false;
  }
}

/** Affiche une notification (ne fait rien si la permission manque). */
export async function notifier(titre: string, corps: string, etiquette: string): Promise<void> {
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
  avions: boolean; bateaux: boolean; favorisSeulement: boolean; favoris: string[];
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

/**
 * Abonne ce téléphone aux notifications du serveur et enregistre le lieu surveillé.
 * Renvoie null si tout va bien, sinon un message d'erreur à afficher.
 */
export async function activerVeille(reglages: Reglages): Promise<string | null> {
  if (!pushPossible()) {
    return "Ce navigateur ne reçoit pas les notifications appli fermée. Sur iPhone, installe d'abord Vigie sur l'écran d'accueil.";
  }
  const reponseCle = await fetch("/api/veille/cle");
  const { cle, erreur } = await reponseCle.json();
  if (!reponseCle.ok) return erreur ?? "Serveur indisponible.";
  if (!(await preparerNotifications())) return "Autorise les notifications de Vigie dans les réglages du téléphone.";

  const inscription = await navigator.serviceWorker.ready;
  const abonnement =
    (await inscription.pushManager.getSubscription()) ??
    (await inscription.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(cle) }));

  const reponse = await fetch("/api/veille", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ abonnement: abonnement.toJSON(), reglages }),
  });
  if (!reponse.ok) return (await reponse.json().catch(() => ({}))).erreur ?? "Impossible d'activer la veille.";
  return null;
}

/** Arrête la veille de ce téléphone. */
export async function arreterVeille(): Promise<void> {
  if (!pushPossible()) return;
  const inscription = await navigator.serviceWorker.getRegistration();
  const abonnement = await inscription?.pushManager.getSubscription();
  if (!abonnement) return;
  await fetch("/api/veille", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: abonnement.endpoint }),
  }).catch(() => {});
  await abonnement.unsubscribe();
}
