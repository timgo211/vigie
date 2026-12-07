"use client";
// Le panneau "Filtres" : n'afficher qu'une compagnie, un type d'avion,
// un type de bateau, de train ou de bus/tram/métro.
// Chaque menu montre TOUTES les options possibles, avec entre parenthèses le nombre visible sur la carte.
import { GENRES_AVION, NOMS_COMPAGNIES, NOMS_TYPES_AVION, SANS_FILTRE, type FiltresDetail, type GenreAvion } from "@/lib/filtres.ts";

type Props = {
  filtres: FiltresDetail;
  surChangement: (f: FiltresDetail) => void;
  /** Toutes les options de chaque menu, avec le nombre visible sur la carte (0 compris). */
  genres: Record<GenreAvion, number>;
  compagnies: [string, number][];
  typesAvions: [string, number][];
  typesBateaux: [string, number][];
  typesTrains: [string, number][];
  typesUrbains: [string, number][];
  surFermer: () => void;
};

export default function FiltresPlus({ filtres, surChangement, genres, compagnies, typesAvions, typesBateaux, typesTrains, typesUrbains, surFermer }: Props) {
  const changer = (modif: Partial<FiltresDetail>) => surChangement({ ...filtres, ...modif });
  // Garder dans le menu la valeur choisie, même si elle n'est dans aucune liste.
  const avec = (liste: [string, number][], choisi: string): [string, number][] =>
    (choisi && !liste.some(([v]) => v === choisi) ? [[choisi, 0], ...liste] : liste);
  const total = (liste: [string, number][]) => liste.reduce((s, [, n]) => s + n, 0);
  /** Une liste déroulante avec toutes les options et le nombre visible de chacune. */
  const menu = (valeur: string, liste: [string, number][], surChoix: (v: string) => void, tous: string, nom: (v: string) => string = (v) => v, nombreTous = total(liste)) => (
    <select value={valeur} onChange={(e) => surChoix(e.target.value)}>
      <option value="">{tous} ({nombreTous})</option>
      {avec(liste, valeur).map(([v, n]) => <option key={v} value={v}>{nom(v)} ({n})</option>)}
    </select>
  );

  return (
    <section className="filtres-plus" aria-label="Filtres détaillés">
      <div className="autour-entete">
        <h2>Filtres</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <p className="autour-note">Entre parenthèses : le nombre visible en ce moment dans la zone de la carte.</p>
      <fieldset>
        <legend>✈ Avions</legend>
        <label>
          Genre
          <select value={filtres.genreAvion} onChange={(e) => changer({ genreAvion: e.target.value as GenreAvion })}>
            {Object.entries(GENRES_AVION).map(([cle, nom]) => <option key={cle} value={cle}>{nom} ({genres[cle as GenreAvion] ?? 0})</option>)}
          </select>
        </label>
        <label>
          Compagnie
          {menu(filtres.compagnie, compagnies, (v) => changer({ compagnie: v }), "Toutes", (v) => (NOMS_COMPAGNIES[v] ? `${NOMS_COMPAGNIES[v]} · ${v}` : v), genres.tous)}
        </label>
        <label>
          Type d&apos;appareil
          {menu(filtres.typeAvion, typesAvions, (v) => changer({ typeAvion: v }), "Tous", (v) => (NOMS_TYPES_AVION[v] ? `${NOMS_TYPES_AVION[v]} · ${v}` : v), genres.tous)}
        </label>
      </fieldset>
      <fieldset>
        <legend>⛴ Bateaux</legend>
        <label>
          Type
          {menu(filtres.typeBateau, typesBateaux, (v) => changer({ typeBateau: v }), "Tous")}
        </label>
        {total(typesBateaux) === 0 && <span className="autour-note">Aucun bateau ici : il n&apos;y en a que près des côtes et des fleuves.</span>}
      </fieldset>
      <fieldset>
        <legend>🚆 Trains</legend>
        <label>
          Type
          {menu(filtres.typeTrain, typesTrains, (v) => changer({ typeTrain: v }), "Tous")}
        </label>
        {total(typesTrains) === 0 && <span className="autour-note">Les trains en mouvement s&apos;affichent à partir d&apos;un zoom moyen (pays ou région).</span>}
      </fieldset>
      <fieldset>
        <legend>🚌 Bus, tram, métro</legend>
        <label>
          Type
          {menu(filtres.typeUrbain ?? "", typesUrbains, (v) => changer({ typeUrbain: v }), "Tous")}
        </label>
        {total(typesUrbains) === 0 && <span className="autour-note">Active « Bus, tram, métro » et zoome sur une ville pour les voir.</span>}
      </fieldset>
      <p className="autour-note">Les filtres s&apos;appliquent aussi à la liste « Autour de moi » et aux alertes. Les filtres des satellites et des fusées sont dans 🪐 Espace.</p>
      <button type="button" className="filtre" onClick={() => surChangement(SANS_FILTRE)}>Tout afficher</button>
    </section>
  );
}
