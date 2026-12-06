"use client";
// Le panneau "Paramètres" : thème (auto, clair, sombre), heure calme, passages
// de l'ISS et état des sources de données (voyant de panne).
import { useEffect, useState } from "react";
import { versMinutes, versTexte, type HeureCalme } from "@/lib/calme.ts";
import type { Theme } from "@/lib/theme.ts";

type Props = {
  theme: Theme;
  surTheme: (t: Theme) => void;
  /** Heure calme (null = désactivée). */
  calme: HeureCalme | null;
  surCalme: (c: HeureCalme | null) => void;
  /** Alertes de passage de l'ISS au-dessus de soi. */
  passages: boolean;
  surPassages: (p: boolean) => void;
  surFermer: () => void;
};

export type LigneSource = { id: string; nom: string; etat: "ok" | "panne" | "inconnu"; depuis: number | null; detail: string | null };

/** « il y a 3 min » */
function ilYa(ms: number): string {
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  return `il y a ${Math.round(min / 60)} h`;
}

const THEMES: [Theme, string][] = [["auto", "Auto (comme le téléphone)"], ["clair", "Clair"], ["sombre", "Sombre"]];
/** Le fuseau horaire du téléphone, ex. "Europe/Paris". */
const fuseau = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris";

export default function Parametres({ theme, surTheme, calme, surCalme, passages, surPassages, surFermer }: Props) {
  const [sources, setSources] = useState<LigneSource[] | null>(null);
  useEffect(() => {
    fetch("/api/etat").then((r) => r.json()).then((d: { sources?: LigneSource[] }) => setSources(d.sources ?? [])).catch(() => setSources([]));
  }, []);
  return (
    <section className="filtres-plus" aria-label="Paramètres">
      <div className="autour-entete">
        <h2>Paramètres</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <fieldset>
        <legend>🌗 Thème</legend>
        <div className="autour-rayons" role="group" aria-label="Thème">
          {THEMES.map(([t, nom]) => (
            <button key={t} type="button" className={`filtre ${theme === t ? "actif" : ""}`} aria-pressed={theme === t} onClick={() => surTheme(t)}>
              {nom}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>🌙 Heure calme</legend>
        <label className="ligne-case">
          <input
            type="checkbox"
            checked={calme !== null}
            onChange={(e) => surCalme(e.target.checked ? { debut: 22 * 60, fin: 7 * 60, fuseau: fuseau() } : null)}
          />
          Pas d&apos;alertes pendant cette plage
        </label>
        {calme && (
          <div className="ligne-heures">
            <label>
              De
              <input type="time" value={versTexte(calme.debut)} onChange={(e) => surCalme({ ...calme, debut: versMinutes(e.target.value), fuseau: fuseau() })} />
            </label>
            <label>
              À
              <input type="time" value={versTexte(calme.fin)} onChange={(e) => surCalme({ ...calme, fin: versMinutes(e.target.value), fuseau: fuseau() })} />
            </label>
          </div>
        )}
        <p className="autour-note">Vaut pour toutes les alertes : appli ouverte, fermée et appli Android.</p>
      </fieldset>
      <fieldset>
        <legend>🛰 Passages de l&apos;ISS</legend>
        <label className="ligne-case">
          <input type="checkbox" checked={passages} onChange={(e) => surPassages(e.target.checked)} />
          Me prévenir quand l&apos;ISS, la station chinoise ou Hubble passe au-dessus de moi et se voit à l&apos;œil nu
        </label>
        <p className="autour-note">5 à 10 minutes avant, seulement la nuit quand le satellite est éclairé. Marche appli ouverte, avec la veille (appli fermée) et dans l&apos;appli Android. La liste des prochains passages est dans 🪐 Espace.</p>
      </fieldset>
      <fieldset>
        <legend>🩺 État des sources</legend>
        {sources === null && <p className="autour-note">Chargement…</p>}
        <ul className="liste-sources">
          {sources?.map((s) => (
            <li key={s.id} className={`source-${s.etat}`}>
              <span className="voyant" aria-hidden="true" />
              <span>
                <strong>{s.nom}</strong>
                <small>
                  {s.etat === "ok" && s.depuis ? `OK, ${ilYa(s.depuis)}` : s.etat === "panne" && s.depuis ? `En panne depuis ${ilYa(s.depuis)}${s.detail ? ` (${s.detail})` : ""}` : "Pas encore utilisée depuis le démarrage du serveur"}
                </small>
              </span>
            </li>
          ))}
        </ul>
      </fieldset>
    </section>
  );
}
