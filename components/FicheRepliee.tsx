// La fiche "réduite" : un petit bandeau en bas (ou en haut à droite sur
// ordinateur) qui laisse la carte libre pendant qu'on navigue.
// Un toucher sur le bandeau rouvre la fiche complète.

type Props = {
  /** Le nom affiché en gras (indicatif, nom du bateau, gare…). */
  titre: string;
  /** Une ligne courte sous le titre (altitude, vitesse…). */
  resume: string;
  surDeplier: () => void;
  surFermer: () => void;
};

export default function FicheRepliee({ titre, resume, surDeplier, surFermer }: Props) {
  return (
    <aside className="fiche fiche-repliee" aria-label="Fiche réduite">
      <button className="fiche-deplier" onClick={surDeplier} aria-label={`Afficher les détails de ${titre}`}>
        <span className="fiche-deplier-texte">
          <strong>{titre}</strong>
          <span>{resume}</span>
        </span>
        <span className="fiche-deplier-fleche">▲ Détails</span>
      </button>
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
    </aside>
  );
}

/** Le bouton "réduire" (▼) en haut des fiches complètes. */
export function BoutonReduire({ surReduire }: { surReduire: () => void }) {
  return (
    <button className="fiche-reduire" onClick={surReduire} aria-label="Réduire la fiche" title="Réduire pour voir la carte">
      ▾
    </button>
  );
}
