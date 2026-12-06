// La fiche d'un bateau, affichée quand on clique dessus.
import type { Bateau } from "@/lib/bateaux.ts";

type Props = {
  bateau: Bateau;
  surFermer: () => void;
  /** Est-ce un favori ? (étoile pleine) */
  favori: boolean;
  surFavori: () => void;
};

/** Affiche une valeur, ou un tiret si elle est inconnue. */
function ou(valeur: string | number | null, unite = ""): string {
  if (valeur === null || valeur === "") return "—";
  return typeof valeur === "number" ? `${valeur.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${unite}` : valeur;
}

export default function FicheBateau({ bateau, surFermer, favori, surFavori }: Props) {
  return (
    <aside className="fiche" aria-label="Fiche du bateau">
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
      <h2>{bateau.nom ?? "Nom inconnu"}</h2>
      <dl>
        <dt>Type</dt><dd>{ou(bateau.type)}</dd>
        <dt>MMSI</dt><dd>{bateau.mmsi}</dd>
        <dt>Vitesse</dt><dd>{ou(bateau.vitesse, " nœuds")}</dd>
        <dt>Cap</dt><dd>{ou(bateau.cap, "°")}</dd>
        <dt>Destination</dt><dd>{ou(bateau.destination)}</dd>
      </dl>
    </aside>
  );
}
