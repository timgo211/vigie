"use client";
// Les filtres de la carte : afficher ou cacher les avions et les bateaux.
// (Le filtre Trains viendra en semaine 4.)

export type Calques = { avions: boolean; bateaux: boolean };

type Props = {
  calques: Calques;
  surChangement: (calques: Calques) => void;
};

export default function Filtres({ calques, surChangement }: Props) {
  const bouton = (cle: keyof Calques, libelle: string) => (
    <button
      type="button"
      className={`filtre ${calques[cle] ? "actif" : ""}`}
      aria-pressed={calques[cle]}
      onClick={() => surChangement({ ...calques, [cle]: !calques[cle] })}
    >
      {libelle}
    </button>
  );

  return (
    <div className="filtres" role="group" aria-label="Filtres de la carte">
      {bouton("avions", "Avions")}
      {bouton("bateaux", "Bateaux")}
    </div>
  );
}
