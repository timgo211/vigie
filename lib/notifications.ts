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
