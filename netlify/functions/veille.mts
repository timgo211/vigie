// Tâche planifiée Netlify : toutes les 5 minutes, vérifier les veilles
// (alertes appli fermée). Elle ne tourne que sur le site publié.
// Pour la lancer à la main : Netlify → Logs → Functions → veille → « Run now ».
import type { Config } from "@netlify/functions";
import { verifierVeilles } from "../../lib/verifier-veilles.ts";

export default async () => {
  const bilan = await verifierVeilles();
  console.log("Veille :", JSON.stringify(bilan));
};

export const config: Config = {
  // Toutes les 5 minutes (choix fait pour rester dans le palier gratuit).
  schedule: "*/5 * * * *",
};
