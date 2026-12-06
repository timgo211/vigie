// Côté serveur : un tour de vérification de toutes les veilles.
// Lancé toutes les 5 minutes par GitHub Actions (.github/workflows/veille.yml),
// qui appelle /api/veille/tourner.
import { envoyerPush, veilleConfiguree } from "./push.ts";
import { avionsAutour, bateauxAutour, trainsAutour } from "./sources-veille.ts";
import { noterVus, oublierVeille, toutesLesVeilles } from "./stockage-veilles.ts";
import { prochesDuLieu, tourDeVeille } from "./veille.ts";
import { suivreFavoris } from "./sources-favoris.ts";
import { alertesPassages } from "./sources-passages.ts";

export async function verifierVeilles() {
  const bilan = { veilles: 0, notifications: 0, erreurs: 0 };
  if (!(await veilleConfiguree())) return bilan;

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
      const tour = tourDeVeille(r, prochesDuLieu(r, avions, bateaux, trains), veille.vus, Date.now());
      // Favoris où qu'ils soient : décollage d'un avion, départ d'un bateau.
      const favoris = await suivreFavoris(r, veille.etats ?? {});
      // Passages visibles de l'ISS au-dessus du lieu (si demandé).
      const ciel = veille.vus === null ? { messages: [], vus: tour.vus } : await alertesPassages(r, tour.vus, Date.now()).catch(() => ({ messages: [], vus: tour.vus }));
      await noterVus(nom, veille, ciel.vus, favoris.etats);
      for (const m of [...favoris.messages, ...tour.messages, ...ciel.messages]) {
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
