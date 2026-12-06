// Côté serveur : un tour de vérification de toutes les veilles.
// Lancé toutes les 5 minutes par la tâche planifiée Netlify
// (netlify/functions/veille.mts).
import { envoyerPush, veilleConfiguree } from "./push.ts";
import { avionsAutour, bateauxAutour, trainsAutour } from "./sources-veille.ts";
import { noterVus, oublierVeille, toutesLesVeilles } from "./stockage-veilles.ts";
import { prochesDuLieu, tourDeVeille } from "./veille.ts";

export async function verifierVeilles() {
  const bilan = { veilles: 0, notifications: 0, erreurs: 0 };
  if (!veilleConfiguree()) return bilan;

  for (const { nom, veille } of await toutesLesVeilles()) {
    bilan.veilles++;
    try {
      const r = veille.reglages;
      const [avions, bateaux, trains] = await Promise.all([
        r.avions ? avionsAutour(r) : [],
        // Bateaux indisponibles : on continue avec les avions.
        r.bateaux ? bateauxAutour(r).catch(() => []) : [],
        r.trains ? trainsAutour(r).catch(() => []) : [],
      ]);
      const { messages, vus } = tourDeVeille(r, prochesDuLieu(r, avions, bateaux, trains), veille.vus, Date.now());
      await noterVus(nom, veille, vus);
      for (const m of messages) {
        const resultat = await envoyerPush(veille.abonnement, m.titre, m.corps, m.favori ? m.titre : "vigie-rayon");
        // Téléphone désabonné (appli désinstallée…) : on oublie cette veille.
        if (resultat === "perime") { await oublierVeille(nom); break; }
        bilan.notifications++;
      }
    } catch (e) {
      console.error("Veille :", e);
      bilan.erreurs++;
    }
  }
  return bilan;
}
