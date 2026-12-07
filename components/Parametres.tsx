"use client";
// Le panneau "Paramètres" : thème (auto, clair, sombre), heure calme, passages
// de l'ISS et état des sources de données (voyant de panne).
import { useEffect, useState } from "react";
import { versMinutes, versTexte, type HeureCalme } from "@/lib/calme.ts";
import type { Theme } from "@/lib/theme.ts";
import type { ReglageEconomie } from "@/lib/economie.ts";
import { HAUTEUR_PROCHE, OBJETS_PASSAGES, type ChoixPassages } from "@/lib/choix-passages.ts";

type Props = {
  theme: Theme;
  surTheme: (t: Theme) => void;
  /** Heure calme (null = désactivée). */
  calme: HeureCalme | null;
  surCalme: (c: HeureCalme | null) => void;
  /** Alertes de passage (ISS, Hubble, Tiangong) au-dessus de soi. */
  choixPassages: ChoixPassages;
  surChoixPassages: (c: ChoixPassages) => void;
  /** Économie de batterie : réglage choisi et état réel. */
  economie: ReglageEconomie;
  economieActive: boolean;
  surEconomie: (r: ReglageEconomie) => void;
  /** Prévenu quand l'état des sources est relu (pour remettre le voyant ⚠ à jour). */
  surSources?: (lignes: LigneSource[]) => void;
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

export default function Parametres({ theme, surTheme, calme, surCalme, choixPassages, surChoixPassages, economie, economieActive, surEconomie, surSources, surFermer }: Props) {
  const [sources, setSources] = useState<LigneSource[] | null>(null);
  useEffect(() => {
    fetch("/api/etat", { cache: "no-store" }).then((r) => r.json())
      .then((d: { sources?: LigneSource[] }) => { setSources(d.sources ?? []); surSources?.(d.sources ?? []); })
      .catch(() => setSources([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        <legend>🛰 Passages de l&apos;ISS et de Hubble</legend>
        <p className="autour-note">Me prévenir quand ils passent au-dessus de moi :</p>
        {OBJETS_PASSAGES.map((o) => (
          <label key={o.id} className="ligne-case">
            <input
              type="checkbox"
              checked={choixPassages.objets.includes(o.id)}
              onChange={(e) => surChoixPassages({
                ...choixPassages,
                objets: e.target.checked ? [...choixPassages.objets, o.id] : choixPassages.objets.filter((x) => x !== o.id),
              })}
            />
            {o.nom}
          </label>
        ))}
        <label className="ligne-case">
          <input type="checkbox" checked={choixPassages.tous} onChange={(e) => surChoixPassages({ ...choixPassages, tous: e.target.checked })} />
          Aussi quand il ne se voit pas à l&apos;œil nu (de jour), s&apos;il passe haut au-dessus de moi (plus de {HAUTEUR_PROCHE}°)
        </label>
        <p className="autour-note">5 à 10 minutes avant. Sans la dernière case : seulement les passages visibles (nuit chez toi, satellite éclairé). Marche appli ouverte, avec la veille (appli fermée) et dans l&apos;appli Android. La liste des prochains passages est dans 🪐 Espace.</p>
      </fieldset>
      <fieldset>
        <legend>🔋 Économie de batterie {economieActive ? "(active)" : ""}</legend>
        {([["auto", "Auto (batterie sous 20 % ou économie de données)"], ["oui", "Toujours"], ["non", "Jamais"]] as [ReglageEconomie, string][]).map(([v, nom]) => (
          <label key={v} className="ligne-case">
            <input type="radio" name="economie" checked={economie === v} onChange={() => surEconomie(v)} />
            {nom}
          </label>
        ))}
        <p className="autour-note">Toujours actif : rien n&apos;est rechargé quand Vigie est en arrière-plan ou l&apos;écran éteint, position approximative, vue Espace dessinée seulement quand elle bouge. En mode économie en plus : carte rafraîchie toutes les 15 s au lieu de 5 s, vue Espace moins fluide et moins détaillée.</p>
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
                  {s.etat === "ok" && s.depuis ? `OK, ${ilYa(s.depuis)}${s.detail ? ` (${s.detail})` : ""}` : s.etat === "panne" && s.depuis ? `En panne depuis ${ilYa(s.depuis)}${s.detail ? ` (${s.detail})` : ""}` : s.detail ? `Pas encore de réponse (${s.detail})` : "Pas encore utilisée depuis le démarrage du serveur"}
                </small>
              </span>
            </li>
          ))}
        </ul>
      </fieldset>
    </section>
  );
}
