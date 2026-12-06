"use client";
// Le panneau "Statistiques" : ce qui est passé près de toi (25 km).
import { useEffect, useState } from "react";
import { lesPlusFrequents, RAYON_STATS_KM, statsVides, type Stats } from "@/lib/stats.ts";
import { lire, ecrire } from "@/lib/memoire-appareil.ts";

export const CLE_STATS = "vigie-stats";

const date = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

export default function Statistiques({ surFermer }: { surFermer: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    setStats(lire<Stats>(CLE_STATS, statsVides()));
  }, []);
  if (!stats) return null;
  const r = stats.records;
  return (
    <section className="historique" aria-label="Statistiques">
      <div className="autour-entete">
        <h2>Mes statistiques</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <p className="autour-note">Passé à moins de {RAYON_STATS_KM} km de toi depuis le {date(stats.depuis)} (quand Vigie est ouvert).</p>
      <div className="stats-chiffres">
        <div><strong>{stats.avions}</strong><span>avions</span></div>
        <div><strong>{stats.bateaux}</strong><span>bateaux</span></div>
        <div><strong>{stats.trains}</strong><span>trains</span></div>
      </div>
      <h3 className="fiche-sous-titre">Records</h3>
      <dl className="stats-records">
        {r.plusHaut && (<><dt>Le plus haut</dt><dd>{r.plusHaut.nom} · {r.plusHaut.valeur.toLocaleString("fr-FR")} ft ({Math.round(r.plusHaut.valeur * 0.3048).toLocaleString("fr-FR")} m)</dd></>)}
        {r.plusRapide && (<><dt>Le plus rapide</dt><dd>{r.plusRapide.nom} · {Math.round(r.plusRapide.valeur * 1.852)} km/h</dd></>)}
        {r.plusProche && (<><dt>Le plus proche</dt><dd>{r.plusProche.nom} · {r.plusProche.valeur.toLocaleString("fr-FR")} km</dd></>)}
        {!r.plusHaut && <dd>Pas encore de record : laisse Vigie ouvert un moment.</dd>}
      </dl>
      {lesPlusFrequents(stats.compagnies).length > 0 && (
        <>
          <h3 className="fiche-sous-titre">Compagnies les plus vues</h3>
          <ol className="stats-liste">{lesPlusFrequents(stats.compagnies).map(([c, n]) => <li key={c}>{c} · {n}</li>)}</ol>
        </>
      )}
      {lesPlusFrequents(stats.types).length > 0 && (
        <>
          <h3 className="fiche-sous-titre">Appareils les plus vus</h3>
          <ol className="stats-liste">{lesPlusFrequents(stats.types).map(([t, n]) => <li key={t}>{t} · {n}</li>)}</ol>
        </>
      )}
      <button
        type="button" className="filtre historique-effacer"
        onClick={() => { const vides = statsVides(); ecrire(CLE_STATS, vides); setStats(vides); }}
      >
        Remettre à zéro
      </button>
    </section>
  );
}
