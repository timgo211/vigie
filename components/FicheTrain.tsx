// La fiche d'un train en mouvement (position estimée à partir des horaires).
import type { Train } from "@/lib/trains-monde.ts";
import FicheRepliee, { BoutonReduire } from "./FicheRepliee";

type Props = {
  train: Train;
  surFermer: () => void;
  replie: boolean;
  surReduire: () => void;
  surDeplier: () => void;
};

/** "14:05" */
function heure(ms: number): string {
  return new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export default function FicheTrain({ train, surFermer, replie, surReduire, surDeplier }: Props) {
  const retard = train.retardMin > 0 ? `+${train.retardMin} min` : train.tempsReel ? "à l'heure" : "horaire prévu";

  if (replie) {
    return (
      <FicheRepliee
        titre={train.nom}
        resume={`vers ${train.vers} · ${heure(train.arrivee)} · ${retard}`}
        surDeplier={surDeplier}
        surFermer={surFermer}
      />
    );
  }

  return (
    <aside className="fiche fiche-avion fiche-train" aria-label="Fiche du train">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <h2>{train.nom}</h2>
      <p className="fiche-note">{train.genre}</p>
      <dl>
        <dt>Depuis</dt><dd>{train.depuis} ({heure(train.depart)})</dd>
        <dt>Prochain arrêt</dt><dd>{train.vers} ({heure(train.arrivee)})</dd>
        <dt>Retard</dt>
        <dd className={train.retardMin > 0 ? "etat-retard" : "etat-ok"}>{retard}</dd>
      </dl>
      <p className="fiche-note fiche-petit">
        Position estimée d&apos;après les horaires{train.tempsReel ? " et les retards en direct" : ""} (source : Transitous).
        Pas un GPS : le train peut être un peu en avance ou en retard sur ce point.
      </p>
    </aside>
  );
}
