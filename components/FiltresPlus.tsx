"use client";
// Le panneau "Filtres" : n'afficher qu'une compagnie, un type d'avion,
// un type de bateau ou un type de train.
import { GENRES_AVION, NOMS_COMPAGNIES, SANS_FILTRE, type FiltresDetail, type GenreAvion } from "@/lib/filtres.ts";

type Props = {
  filtres: FiltresDetail;
  surChangement: (f: FiltresDetail) => void;
  /** Ce qui est chargé sur la carte, avec le nombre de chaque (pour remplir les menus). */
  compagnies: [string, number][];
  typesAvions: [string, number][];
  typesBateaux: [string, number][];
  typesTrains: [string, number][];
  surFermer: () => void;
};

export default function FiltresPlus({ filtres, surChangement, compagnies, typesAvions, typesBateaux, typesTrains, surFermer }: Props) {
  const changer = (modif: Partial<FiltresDetail>) => surChangement({ ...filtres, ...modif });
  // Garder dans le menu la valeur choisie, même si elle n'est plus sur la carte.
  const avec = (liste: [string, number][], choisi: string): [string, number][] =>
    (choisi && !liste.some(([v]) => v === choisi) ? [[choisi, 0], ...liste] : liste);
  /** Une liste déroulante remplie avec ce qui est sur la carte (et son nombre). */
  const menu = (valeur: string, liste: [string, number][], surChoix: (v: string) => void, tous: string, nom: (v: string) => string = (v) => v, vide = "rien sur la carte en ce moment") => (
    <>
      <select value={valeur} onChange={(e) => surChoix(e.target.value)}>
        <option value="">{tous}</option>
        {avec(liste, valeur).map(([v, n]) => <option key={v} value={v}>{nom(v)}{n ? ` (${n})` : ""}</option>)}
      </select>
      {liste.length === 0 && <span className="autour-note">Liste vide : {vide}. Déplace la carte ou dézoome.</span>}
    </>
  );

  return (
    <section className="filtres-plus" aria-label="Filtres détaillés">
      <div className="autour-entete">
        <h2>Filtres</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <fieldset>
        <legend>✈ Avions</legend>
        <label>
          Genre
          <select value={filtres.genreAvion} onChange={(e) => changer({ genreAvion: e.target.value as GenreAvion })}>
            {Object.entries(GENRES_AVION).map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}
          </select>
        </label>
        <label>
          Compagnie
          {menu(filtres.compagnie, compagnies, (v) => changer({ compagnie: v }), "Toutes", (v) => (NOMS_COMPAGNIES[v] ? `${NOMS_COMPAGNIES[v]} · ${v}` : v), "aucun vol de ligne sur la carte")}
        </label>
        <label>
          Type d&apos;appareil
          {menu(filtres.typeAvion, typesAvions, (v) => changer({ typeAvion: v }), "Tous", undefined, "aucun avion sur la carte")}
        </label>
      </fieldset>
      <fieldset>
        <legend>⛴ Bateaux</legend>
        <label>
          Type
          {menu(filtres.typeBateau, typesBateaux, (v) => changer({ typeBateau: v }), "Tous", undefined, "aucun bateau sur la carte (il n'y en a que près des côtes et des fleuves)")}
        </label>
      </fieldset>
      <fieldset>
        <legend>🚆 Trains</legend>
        <label>
          Type
          {menu(filtres.typeTrain, typesTrains, (v) => changer({ typeTrain: v }), "Tous", undefined, "aucun train en mouvement sur la carte (zoome davantage)")}
        </label>
      </fieldset>
      <p className="autour-note">Les filtres s&apos;appliquent aussi à la liste « Autour de moi » et aux alertes appli ouverte.</p>
      <button type="button" className="filtre" onClick={() => surChangement(SANS_FILTRE)}>Tout afficher</button>
    </section>
  );
}
