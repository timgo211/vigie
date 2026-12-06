// Côté serveur : un tour de vérification de toutes les veilles.
// Lancé toutes les 5 minutes par GitHub Actions (.github/workflows/veille.yml),
// qui appelle /api/veille/tourner.
import { envoyerPush, veilleConfiguree } from "./push.ts";
import { avionsAutour, bateauxAutour, trainsAutour } from "./sources-veille.ts";
import { noterVus, oublierVeille, toutesLesVeilles } from "./stockage-veilles.ts";
import { prochesDuLieu, tourDeVeille } from "./veille.ts";
import { suivreFavoris } from "./sources-favoris.ts";
import { alertesPassages } from "./sources-passages.ts";
import { instantane, lieuReplay } from "./replay.ts";
import { enregistrerInstantane, lieuxReplay } from "./stockage-replay.ts";
import { lireReglages } from "./veille.ts";

export async function verifierVeilles() {
  const bilan = { veilles: 0, notifications: 0, erreurs: 0, replays: 0 };
  if (!(await veilleConfiguree())) return bilan;

  const lieuxPhotographies = new Set<string>();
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
      // Replay : une photo de la zone toutes les 5 minutes (une seule par lieu).
      const lieu = lieuReplay(r);
      if (!lieuxPhotographies.has(lieu)) {
        lieuxPhotographies.add(lieu);
        await enregistrerInstantane(lieu, instantane(Date.now(), r, r.rayonKm, avions, bateaux, trains)).catch((e) => console.error("Replay :", e));
      }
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
  // Lieux de replay demandés depuis l'appli (sans veille dessus) : une photo aussi.
  for (const l of await lieuxReplay().catch(() => [])) {
    const lieu = lieuReplay(l);
    if (lieuxPhotographies.has(lieu)) continue;
    lieuxPhotographies.add(lieu);
    const r = lireReglages({ latitude: l.latitude, longitude: l.longitude, rayonKm: l.rayonKm });
    if (!r) continue;
    try {
      const [avions, bateaux, trains] = await Promise.all([
        avionsAutour(r).catch(() => []), bateauxAutour(r).catch(() => []), trainsAutour(r).catch(() => []),
      ]);
      await enregistrerInstantane(lieu, instantane(Date.now(), r, r.rayonKm, avions, bateaux, trains));
      bilan.replays++;
    } catch (e) {
      console.error("Replay :", e);
    }
  }
  return bilan;
}
