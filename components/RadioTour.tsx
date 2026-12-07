"use client";
// 📻 Radio de la tour de contrôle, dans la fiche aéroport.
// Le bouton LiveATC n'apparaît que si LiveATC a vraiment un flux pour cet aéroport.
// Sinon : une explication claire, et les aéroports couverts les plus proches.
import { useEffect, useState } from "react";
import { formaterDistance } from "@/lib/distance.ts";
import type { Aeroport } from "@/lib/lieux.ts";
import { adresseLiveAtc, candidatsProches, codeOaciValide, raisonInterdiction } from "@/lib/liveatc.ts";

type Couverture = Record<string, boolean | null>;
type Proche = { aeroport: Aeroport; distance: number };

async function demander(codes: string[]): Promise<Couverture> {
  const r = await fetch(`/api/liveatc?icao=${codes.join(",")}`);
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()) as { couverture?: Couverture }).couverture ?? {};
}

export default function RadioTour({ aeroport: a, aeroports, surAeroport }: {
  aeroport: Aeroport;
  /** Tous les aéroports connus (pour chercher les plus proches couverts). */
  aeroports: Aeroport[];
  surAeroport?: (a: Aeroport) => void;
}) {
  const interdit = raisonInterdiction(a.pays);
  const oaci = codeOaciValide(a.id);
  // undefined = on vérifie ; true/false = réponse de LiveATC ; null = pas pu vérifier.
  const [couvert, setCouvert] = useState<boolean | null | undefined>(undefined);
  const [proches, setProches] = useState<Proche[] | undefined>(undefined);

  useEffect(() => {
    let actif = true;
    setCouvert(undefined);
    setProches(undefined);
    const chercherProches = () => {
      const candidats = candidatsProches(a, aeroports);
      if (candidats.length === 0) { setProches([]); return; }
      demander(candidats.map((c) => c.aeroport.id))
        .then((cv) => { if (actif) setProches(candidats.filter((c) => cv[c.aeroport.id] === true).sort((x, y) => x.distance - y.distance).slice(0, 3)); })
        .catch(() => { if (actif) setProches([]); });
    };
    if (interdit || !oaci) {
      setCouvert(false);
      chercherProches();
    } else {
      demander([a.id])
        .then((cv) => {
          if (!actif) return;
          const c = cv[a.id] ?? null;
          setCouvert(c);
          if (c === false) chercherProches();
        })
        .catch(() => { if (actif) setCouvert(null); });
    }
    return () => { actif = false; };
    // aeroports.length : relancer quand la liste finit de charger.
  }, [a, interdit, oaci, aeroports.length]); // eslint-disable-line react-hooks/exhaustive-deps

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
          <p className="fiche-note fiche-petit">Vigie n&apos;a pas pu vérifier si cet aéroport a un flux (LiveATC ne répond pas). Si LiveATC indique « not currently covered », aucun flux n&apos;existe pour lui.</p>
        </>
      )}
      {couvert === false && (
        <>
          <p className="fiche-note" role="status">
            <button className="filtre" disabled aria-disabled="true">Écoute non disponible</button>
          </p>
          <p className="fiche-note fiche-petit">
            {interdit ?? (oaci
              ? "Aucun bénévole ne diffuse la radio de cet aéroport sur LiveATC pour l'instant."
              : "Cet aérodrome n'a pas de code OACI : LiveATC ne le couvre pas.")}
          </p>
          {proches === undefined && <p className="fiche-note fiche-petit">Recherche des aéroports écoutables les plus proches…</p>}
          {proches && proches.length > 0 && (
            <>
              <p className="fiche-note">À écouter près d&apos;ici :</p>
              <ul className="fiche-liste">
                {proches.map(({ aeroport: p, distance }) => (
                  <li key={p.id}>
                    <a href={adresseLiveAtc(p.id)} target="_blank" rel="noreferrer">📻 {p.iata ? `${p.iata} · ` : ""}{p.nom}</a>
                    {" "}({formaterDistance(distance)})
                    {surAeroport && <> · <button className="lien" onClick={() => surAeroport(p)}>voir la fiche</button></>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {proches && proches.length === 0 && (
            <p className="fiche-note fiche-petit">Aucun aéroport écoutable trouvé dans les environs.</p>
          )}
        </>
      )}
    </>
  );
}
