"use client";
// Le panneau "Paramètres" : thème (auto, clair, sombre) et heure calme.
import { versMinutes, versTexte, type HeureCalme } from "@/lib/calme.ts";
import type { Theme } from "@/lib/theme.ts";

type Props = {
  theme: Theme;
  surTheme: (t: Theme) => void;
  /** Heure calme (null = désactivée). */
  calme: HeureCalme | null;
  surCalme: (c: HeureCalme | null) => void;
  surFermer: () => void;
};

const THEMES: [Theme, string][] = [["auto", "Auto (comme le téléphone)"], ["clair", "Clair"], ["sombre", "Sombre"]];
/** Le fuseau horaire du téléphone, ex. "Europe/Paris". */
const fuseau = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris";

export default function Parametres({ theme, surTheme, calme, surCalme, surFermer }: Props) {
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
    </section>
  );
}
