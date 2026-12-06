// La fiche d'un train en mouvement (position estimée à partir des horaires).
"use client";
import type { DetailsTrain, Train } from "@/lib/trains-monde.ts";
import FicheRepliee, { BoutonPartager, BoutonReduire, BoutonsVue } from "./FicheRepliee";

type Props = {
  train: Train;
  /** Détails (opérateur, arrêts…) chargés par la carte, null en attendant. */
  details: DetailsTrain | null;
  surFermer: () => void;
  replie: boolean;
  surReduire: () => void;
  surDeplier: () => void;
  /** Vue spéciale en cours : 3D de l'extérieur ou cockpit (à bord). */
  vue?: "3d" | "cockpit" | null;
  surVue?: (v: "3d" | "cockpit") => void;
};

/** "14:05" */
function heure(ms: number): string {
  return new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export default function FicheTrain({ train, details, surFermer, replie, surReduire, surDeplier, vue, surVue }: Props) {

  const retard = train.retardMin > 0 ? `+${train.retardMin} min` : train.tempsReel ? "à l'heure" : "horaire prévu";

  if (replie) {
    return (
      <FicheRepliee
        titre={train.nom}
        resume={`vers ${train.vers} · ${heure(train.arrivee)} · ${retard}${train.vitesseKmh !== null ? ` · ~${train.vitesseKmh} km/h` : ""}`}
        surDeplier={surDeplier}
        surFermer={surFermer}
      />
    );
  }

  return (
    <aside className="fiche fiche-avion fiche-train" aria-label="Fiche du train">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <BoutonPartager
        titre={train.nom}
        parametres={{ train: train.id, lat: train.latitude.toFixed(3), lon: train.longitude.toFixed(3) }}
      />
      <h2>{train.nom}</h2>
      <p className="fiche-note">{train.genre}</p>
      {details?.supprime && <p className="fiche-note etat-supprime">Train supprimé</p>}
      <dl>
        {details?.operateur && (<><dt>Opérateur</dt><dd>{details.operateur}</dd></>)}
        {details?.ligne && details.ligne !== train.nom && (<><dt>Ligne</dt><dd>{details.ligne}</dd></>)}
        {(details?.origine || details?.terminus) && (<><dt>Trajet</dt><dd>{details.origine} → {details.terminus}</dd></>)}
        <dt>Depuis</dt><dd>{train.depuis} ({heure(train.depart)})</dd>
        <dt>Prochain arrêt</dt><dd>{train.vers} ({heure(train.arrivee)})</dd>
        {train.vitesseKmh !== null && (<><dt>Vitesse</dt><dd>~{train.vitesseKmh} km/h <span className="fiche-petit">(moyenne estimée)</span></dd></>)}
        <dt>Retard</dt>
        <dd className={train.retardMin > 0 ? "etat-retard" : "etat-ok"}>{retard}</dd>
        {details?.velos !== null && details?.velos !== undefined && (<><dt>Vélos</dt><dd>{details.velos ? "acceptés" : "non"}</dd></>)}
      </dl>
      {details && details.alertes.length > 0 && (
        <ul className="gare-alertes">{details.alertes.map((a) => <li key={a}><strong>{a}</strong></li>)}</ul>
      )}
      {details && details.arrets.length > 0 && (
        <table className="gare-departs train-arrets">
          <thead><tr><th>Arrêt</th><th>Heure</th><th>Voie</th></tr></thead>
          <tbody>
            {details.arrets.map((a, i) => (
              <tr key={`${a.nom}-${i}`} className={a.heure !== null && a.heure < Date.now() ? "arret-passe" : ""}>
                <td>{a.nom}</td>
                <td className={a.supprime ? "etat-supprime" : a.retardMin > 0 ? "etat-retard" : ""}>
                  {a.supprime ? "supprimé" : a.heure !== null ? heure(a.heure) : "—"}
                  {!a.supprime && a.retardMin > 0 ? ` (+${a.retardMin})` : ""}
                </td>
                <td>{a.voie ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="fiche-note fiche-petit">
        Position estimée d&apos;après les horaires{train.tempsReel ? " et les retards en direct" : ""} (source : Transitous).
        Pas un GPS : le train peut être un peu en avance ou en retard sur ce point.
      </p>
      {surVue && <BoutonsVue vue={vue ?? null} surVue={surVue} />}
    </aside>
  );
}
