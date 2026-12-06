"use client";
// Le panneau "Filtres" : n'afficher qu'une compagnie, un type d'avion,
// un type de bateau ou un type de train.
import { GENRES_AVION, SANS_FILTRE, type FiltresDetail, type GenreAvion } from "@/lib/filtres.ts";

type Props = {
  filtres: FiltresDetail;
  surChangement: (f: FiltresDetail) => void;
  /** Types de bateaux et de trains vus sur la carte (pour remplir les menus). */
  typesBateaux: string[];
  typesTrains: string[];
  surFermer: () => void;
};

export default function FiltresPlus({ filtres, surChangement, typesBateaux, typesTrains, surFermer }: Props) {
  const changer = (modif: Partial<FiltresDetail>) => surChangement({ ...filtres, ...modif });
  // Garder dans le menu la valeur choisie, même si elle n'est plus sur la carte.
  const avec = (liste: string[], choisi: string) => (choisi && !liste.includes(choisi) ? [choisi, ...liste] : liste);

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
          Compagnie (code à 3 lettres, ex. AFR)
          <input
            value={filtres.compagnie} maxLength={3} placeholder="Toutes" autoCapitalize="characters"
            onChange={(e) => changer({ compagnie: e.target.value })}
          />
        </label>
        <label>
          Type d&apos;appareil (ex. A320, B77)
          <input
            value={filtres.typeAvion} maxLength={6} placeholder="Tous" autoCapitalize="characters"
            onChange={(e) => changer({ typeAvion: e.target.value })}
          />
        </label>
      </fieldset>
      <fieldset>
        <legend>⛴ Bateaux</legend>
        <label>
          Type
          <select value={filtres.typeBateau} onChange={(e) => changer({ typeBateau: e.target.value })}>
            <option value="">Tous</option>
            {avec(typesBateaux, filtres.typeBateau).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </fieldset>
      <fieldset>
        <legend>🚆 Trains</legend>
        <label>
          Type
          <select value={filtres.typeTrain} onChange={(e) => changer({ typeTrain: e.target.value })}>
            <option value="">Tous</option>
            {avec(typesTrains, filtres.typeTrain).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </fieldset>
      <p className="autour-note">Les filtres s&apos;appliquent aussi à la liste « Autour de moi » et aux alertes appli ouverte.</p>
      <button type="button" className="filtre" onClick={() => surChangement(SANS_FILTRE)}>Tout afficher</button>
    </section>
  );
}
