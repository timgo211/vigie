"use client";
// Les dernières escales d'un navire (Global Fishing Watch), dans sa fiche.
import { useEffect, useState } from "react";
import type { Escale } from "@/lib/gfw.ts";

export default function EscalesGfw({ mmsi }: { mmsi: number }) {
  const [escales, setEscales] = useState<Escale[] | null>(null);
  useEffect(() => {
    let actif = true;
    setEscales(null);
    fetch(`/api/escales?mmsi=${mmsi}`)
      .then((r) => r.json())
      .then((d: { escales?: Escale[] | null }) => { if (actif) setEscales(d.escales ?? null); })
      .catch(() => {});
    return () => { actif = false; };
  }, [mmsi]);
  // Pas de jeton, pas d'escale connue ou service en panne : rien.
  if (!escales || escales.length === 0) return null;
  const date = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return (
    <>
      <h3 className="fiche-sous-titre">Dernières escales</h3>
      <ul className="liste-historique">
        {escales.map((e) => (
          <li key={`${e.port}-${e.arrivee}`}>
            <strong>{e.port}</strong>{e.pays ? ` (${e.pays})` : ""} · {date(e.arrivee)}{e.depart ? ` → ${date(e.depart)}` : ""}
          </li>
        ))}
      </ul>
      <p className="fiche-note fiche-petit">
        Source : <a href="https://globalfishingwatch.org" target="_blank" rel="noreferrer">Global Fishing Watch</a> (escales détectées sur 6 mois).
      </p>
    </>
  );
}
