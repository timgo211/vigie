"use client";
// Le panneau "Statistiques" : ce qui est passé près de toi (25 km).
import { useEffect, useState } from "react";
import { lesPlusFrequents, listeRares, RAYON_STATS_KM, statsVides, type AppareilVu, type Record_, type Stats } from "@/lib/stats.ts";
import { codeCompagnie } from "@/lib/filtres.ts";
import { lire, ecrire } from "@/lib/memoire-appareil.ts";
import FicheStats, { nomCompagnie, nomModele, type ChoixFiche } from "./FicheStats";

export const CLE_STATS = "vigie-stats";

const date = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const jour = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

/** L'avion d'un record (on ne connaît que son nom et son code hex). */
const appareilDuRecord = (r: Record_): AppareilVu => ({ hex: r.hex!, nom: r.nom, immat: null, type: null, compagnie: codeCompagnie(r.nom), date: r.date });

export default function Statistiques({ surFermer }: { surFermer: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [choix, setChoix] = useState<ChoixFiche | null>(null);
  useEffect(() => {
    setStats(lire<Stats>(CLE_STATS, statsVides()));
  }, []);
  if (!stats) return null;
  const r = stats.records;
  const rares = listeRares(stats);
  // Un nom de record : touchable s'il s'agit d'un avion (on a son code hex).
  const nomRecord = (rec: Record_) => rec.hex
    ? <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "appareil", appareil: appareilDuRecord(rec) })}>{rec.nom}</button>
    : rec.nom;
  const entete = (
    <div className="autour-entete">
      <h2>Mes statistiques</h2>
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
    </div>
  );
  if (choix) {
    return (
      <section className="historique" aria-label="Statistiques">
        {entete}
        <FicheStats choix={choix} surRetour={() => setChoix(null)} surChoisir={setChoix} />
      </section>
    );
  }
  return (
    <section className="historique" aria-label="Statistiques">
      {entete}
      <p className="autour-note">Passé à moins de {RAYON_STATS_KM} km de toi depuis le {date(stats.depuis)} (quand Vigie est ouvert).</p>
      <div className="stats-chiffres">
        <div><strong>{stats.avions}</strong><span>avions</span></div>
        <div><strong>{stats.bateaux}</strong><span>bateaux</span></div>
        <div><strong>{stats.trains}</strong><span>trains</span></div>
      </div>
      <h3 className="fiche-sous-titre">Records</h3>
      <dl className="stats-records">
        {r.plusHaut && (<><dt>Le plus haut</dt><dd>{nomRecord(r.plusHaut)} · {r.plusHaut.valeur.toLocaleString("fr-FR")} ft ({Math.round(r.plusHaut.valeur * 0.3048).toLocaleString("fr-FR")} m)</dd></>)}
        {r.plusRapide && (<><dt>Le plus rapide</dt><dd>{nomRecord(r.plusRapide)} · {Math.round(r.plusRapide.valeur * 1.852)} km/h</dd></>)}
        {r.plusProche && (<><dt>Le plus proche</dt><dd>{nomRecord(r.plusProche)} · {r.plusProche.valeur.toLocaleString("fr-FR")} km</dd></>)}
        {!r.plusHaut && <dd>Pas encore de record : laisse Vigie ouvert un moment.</dd>}
      </dl>
      <h3 className="fiche-sous-titre">Appareils rares</h3>
      {rares.length > 0 ? (
        <ul className="stats-liste stats-rares">
          {rares.map((a) => (
            <li key={a.hex}>
              <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "appareil", appareil: a })}>
                {a.emoji} {a.raison} · {a.immat ?? a.nom}
              </button>
              <span className="historique-date"> {a.passages > 1 ? `${a.passages} fois, ` : ""}le {jour(a.date)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="autour-note">Aucun pour l&apos;instant. Les A380, Beluga, Antonov, avions militaires ou historiques qui passent près de toi s&apos;afficheront ici.</p>
      )}
      {(stats.derniers ?? []).length > 0 && (
        <>
          <h3 className="fiche-sous-titre">Derniers passages</h3>
          <ul className="stats-liste stats-rares">
            {(stats.derniers ?? []).map((a) => (
              <li key={a.hex}>
                <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "appareil", appareil: a })}>
                  {a.nom}{a.type ? ` · ${nomModele(a.type)}` : ""}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {lesPlusFrequents(stats.compagnies).length > 0 && (
        <>
          <h3 className="fiche-sous-titre">Compagnies les plus vues</h3>
          <ol className="stats-liste">
            {lesPlusFrequents(stats.compagnies).map(([c, n]) => (
              <li key={c}>
                <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "compagnie", code: c })}>
                  {nomCompagnie(c) === c ? c : `${nomCompagnie(c)} (${c})`}
                </button> · {n}
              </li>
            ))}
          </ol>
        </>
      )}
      {lesPlusFrequents(stats.types).length > 0 && (
        <>
          <h3 className="fiche-sous-titre">Modèles les plus vus</h3>
          <ol className="stats-liste">
            {lesPlusFrequents(stats.types).map(([t, n]) => (
              <li key={t}>
                <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "modele", code: t })}>
                  {nomModele(t) === t ? t : `${nomModele(t)} (${t})`}
                </button> · {n}
              </li>
            ))}
          </ol>
        </>
      )}
      {(rares.length > 0 || lesPlusFrequents(stats.types).length > 0) && (
        <p className="autour-note">Touche un appareil, un modèle ou une compagnie pour voir sa fiche.</p>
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
