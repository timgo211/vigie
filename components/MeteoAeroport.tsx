"use client";
// La météo officielle d'un aéroport (METAR), en clair, dans sa fiche.
import { useEffect, useState } from "react";
import type { Metar } from "@/lib/metar.ts";

const CATEGORIES: Record<string, string> = {
  VFR: "Bonne visibilité (VFR)",
  MVFR: "Visibilité moyenne (MVFR)",
  IFR: "Mauvaise visibilité (IFR)",
  LIFR: "Très mauvaise visibilité (LIFR)",
};

export default function MeteoAeroport({ icao }: { icao: string }) {
  const [metar, setMetar] = useState<Metar | null | undefined>(undefined);
  useEffect(() => {
    let actif = true;
    setMetar(undefined);
    fetch(`/api/metar?icao=${icao}`)
      .then((r) => r.json())
      .then((d: { metar?: Metar | null }) => { if (actif) setMetar(d.metar ?? null); })
      .catch(() => { if (actif) setMetar(null); });
    return () => { actif = false; };
  }, [icao]);
  // Pas de METAR (petit terrain, ou service en panne) : on n'affiche rien.
  if (!metar) return null;
  const vent = metar.ventNoeuds === null ? null
    : metar.ventNoeuds === 0 ? "Calme"
    : `${metar.ventDirection === "variable" ? "Variable" : `Du ${metar.ventDirection}°`}, ${Math.round(metar.ventNoeuds * 1.852)} km/h${metar.rafalesNoeuds ? ` (rafales ${Math.round(metar.rafalesNoeuds * 1.852)})` : ""}`;
  return (
    <>
      <h3 className="fiche-sous-titre">Météo officielle (METAR)</h3>
      <dl>
        {metar.categorie && (<><dt>Conditions</dt><dd>{CATEGORIES[metar.categorie] ?? metar.categorie}</dd></>)}
        {metar.temperature !== null && (<><dt>Température</dt><dd>{metar.temperature} °C{metar.pointRosee !== null ? ` (rosée ${metar.pointRosee} °C)` : ""}</dd></>)}
        {vent && (<><dt>Vent</dt><dd>{vent}</dd></>)}
        {metar.visibilite && (<><dt>Visibilité</dt><dd>{metar.visibilite}</dd></>)}
        {metar.nuages.length > 0 && (<><dt>Nuages</dt><dd>{metar.nuages.join(", ")}</dd></>)}
        {metar.qnh !== null && (<><dt>Pression</dt><dd>{Math.round(metar.qnh)} hPa</dd></>)}
      </dl>
      <p className="fiche-note fiche-petit">
        <code>{metar.brut}</code>
        <br />
        {metar.heure && `Observé à ${new Date(metar.heure).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} · `}
        Source : <a href="https://aviationweather.gov" target="_blank" rel="noreferrer">aviationweather.gov</a> (NOAA)
      </p>
    </>
  );
}
