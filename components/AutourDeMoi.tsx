"use client";
// Le panneau "Autour de moi" : choix du rayon, et la liste de tout ce qui
// passe dans ce rayon, du plus proche au plus loin.
import type { Avion } from "@/lib/avions.ts";
import type { Bateau } from "@/lib/bateaux.ts";
import type { Train } from "@/lib/trains-monde.ts";
import { formaterDistance } from "@/lib/distance.ts";

/** Les rayons proposés, en kilomètres. */
export const RAYONS_KM = [10, 25, 50, 100];

export type Proche =
  | { genre: "avion"; avion: Avion; distance: number }
  | { genre: "bateau"; bateau: Bateau; distance: number }
  | { genre: "train"; train: Train; distance: number };

type Props = {
  rayonKm: number;
  surRayon: (km: number) => void;
  proches: Proche[];
  /** Message si la position est inconnue (refus, attente…). */
  message: string | null;
  surChoix: (proche: Proche) => void;
  surFermer: () => void;
  /** Alertes activées ? */
  alertes: boolean;
  surAlertes: () => void;
  /** N'alerter que pour les favoris ? */
  favorisSeulement: boolean;
  surFavorisSeulement: (oui: boolean) => void;
  /** Phrase sous le bouton (ex. notifications refusées). */
  noteAlertes: string | null;
  /** Le lieu surveillé appli fermée, s'il y en a un. */
  veille: { rayonKm: number } | null;
  /** Dans l'appli Android : la surveillance suit le téléphone partout. */
  appli: boolean;
  surVeille: () => void;
  noteVeille: string | null;
  /** Ouvre l'historique des alertes reçues. */
  surHistorique: () => void;
  /** Ouvre les statistiques perso. */
  surStats: () => void;
};

/** On n'affiche pas plus de lignes que ça, pour garder la liste lisible. */
const LIGNES_MAX = 30;

export default function AutourDeMoi({
  rayonKm, surRayon, proches, message, surChoix, surFermer,
  alertes, surAlertes, favorisSeulement, surFavorisSeulement, noteAlertes,
  veille, appli, surVeille, noteVeille, surHistorique, surStats,
}: Props) {
  return (
    <section className="autour" aria-label="Autour de moi">
      <div className="autour-entete">
        <h2>Autour de moi</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <div className="autour-rayons" role="group" aria-label="Rayon">
        {RAYONS_KM.map((km) => (
          <button
            key={km}
            type="button"
            className={`filtre ${km === rayonKm ? "actif" : ""}`}
            aria-pressed={km === rayonKm}
            onClick={() => surRayon(km)}
          >
            {km} km
          </button>
        ))}
      </div>

      <div className="autour-alertes">
        <button
          type="button"
          className={`filtre ${alertes ? "actif" : ""}`}
          aria-pressed={alertes}
          onClick={surAlertes}
        >
          🔔 {alertes ? "Alertes activées" : "M'alerter"}
        </button>
        <button type="button" className="filtre" onClick={surHistorique}>🕘 Historique</button>
        <button type="button" className="filtre" onClick={surStats}>📊 Stats</button>
        {alertes && (
          <label>
            <input
              type="checkbox"
              checked={favorisSeulement}
              onChange={(e) => surFavorisSeulement(e.target.checked)}
            />
            Favoris seulement
          </label>
        )}
      </div>
      {noteAlertes && <p className="autour-note">{noteAlertes}</p>}
      {alertes && (
        <div className="autour-alertes">
          <button
            type="button"
            className={`filtre ${veille ? "actif" : ""}`}
            aria-pressed={veille !== null}
            onClick={surVeille}
          >
            {appli
              ? (veille ? `📍 Surveillance (${veille.rayonKm} km) · Arrêter` : "📍 Me prévenir partout, même appli fermée")
              : (veille ? `📍 Veille ici (${veille.rayonKm} km) · Arrêter` : "📍 Me prévenir ici, même appli fermée")}
          </button>
        </div>
      )}
      {noteVeille && <p className="autour-note">{noteVeille}</p>}

      {message ? (
        <p className="autour-message">{message}</p>
      ) : (
        <>
          <p className="autour-message">
            {proches.length === 0
              ? "Rien dans ce rayon pour l'instant."
              : `${proches.length} dans un rayon de ${rayonKm} km`}
          </p>
          <ul className="autour-liste">
            {proches.slice(0, LIGNES_MAX).map((p) => (
              <li key={p.genre === "avion" ? `a-${p.avion.hex}` : p.genre === "bateau" ? `b-${p.bateau.mmsi}` : `t-${p.train.id}`}>
                <button type="button" onClick={() => surChoix(p)}>
                  <span>
                    {p.genre === "avion"
                      ? `✈ ${p.avion.indicatif || p.avion.immatriculation || p.avion.hex}`
                      : p.genre === "bateau"
                        ? `⛴ ${p.bateau.nom ?? p.bateau.mmsi}`
                        : `🚆 ${p.train.nom}`}
                  </span>
                  <span className="autour-distance">{formaterDistance(p.distance)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
