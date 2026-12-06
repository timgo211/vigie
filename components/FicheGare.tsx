"use client";
// La fiche d'une gare : prochains départs (avec retards) et alertes SNCF.
// Elle se recharge toute seule chaque minute.
import { pageVisible } from "@/lib/economie.ts";
import { useEffect, useState } from "react";
import type { Alerte, Depart, Gare } from "@/lib/trains.ts";
import FicheRepliee, { BoutonReduire } from "./FicheRepliee";
import Webcams from "./Webcams";

type Props = {
  gare: Gare;
  surFermer: () => void;
  /** Fiche réduite en petit bandeau (pendant qu'on bouge la carte) ? */
  replie: boolean;
  surReduire: () => void;
  surDeplier: () => void;
};

type Donnees = { departs: Depart[] | null; alertes: Alerte[] | null; source?: "api-sncf" | "gtfs-rt" };

/** Heure au format français, ex. "14:05". */
function heure(ms: number): string {
  return new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
}

export default function FicheGare({ gare, surFermer, replie, surReduire, surDeplier }: Props) {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    setDonnees(null);
    setErreur(null);
    async function charger() {
      try {
        const reponse = await fetch(`/api/trains?uic=${gare.uic}`);
        const json = await reponse.json();
        if (!reponse.ok) throw new Error(json.erreur);
        if (actif) { setDonnees(json); setErreur(null); }
      } catch (e) {
        if (actif) setErreur(e instanceof Error && e.message ? e.message : "Impossible de charger la gare.");
      }
    }
    charger();
    const minuteur = setInterval(() => { if (pageVisible()) charger(); }, 60_000); // rien en arrière-plan
    return () => { actif = false; clearInterval(minuteur); };
  }, [gare.uic]);

  // Fiche réduite (le chargement continue en arrière-plan).
  if (replie) {
    const nbAlertes = donnees?.alertes?.length ?? 0;
    const resume = nbAlertes > 0 ? `${nbAlertes} alerte${nbAlertes > 1 ? "s" : ""} SNCF` : "Gare · départs et alertes";
    return <FicheRepliee titre={gare.nom} resume={resume} surDeplier={surDeplier} surFermer={surFermer} />;
  }

  return (
    <aside className="fiche fiche-gare" aria-label="Fiche de la gare">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <h2>{gare.nom}</h2>

      {erreur && <p className="fiche-note">{erreur}</p>}
      {!donnees && !erreur && <p className="fiche-note">Chargement…</p>}

      {donnees?.alertes && donnees.alertes.length > 0 && (
        <ul className="gare-alertes">
          {donnees.alertes.map((a) => (
            <li key={a.titre}>
              <strong>{a.titre}</strong>
              {a.description && <span>{a.description}</span>}
            </li>
          ))}
        </ul>
      )}

      {donnees && (
        donnees.departs === null ? (
          <p className="fiche-note">Le temps réel SNCF ne répond pas pour l'instant.</p>
        ) : donnees.departs.length === 0 ? (
          <p className="fiche-note">Aucun départ dans l'heure qui vient (TGV, Intercités et TER suivis par la SNCF).</p>
        ) : (
          <table className="gare-departs">
            <thead>
              <tr><th>Heure</th><th>Train</th><th>Vers</th><th>État</th></tr>
            </thead>
            <tbody>
              {donnees.departs.map((d, i) => (
                <tr key={`${d.numero}-${d.heurePrevue}-${i}`}>
                  <td>{heure(d.heurePrevue)}</td>
                  <td>{[d.categorie, d.numero].filter(Boolean).join(" ") || "—"}</td>
                  <td>{d.destination ?? "—"}</td>
                  <td className={d.supprime ? "etat-supprime" : d.retardMin > 0 ? "etat-retard" : "etat-ok"}>
                    {d.supprime ? "Supprimé" : d.retardMin > 0 ? `+${d.retardMin} min` : "À l'heure"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}
      {donnees?.departs && donnees.departs.length > 0 && (
        <p className="fiche-note fiche-petit">
          Source : {donnees.source === "api-sncf" ? "API SNCF / Navitia (départs officiels)" : "SNCF, données ouvertes (temps réel GTFS-RT)"}.
        </p>
      )}
      <Webcams latitude={gare.latitude} longitude={gare.longitude} />
    </aside>
  );
}
