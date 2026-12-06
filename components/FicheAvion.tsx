// La fiche d'un avion, affichée quand on clique dessus.
import type { Avion } from "@/lib/avions.ts";

type Props = {
  avion: Avion;
  surFermer: () => void;
  /** Est-ce un favori ? (étoile pleine) */
  favori: boolean;
  surFavori: () => void;
};

/** Affiche une valeur, ou un tiret si elle est inconnue. */
function ou(valeur: string | number | null, unite = ""): string {
  if (valeur === null || valeur === "") return "—";
  return typeof valeur === "number" ? `${Math.round(valeur).toLocaleString("fr-FR")}${unite}` : valeur;
}

export default function FicheAvion({ avion, surFermer, favori, surFavori }: Props) {
  const altitude = avion.altitude === "sol" ? "Au sol" : ou(avion.altitude, " ft");

  return (
    <aside className="fiche" aria-label="Fiche de l'avion">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <button
        className={`fiche-etoile ${favori ? "actif" : ""}`}
        onClick={surFavori}
        aria-pressed={favori}
        aria-label={favori ? "Retirer des favoris" : "Ajouter aux favoris"}
        title={favori ? "Retirer des favoris" : "Ajouter aux favoris (alerte quand il approche)"}
      >
        {favori ? "★" : "☆"}
      </button>
      <h2>{avion.indicatif || "Indicatif inconnu"}</h2>
      <dl>
        <dt>Immatriculation</dt><dd>{ou(avion.immatriculation)}</dd>
        <dt>Type</dt><dd>{ou(avion.type)}</dd>
        <dt>Altitude</dt><dd>{altitude}</dd>
        <dt>Vitesse</dt><dd>{ou(avion.vitesse, " nœuds")}</dd>
        <dt>Cap</dt><dd>{ou(avion.cap, "°")}</dd>
      </dl>
    </aside>
  );
}
