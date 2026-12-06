"use client";
// Les filtres de la carte : afficher ou cacher les avions et les bateaux,
// et le bouton du mode "autour de moi".
// Les trains montrent les gares (à partir d'un zoom suffisant) et leurs départs.

import Installer from "./Installer";

export type Calques = { avions: boolean; bateaux: boolean; trains: boolean };

type Props = {
  calques: Calques;
  surChangement: (calques: Calques) => void;
  autourActif: boolean;
  surAutour: () => void;
};

export default function Filtres({ calques, surChangement, autourActif, surAutour }: Props) {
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
      {bouton("trains", "Trains")}
      <button
        type="button"
        className={`filtre filtre-autour ${autourActif ? "actif" : ""}`}
        aria-pressed={autourActif}
        onClick={surAutour}
      >
        Autour de moi
      </button>
      <Installer />
    </div>
  );
}
