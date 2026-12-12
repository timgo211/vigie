"use client";
// L'onglet « Historique » de la fiche d'un avion, d'un bateau ou d'un train.
// - Bateau : escales et trajets des 30 derniers jours (Open Waters).
// - Tous : les trajets que Vigie a vus lui-même, gardés sur ce téléphone.
// Chaque trajet peut être affiché sur la carte.
import { chargerJSON } from "@/lib/charger.ts";
import { useEffect, useState } from "react";
import { escales, trajetsEntreEscales, type Carnet, type Escale, type PointDate, type TrajetVu } from "@/lib/carnet.ts";
import { lire } from "@/lib/memoire-appareil.ts";

type Props = {
  genre: "avion" | "bateau" | "train";
  /** Identifiant dans le carnet, ex. "a-3c6444". */
  idCarnet: string;
  mmsi?: number;
  /** Ports connus (pour nommer les escales). */
  ports: { nom: string; latitude: number; longitude: number }[];
  /** Montre (ou cache, avec null) un trajet passé sur la carte. */
  surVoir: (points: [number, number][] | null) => void;
};

/** "lun. 6 déc., 14:05" */
function date(ms: number): string {
  return new Date(ms).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function duree(ms: number): string {
  const h = Math.floor(ms / 3600_000), m = Math.round((ms % 3600_000) / 60_000);
  return h >= 24 ? `${Math.round(h / 24)} j` : h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

export default function HistoriqueTrajets({ genre, idCarnet, mmsi, ports, surVoir }: Props) {
  const [vus, setVus] = useState<TrajetVu[]>([]);
  const [bateau, setBateau] = useState<{ escales: Escale[]; trajets: TrajetVu[] } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [affiche, setAffiche] = useState<string | null>(null);

  // Le carnet de ce téléphone.
  useEffect(() => {
    setVus(lire<Carnet>("vigie-carnet", {})[idCarnet]?.trajets ?? []);
  }, [idCarnet]);

  // Bateau : son historique des 30 derniers jours.
  useEffect(() => {
    if (genre !== "bateau" || !mmsi) return;
    let actif = true;
    setBateau(null);
    setErreur(null);
    chargerJSON(`/api/historique-bateau?mmsi=${mmsi}`)
      .then((d: { points?: PointDate[]; vitesses?: (number | null)[]; erreur?: string }) => {
        if (!actif) return;
        if (!d.points) throw new Error(d.erreur);
        const liste = escales(d.points, d.vitesses ?? [], ports);
        setBateau({ escales: liste.reverse(), trajets: trajetsEntreEscales(d.points, [...liste].reverse()) });
      })
      .catch((e) => actif && setErreur(e instanceof Error && e.message ? e.message : "Historique indisponible."));
    return () => { actif = false; };
  }, [genre, mmsi, ports]);

  // On efface le trajet affiché en quittant l'onglet.
  useEffect(() => () => surVoir(null), [surVoir]);

  const voir = (cle: string, points: [number, number][]) => {
    if (affiche === cle) { setAffiche(null); surVoir(null); }
    else { setAffiche(cle); surVoir(points); }
  };

  const ligneTrajet = (t: TrajetVu, cle: string) => (
    <li key={cle} className={affiche === cle ? "actif" : ""}>
      <div>
        <strong>{t.depuis || t.vers ? `${t.depuis ?? "?"} → ${t.vers ?? "?"}` : "Trajet"}</strong>
        <span className="fiche-petit"> {date(t.debut)} · {duree(t.fin - t.debut)}</span>
      </div>
      {t.points.length > 1 && (
        <button type="button" className="filtre" onClick={() => voir(cle, t.points)}>
          {affiche === cle ? "Cacher" : "Voir sur la carte"}
        </button>
      )}
    </li>
  );

  return (
    <div className="historique-trajets">
      {genre === "bateau" && (
        <>
          <h3>Escales (30 derniers jours)</h3>
          {erreur && <p className="fiche-note">{erreur}</p>}
          {!bateau && !erreur && <p className="fiche-note">Chargement…</p>}
          {bateau && bateau.escales.length === 0 && <p className="fiche-note">Aucun arrêt de plus de 2 h repéré.</p>}
          {bateau && bateau.escales.length > 0 && (
            <ul className="liste-historique">
              {bateau.escales.slice(0, 12).map((e) => (
                <li key={e.debut}>
                  <div>
                    <strong>⚓ {e.lieu ?? "Mouillage"}</strong>
                    <span className="fiche-petit"> {date(e.debut)} · {duree(e.fin - e.debut)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {bateau && bateau.trajets.length > 0 && (
            <>
              <h3>Trajets</h3>
              <ul className="liste-historique">{bateau.trajets.slice(0, 12).map((t, i) => ligneTrajet(t, `ow-${i}`))}</ul>
            </>
          )}
        </>
      )}
      <h3>Vu dans Vigie</h3>
      {vus.length === 0
        ? <p className="fiche-note">Rien pour l&apos;instant. Vigie retient les trajets qu&apos;il voit, sur ce téléphone, quand tu ouvres la fiche ou que l&apos;appareil est dans tes favoris.</p>
        : <ul className="liste-historique">{vus.map((t, i) => ligneTrajet(t, `vu-${i}`))}</ul>}
      <p className="fiche-note fiche-petit">
        {genre === "avion" && "L'historique complet des vols d'un avion n'existe pas en source gratuite sans compte. Vigie garde donc ce qu'il a vu lui-même."}
        {genre === "bateau" && "Escales déduites des positions Open Waters : arrêts de plus de 2 h, nommés d'après le port le plus proche (à 15 km près)."}
        {genre === "train" && "Les circulations des jours précédents ne sont pas disponibles gratuitement. Les arrêts déjà desservis sont dans l'onglet Infos."}
      </p>
    </div>
  );
}
