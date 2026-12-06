"use client";
// Le panneau "Survols et bruit" : les avions passés bas près de chez toi, heure par heure.
import { useEffect, useState } from "react";
import { bilanSurvols, couleurBruit, lireJournal, ALTITUDE_MAX_FT, RAYON_SURVOLS_KM, type JournalSurvols } from "@/lib/survols.ts";
import { lire, ecrire } from "@/lib/memoire-appareil.ts";

export const CLE_SURVOLS = "vigie-survols";

const quand = (ms: number) => new Date(ms).toLocaleString("fr-FR", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

type Props = {
  /** Vrai quand on connaît ta position (sinon rien n'est enregistré). */
  positionConnue: boolean;
  surFermer: () => void;
  /** Recentrer la carte sur un survol. */
  surVoir: (latitude: number, longitude: number) => void;
};

export default function Survols({ positionConnue, surFermer, surVoir }: Props) {
  const [journal, setJournal] = useState<JournalSurvols | null>(null);
  useEffect(() => {
    const relire = () => setJournal(lireJournal(lire<unknown>(CLE_SURVOLS, [])));
    relire();
    // Relire de temps en temps : la carte continue d'enregistrer pendant que le panneau est ouvert.
    const t = setInterval(relire, 30_000);
    return () => clearInterval(t);
  }, []);
  if (!journal) return null;
  const b = bilanSurvols(journal);
  const max = Math.max(1, ...b.parHeure);
  return (
    <section className="historique survols" aria-label="Survols et bruit">
      <div className="autour-entete">
        <h2>🔊 Survols et bruit</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <p className="autour-note">
        Avions passés à moins de {RAYON_SURVOLS_KM} km de toi et sous {ALTITUDE_MAX_FT.toLocaleString("fr-FR")} ft, quand Vigie est ouvert
        (30 derniers jours, gardé sur ce téléphone).
        {!positionConnue && " Active « Autour de moi » pour que Vigie connaisse ta position et commence à noter."}
      </p>
      {b.total === 0 ? (
        <p className="autour-note">Aucun survol noté pour l&apos;instant. Laisse Vigie ouvert un moment près de chez toi.</p>
      ) : (
        <>
          <div className="stats-chiffres">
            <div><strong>{b.total}</strong><span>survols{b.jours > 1 ? ` en ${b.jours} j` : ""}</span></div>
            <div><strong>{b.bruitMoyen} dB</strong><span>bruit moyen estimé</span></div>
            <div><strong>{b.nuit}</strong><span>la nuit (22 h-6 h)</span></div>
          </div>
          <h3 className="fiche-sous-titre">Heures les plus chargées</h3>
          <p className="survols-heures">{b.heuresChargees.map((h) => `${h} h-${h + 1} h`).join(" · ")}</p>
          <div className="survols-graphe" role="img" aria-label="Nombre de survols par heure">
            {b.parHeure.map((n, h) => (
              <div key={h} className="survols-barre" title={`${h} h : ${n} survol${n > 1 ? "s" : ""}`}>
                <span style={{ height: `${(n / max) * 100}%` }} className={b.heuresChargees.includes(h) ? "chargee" : ""} />
                {h % 6 === 0 && <small>{h}h</small>}
              </div>
            ))}
          </div>
          <p className="autour-note">{b.partBruyants} % des survols dépassent 65 dB (conversation qui s&apos;interrompt).</p>
          <h3 className="fiche-sous-titre">Les plus bruyants</h3>
          <ul className="autour-liste">
            {b.plusBruyants.map((s) => (
              <li key={`${s[0]}-${s[1]}`}>
                <button type="button" style={{ justifyContent: "flex-start" }} onClick={() => surVoir(s[5], s[6])}>
                  <span className="survols-point" style={{ background: couleurBruit(s[4]) }} />
                  <strong>{s[4]} dB</strong> · {s[2].toLocaleString("fr-FR")} ft · {s[3]} km · {quand(s[0])}
                </button>
              </li>
            ))}
          </ul>
          <p className="autour-note">Les points colorés sur la carte montrent où passaient les avions (vert calme → rouge fort). Le bruit est une estimation d&apos;après l&apos;altitude et la distance, pas une mesure.</p>
          <button type="button" className="filtre historique-effacer" onClick={() => { ecrire(CLE_SURVOLS, []); setJournal([]); }}>Effacer l&apos;historique</button>
        </>
      )}
    </section>
  );
}
