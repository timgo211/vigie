"use client";
// Les filtres de la carte : afficher ou cacher les avions et les bateaux,
// et le bouton du mode "autour de moi".
// Les trains montrent les gares (à partir d'un zoom suffisant) et leurs départs.

import Installer from "./Installer";

/** urbains : bus, trams et métros (à partir du zoom 11, jamais dans les alertes). */
export type Calques = { avions: boolean; bateaux: boolean; trains: boolean; urbains: boolean };

type Props = {
  calques: Calques;
  surChangement: (calques: Calques) => void;
  autourActif: boolean;
  surAutour: () => void;
  /** Ouvre le panneau des filtres détaillés (compagnie, types…). */
  surFiltresPlus: () => void;
  /** Un filtre détaillé est-il actif ? (le bouton est alors mis en avant) */
  filtresPlusActifs: boolean;
  /** Ouvre les paramètres (thème, heure calme). */
  surParametres: () => void;
  /** Météo (radar de pluie et vent) affichée ? */
  meteo: boolean;
  surMeteo: () => void;
  /** Ouvre le mode « ce que je vois » (pointer le téléphone vers le ciel). */
  surCiel: () => void;
  /** Ouvre la vue « Espace » (la Terre, la Lune, les planètes, les satellites). */
  surEspace: () => void;
  /** Ouvre le menu des outils (Spotter, replay, classement). */
  surOutils?: () => void;
  /** Nombre de sources de données en panne (voyant sur ⚙). */
  pannes?: number;
};

export default function Filtres({ calques, surChangement, autourActif, surAutour, surFiltresPlus, filtresPlusActifs, surParametres, meteo, surMeteo, surCiel, surEspace, surOutils, pannes = 0 }: Props) {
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
      {bouton("urbains", "Bus, tram, métro")}
      <button
        type="button"
        className={`filtre filtre-autour ${autourActif ? "actif" : ""}`}
        aria-pressed={autourActif}
        onClick={surAutour}
      >
        Autour de moi
      </button>
      <button
        type="button"
        className={`filtre ${filtresPlusActifs ? "filtre-plus-actif" : ""}`}
        onClick={surFiltresPlus}
      >
        {filtresPlusActifs ? "🔎 Filtres (actifs)" : "🔎 Filtres"}
      </button>
      <button type="button" className={`filtre ${meteo ? "actif" : ""}`} aria-pressed={meteo} onClick={surMeteo}>🌧 Météo</button>
      <button type="button" className="filtre" onClick={surCiel}>🔭 Ciel</button>
      <button type="button" className="filtre" onClick={surEspace}>🪐 Espace</button>
      {surOutils && <button type="button" className="filtre" onClick={surOutils}>🧰 Outils</button>}
      <button type="button" className={`filtre ${pannes ? "filtre-panne" : ""}`} onClick={surParametres} aria-label={pannes ? `Paramètres : ${pannes} source(s) en panne` : "Paramètres"}>
        ⚙{pannes ? ` ⚠ ${pannes}` : ""}
      </button>
      <Installer />
    </div>
  );
}
