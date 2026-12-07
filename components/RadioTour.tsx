"use client";
// 📻 Radio de la tour de contrôle, dans la fiche aéroport.
// Le bouton LiveATC n'apparaît que si LiveATC a vraiment un flux pour cet aéroport.
// Sinon : une explication claire, et les aéroports couverts les plus proches.
import { useEffect, useState } from "react";
import { formaterDistance } from "@/lib/distance.ts";
import type { Aeroport } from "@/lib/lieux.ts";
import { adresseLiveAtc, raisonInterdiction } from "@/lib/liveatc.ts";

type Proche = { icao: string; nom: string; distance: number };
type Reponse = { couvert: boolean | null; proches: Proche[] };

export default function RadioTour({ aeroport: a, aeroports, surAeroport }: {
  aeroport: Aeroport;
  /** Tous les aéroports connus (pour ouvrir la fiche d'un aéroport proche). */
  aeroports: Aeroport[];
  surAeroport?: (a: Aeroport) => void;
}) {
  const interdit = raisonInterdiction(a.pays);
  // undefined = on vérifie ; null = le serveur n'a pas pu vérifier.
  const [reponse, setReponse] = useState<Reponse | null | undefined>(undefined);

  useEffect(() => {
    let actif = true;
    setReponse(undefined);
    fetch(`/api/liveatc?icao=${encodeURIComponent(a.id)}&lat=${a.latitude}&lon=${a.longitude}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Reponse | null) => { if (actif) setReponse(d && d.couvert !== null ? d : null); })
      .catch(() => { if (actif) setReponse(null); });
    return () => { actif = false; };
  }, [a.id, a.latitude, a.longitude]);

  // En France, jamais de bouton actif, quoi que dise le catalogue.
  const couvert = interdit ? false : reponse === undefined ? undefined : reponse === null ? null : reponse.couvert;
  const proches = reponse?.proches ?? [];

  return (
    <>
      <h3 className="fiche-sous-titre">📻 Radio de la tour de contrôle</h3>
      {couvert === undefined && <p className="fiche-note">Recherche d&apos;un flux radio…</p>}
      {couvert === true && (
        <>
          <p className="fiche-note">
            <a className="filtre" href={adresseLiveAtc(a.id)} target="_blank" rel="noreferrer">Écouter sur LiveATC.net</a>
          </p>
          <p className="fiche-note fiche-petit">Le son est diffusé par LiveATC sur son propre site (Vigie ne le rediffuse pas).</p>
        </>
      )}
      {couvert === null && (
        <>
          <p className="fiche-note">
            <a className="filtre" href={adresseLiveAtc(a.id)} target="_blank" rel="noreferrer">Chercher sur LiveATC.net</a>
          </p>
          <p className="fiche-note fiche-petit">Vigie n&apos;a pas pu vérifier si cet aéroport a un flux. Si LiveATC indique « not currently covered », aucun flux n&apos;existe pour lui.</p>
        </>
      )}
      {couvert === false && (
        <>
          <p className="fiche-note" role="status">
            <button className="filtre" disabled aria-disabled="true">Écoute non disponible</button>
          </p>
          <p className="fiche-note fiche-petit">
            {interdit ?? "Aucun bénévole ne diffuse la radio de cet aéroport sur LiveATC pour l'instant."}
          </p>
          {reponse === undefined && <p className="fiche-note fiche-petit">Recherche des aéroports écoutables les plus proches…</p>}
          {proches.length > 0 && (
            <>
              <p className="fiche-note">À écouter près d&apos;ici :</p>
              <ul className="fiche-liste">
                {proches.map((p) => {
                  const fiche = aeroports.find((x) => x.id === p.icao);
                  return (
                    <li key={p.icao}>
                      <a href={adresseLiveAtc(p.icao)} target="_blank" rel="noreferrer">📻 {fiche?.iata ? `${fiche.iata} · ` : ""}{fiche?.nom ?? p.nom}</a>
                      {" "}({formaterDistance(p.distance)})
                      {fiche && surAeroport && <> · <button className="lien" onClick={() => surAeroport(fiche)}>voir la fiche</button></>}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {reponse && proches.length === 0 && (
            <p className="fiche-note fiche-petit">Aucun aéroport écoutable à moins de 2 000 km.</p>
          )}
        </>
      )}
    </>
  );
}
