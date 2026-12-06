// La fiche "réduite" : un petit bandeau en bas (ou en haut à droite sur
// ordinateur) qui laisse la carte libre pendant qu'on navigue.
// Un toucher sur le bandeau rouvre la fiche complète.
import { useState } from "react";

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

/**
 * Le bouton "partager" (🔗) : envoie un lien qui rouvre Vigie sur cet élément.
 * Sur téléphone, il ouvre le menu de partage ; sinon, il copie le lien.
 */
export function BoutonPartager({ titre, parametres }: { titre: string; parametres: Record<string, string | number> }) {
  const [copie, setCopie] = useState(false);
  async function partager() {
    const adresse = new URL("/", window.location.origin);
    for (const [cle, valeur] of Object.entries(parametres)) adresse.searchParams.set(cle, String(valeur));
    const lien = adresse.toString();
    try {
      if (navigator.share) return await navigator.share({ title: `Vigie : ${titre}`, url: lien });
      await navigator.clipboard.writeText(lien);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      // Partage annulé : rien à faire.
    }
  }
  return (
    <button className="fiche-partager" onClick={partager} aria-label="Partager" title={copie ? "Lien copié" : "Partager un lien"}>
      {copie ? "✓" : "🔗"}
    </button>
  );
}

/** Les boutons "Vue 3D" (de l'extérieur) et "Cockpit" (à bord) des fiches. */
export function BoutonsVue({ vue, surVue }: { vue: "3d" | "cockpit" | null; surVue: (v: "3d" | "cockpit") => void }) {
  return (
    <div className="boutons-vue">
      <button type="button" className={`filtre ${vue === "3d" ? "actif" : ""}`} aria-pressed={vue === "3d"} onClick={() => surVue("3d")}>
        {vue === "3d" ? "Quitter la 3D" : "🏔 Vue 3D"}
      </button>
      <button type="button" className={`filtre ${vue === "cockpit" ? "actif" : ""}`} aria-pressed={vue === "cockpit"} onClick={() => surVue("cockpit")}>
        {vue === "cockpit" ? "Quitter le cockpit" : "🧑‍✈️ Vue cockpit"}
      </button>
    </div>
  );
}
