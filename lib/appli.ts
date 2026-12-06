// Ce qui ne sert que dans l'appli Android (Capacitor).
// Dans un navigateur normal, dansLAppli() renvoie false et rien d'autre ne sert.
//
// Appli fermée, Android garde Vigie éveillée grâce à une notification
// permanente (« Vigie surveille autour de toi ») : on reçoit la position du
// téléphone, et au plus une fois par minute on demande au serveur ce qui vient
// d'entrer dans le rayon. Les alertes sont des notifications de l'appli
// elle-même : pas besoin du navigateur, ni de compte Google/Firebase.
import { ajouterHistorique } from "./historique.ts";
import { Capacitor, CapacitorHttp, registerPlugin } from "@capacitor/core";
import type { BackgroundGeolocationPlugin } from "@capacitor-community/background-geolocation";
import { ecrire, lire } from "./memoire-appareil.ts";
import type { MessageAlerte } from "./alertes.ts";
import type { DejaVus, ReglagesVeille } from "./veille.ts";

/** Sommes-nous dans l'appli Android (et pas dans un navigateur) ? */
export function dansLAppli(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

/** Les réglages de surveillance, sans la position (elle vient du téléphone). */
export type ReglagesAppli = Omit<ReglagesVeille, "latitude" | "longitude">;

/** Pas plus d'une vérification par minute (batterie et serveur). */
const ENTRE_DEUX_TOURS_MS = 60_000;
const CLE_REGLAGES = "vigie-surveillance-appli";
const CLE_VUS = "vigie-vus-appli";
/** Dernier état connu des favoris (au sol / en vol…), pour les alertes de départ. */
const CLE_ETATS = "vigie-etats-favoris-appli";

/** Demande (si besoin) le droit d'afficher des notifications. */
export async function autorisationAppli(): Promise<boolean> {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  let etat = await LocalNotifications.checkPermissions();
  if (etat.display !== "granted") etat = await LocalNotifications.requestPermissions();
  return etat.display === "granted";
}

/** Affiche une notification de l'appli. */
export async function notifierAppli(titre: string, corps: string): Promise<void> {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.schedule({
      notifications: [{ id: Math.floor(Math.random() * 2_000_000_000), title: titre, body: corps, smallIcon: "ic_stat_vigie" }],
    });
  } catch (e) {
    console.error("Notification impossible :", e);
  }
}

const Position = registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation");
let idSurveillance: string | null = null;
let reglagesCourants: ReglagesAppli | null = null;
let dernierTour = 0;
let surProbleme: (texte: string) => void = () => {};

/** Une vérification : ce qui vient d'entrer dans le rayon autour de moi. */
async function tour(latitude: number, longitude: number) {
  const maintenant = Date.now();
  if (!reglagesCourants || maintenant - dernierTour < ENTRE_DEUX_TOURS_MS) return;
  dernierTour = maintenant;
  try {
    // CapacitorHttp passe par Android : il marche aussi appli fermée,
    // là où un fetch() normal serait ralenti au bout de 5 minutes.
    const reponse = await CapacitorHttp.post({
      url: `${window.location.origin}/api/autour`,
      headers: { "Content-Type": "application/json" },
      data: {
        reglages: { ...reglagesCourants, latitude: Number(latitude.toFixed(4)), longitude: Number(longitude.toFixed(4)) },
        vus: lire<DejaVus>(CLE_VUS, null),
        etats: lire<Record<string, string>>(CLE_ETATS, {}),
      },
    });
    if (reponse.status !== 200) return;
    const { messages, vus, etats } = reponse.data as { messages: MessageAlerte[]; vus: Record<string, number>; etats?: Record<string, string> };
    ecrire(CLE_VUS, vus);
    if (etats) ecrire(CLE_ETATS, etats);
    for (const m of messages) await notifierAppli(m.titre, m.corps);
    ajouterHistorique(messages);
  } catch (e) {
    console.error("Surveillance :", e);
  }
}

/**
 * Lance (ou met à jour) la surveillance autour de moi, même appli fermée.
 * Renvoie un message d'erreur, ou null si tout va bien.
 */
export async function demarrerSurveillance(
  reglages: ReglagesAppli,
  probleme: (texte: string) => void = () => {},
): Promise<string | null> {
  surProbleme = probleme;
  if (!(await autorisationAppli())) {
    return "Autorise les notifications : Paramètres Android → Applications → Vigie → Notifications.";
  }
  // Changement de rayon ou de filtres : on repart de zéro (pas d'avalanche d'alertes).
  if (reglagesCourants && JSON.stringify(reglagesCourants) !== JSON.stringify(reglages)) {
    if (reglagesCourants.rayonKm !== reglages.rayonKm) ecrire(CLE_VUS, null);
  }
  reglagesCourants = reglages;
  ecrire(CLE_REGLAGES, reglages);
  if (idSurveillance) return null;

  idSurveillance = await Position.addWatcher(
    {
      backgroundTitle: "Vigie surveille autour de toi",
      backgroundMessage: "Tu seras prévenu de ce qui entre dans ton rayon.",
      requestPermissions: true,
      stale: false,
      distanceFilter: 0,
    },
    (position, erreur) => {
      if (erreur) {
        if (erreur.code === "NOT_AUTHORIZED") {
          surProbleme("Vigie n'a pas accès à ta position : Paramètres Android → Applications → Vigie → Autorisations → Position.");
        }
        return;
      }
      if (position) tour(position.latitude, position.longitude);
    },
  );
  return null;
}

/** Arrête la surveillance (la notification permanente disparaît). */
export async function arreterSurveillance(): Promise<void> {
  ecrire(CLE_REGLAGES, null);
  ecrire(CLE_VUS, null);
  reglagesCourants = null;
  if (idSurveillance) {
    const id = idSurveillance;
    idSurveillance = null;
    await Position.removeWatcher({ id }).catch(() => {});
  }
}

/** Au lancement de l'appli : reprendre la surveillance si elle était active. */
export function surveillanceEnregistree(): ReglagesAppli | null {
  return lire<ReglagesAppli | null>(CLE_REGLAGES, null);
}
