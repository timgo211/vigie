"use client";
// La fiche d'un aéroport : codes, pistes, et les avions visibles autour
// (au sol, à l'atterrissage, au décollage).
import type { Avion } from "@/lib/avions.ts";
import { formaterDistance } from "@/lib/distance.ts";
import { avionsPresDe, nomPays, revetementEnClair, type Aeroport } from "@/lib/lieux.ts";
import FicheRepliee, { BoutonReduire } from "./FicheRepliee";
import MeteoAeroport from "./MeteoAeroport";
import Webcams from "./Webcams";
import RadioTour from "./RadioTour";

type Props = {
  aeroport: Aeroport;
  /** Les avions chargés sur la carte (zone visible). */
  avions: Avion[];
  /** Tous les aéroports connus (pour la radio : aéroports écoutables proches). */
  aeroports: Aeroport[];
  /** Ouvrir la fiche d'un autre aéroport. */
  surAeroport?: (a: Aeroport) => void;
  surAvion: (hex: string) => void;
  surFermer: () => void;
  replie: boolean;
  surReduire: () => void;
  surDeplier: () => void;
};

const TAILLES = { G: "Grand aéroport", M: "Aéroport moyen", P: "Petit aéroport" } as const;

export default function FicheAeroport({ aeroport: a, avions, aeroports, surAeroport, surAvion, surFermer, replie, surReduire, surDeplier }: Props) {
  const proches = avionsPresDe(a, avions);
  const titre = a.iata ? `${a.iata} · ${a.nom}` : a.nom;
  if (replie) {
    return <FicheRepliee titre={titre} resume={`${proches.length} avion${proches.length > 1 ? "s" : ""} autour`} surDeplier={surDeplier} surFermer={surFermer} />;
  }
  return (
    <aside className="fiche fiche-gare" aria-label="Fiche de l'aéroport">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <h2>{titre}</h2>
      <p className="fiche-note">{TAILLES[a.taille]}{a.volsReguliers ? " · vols réguliers" : ""}</p>
      <dl>
        <dt>Lieu</dt><dd>{[a.ville, nomPays(a.pays)].filter(Boolean).join(", ")}</dd>
        <dt>Codes</dt><dd>{[a.iata && `IATA ${a.iata}`, `OACI ${a.id}`].filter(Boolean).join(" · ")}</dd>
        {a.altitudeFt !== null && (<><dt>Altitude</dt><dd>{Math.round(a.altitudeFt * 0.3048)} m ({a.altitudeFt} ft)</dd></>)}
        {a.pistes.length > 0 && (
          <>
            <dt>Pistes</dt>
            <dd>
              {a.pistes.slice(0, 6).map((p) => (
                <div key={p.nom + p.longueurM}>{p.nom || "?"} · {p.longueurM ? `${p.longueurM.toLocaleString("fr-FR")} m` : "longueur ?"} · {revetementEnClair(p.revetement)}</div>
              ))}
            </dd>
          </>
        )}
      </dl>
      {(a.wikipedia || a.site) && (
        <p className="fiche-note">
          {a.wikipedia && <a href={a.wikipedia} target="_blank" rel="noreferrer">Wikipédia</a>}
          {a.wikipedia && a.site && " · "}
          {a.site && <a href={a.site} target="_blank" rel="noreferrer">Site officiel</a>}
        </p>
      )}
      <MeteoAeroport icao={a.id} />
      <RadioTour aeroport={a} aeroports={aeroports} surAeroport={surAeroport} />
      <h3 className="fiche-sous-titre">Avions autour (40 km, sous 12 000 ft)</h3>
      {proches.length === 0 ? (
        <p className="fiche-note">Aucun avion visible près de l&apos;aéroport pour l&apos;instant. Rapproche la carte pour charger ceux du coin.</p>
      ) : (
        <table className="gare-departs">
          <thead><tr><th>Vol</th><th>Situation</th><th>Distance</th></tr></thead>
          <tbody>
            {proches.slice(0, 25).map(({ avion, distance, mouvement }) => (
              <tr key={avion.hex} className="ligne-cliquable" onClick={() => surAvion(avion.hex)}>
                <td>{avion.indicatif || avion.immatriculation || avion.hex}{avion.type ? ` (${avion.type})` : ""}</td>
                <td>{mouvement}</td>
                <td>{formaterDistance(distance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="fiche-note fiche-petit">Données de l&apos;aéroport : OurAirports (domaine public). Les horaires de vols officiels ne sont pas disponibles gratuitement.</p>
      <Webcams latitude={a.latitude} longitude={a.longitude} />
    </aside>
  );
}
