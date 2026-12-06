// Réglages de l'appli Android (Capacitor).
// L'appli est une "coquille" qui affiche le site Vigie en ligne : chaque
// mise à jour du site arrive donc dans l'appli sans la réinstaller.
// Il ne faut reconstruire l'appli que si on change ce fichier, le dossier
// android/ ou les modules Capacitor.
import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // Identifiant unique de l'appli (ne plus le changer : le Play Store s'en sert).
  appId: "io.github.timgo211.vigie",
  appName: "Vigie",
  // Petite page affichée seulement si le site ne répond pas du tout.
  webDir: "appli-hors-ligne",
  server: {
    url: "https://vigie-nqs0.onrender.com",
    // Liens qui restent dans l'appli (le reste s'ouvre dans le navigateur).
    allowNavigation: ["vigie-nqs0.onrender.com"],
  },
  android: {
    // Demandé par le module de position en arrière-plan : sinon, Android
    // coupe les positions au bout de 5 minutes appli fermée.
    useLegacyBridge: true,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_vigie",
      iconColor: "#f59e0b",
    },
  },
};

export default config;
