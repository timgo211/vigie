"use client";
// Le panneau "Historique" : les dernières alertes reçues sur ce téléphone.
import { useEffect, useState } from "react";
import { effacerHistorique, lireHistorique, type EntreeHistorique } from "@/lib/historique.ts";

/** "aujourd'hui 14:05", "hier 09:12" ou "3 déc. 18:40". */
function quand(ms: number): string {
  const d = new Date(ms);
  const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const jour = (x: Date) => x.toDateString();
  const hier = new Date(Date.now() - 86_400_000);
  if (jour(d) === jour(new Date())) return `aujourd'hui ${heure}`;
  if (jour(d) === jour(hier)) return `hier ${heure}`;
  return `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} ${heure}`;
}

export default function Historique({ surFermer }: { surFermer: () => void }) {
  const [liste, setListe] = useState<EntreeHistorique[] | null>(null);
  useEffect(() => {
    lireHistorique().then(setListe);
  }, []);

  return (
    <section className="historique" aria-label="Historique des alertes">
      <div className="autour-entete">
        <h2>Historique des alertes</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      {liste === null ? (
        <p className="autour-message">Chargement…</p>
      ) : liste.length === 0 ? (
        <p className="autour-message">Aucune alerte reçue pour l&apos;instant.</p>
      ) : (
        <>
          <ul className="historique-liste">
            {liste.map((e) => (
              <li key={`${e.date}-${e.titre}-${e.corps}`}>
                <span className="historique-date">{quand(e.date)}</span>
                <strong>{e.titre}</strong>
                <span>{e.corps}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="filtre historique-effacer"
            onClick={() => effacerHistorique().then(() => setListe([]))}
          >
            Effacer l&apos;historique
          </button>
        </>
      )}
    </section>
  );
}
