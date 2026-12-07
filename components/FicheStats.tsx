"use client";
// Fiche ouverte depuis les statistiques : un appareil (avion précis), un modèle ou une compagnie,
// avec un descriptif et une photo.
// - Appareil : /api/vol (adsbdb + photo Planespotters, crédit du photographe obligatoire).
// - Modèle et compagnie : /api/fiche (texte et photo de Wikipédia, article toujours cité).
import { useEffect, useState } from "react";
import type { FicheStats as Fiche } from "@/lib/fiche-stats.ts";
import { NOMS_COMPAGNIES, NOMS_TYPES_AVION } from "@/lib/filtres.ts";
import type { AppareilVu, AppareilRare } from "@/lib/stats.ts";
import type { InfosVol } from "@/lib/vol.ts";

/** Ce qu'on a touché dans les statistiques. */
export type ChoixFiche =
  | { genre: "appareil"; appareil: AppareilVu | AppareilRare }
  | { genre: "modele"; code: string }
  | { genre: "compagnie"; code: string };

const date = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** Nom lisible d'un modèle ou d'une compagnie (le code seul si on ne le connaît pas). */
export const nomModele = (code: string) => NOMS_TYPES_AVION[code] ?? code;
export const nomCompagnie = (code: string) => NOMS_COMPAGNIES[code] ?? code;

export default function FicheStats({ choix, surRetour, surChoisir }: {
  choix: ChoixFiche;
  surRetour: () => void;
  /** Ouvrir une autre fiche (le modèle ou la compagnie d'un appareil). */
  surChoisir: (c: ChoixFiche) => void;
}) {
  const [infos, setInfos] = useState<InfosVol | null>(null);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [etat, setEtat] = useState<"chargement" | "ok" | "erreur">("chargement");
  const cle = choix.genre === "appareil" ? choix.appareil.hex : `${choix.genre}/${choix.code}`;

  useEffect(() => {
    let actif = true;
    setEtat("chargement");
    setInfos(null);
    setFiche(null);
    const adresse = choix.genre === "appareil"
      ? `/api/vol?hex=${encodeURIComponent(choix.appareil.hex)}`
      : `/api/fiche?genre=${choix.genre}&code=${encodeURIComponent(choix.code)}`;
    fetch(adresse)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { infos?: InfosVol; fiche?: Fiche }) => {
        if (!actif) return;
        if (d.infos) setInfos(d.infos);
        if (d.fiche) setFiche(d.fiche);
        setEtat("ok");
      })
      .catch(() => { if (actif) setEtat("erreur"); });
    return () => { actif = false; };
    // La clé suffit : elle change quand on ouvre une autre fiche.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  const retour = <button type="button" className="filtre stats-retour" onClick={surRetour}>← Mes statistiques</button>;

  if (choix.genre === "appareil") {
    const a = choix.appareil;
    const rare = "raison" in a ? a : null;
    return (
      <div className="fiche-stats">
        {retour}
        <h3 className="fiche-stats-titre">{rare ? `${rare.emoji} ` : ""}{a.immat ?? a.nom}</h3>
        {rare && <p className="fiche-stats-rare">{rare.raison}</p>}
        {etat === "chargement" && <p className="autour-note">Chargement de la fiche…</p>}
        {etat === "erreur" && <p className="autour-note">Fiche indisponible pour le moment.</p>}
        {infos?.miniature && (
          <a className="vol-photo" href={infos.photo ?? infos.miniature} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={infos.miniature} alt={`Photo de ${a.immat ?? a.nom}`} loading="lazy" />
            <span>{infos.sourcePhoto === "planespotters" ? `© ${infos.photographe ?? "photographe"} · Planespotters.net` : "Photo : airport-data.com"}</span>
          </a>
        )}
        {etat === "ok" && !infos?.miniature && <p className="autour-note">Pas de photo connue pour cet appareil.</p>}
        <dl className="stats-records">
          {(infos?.modele || a.type) && <><dt>Modèle</dt><dd>{infos?.modele ?? nomModele(a.type!)}</dd></>}
          {a.immat && <><dt>Immatriculation</dt><dd>{a.immat}</dd></>}
          {(infos?.compagnie || a.compagnie) && <><dt>Compagnie</dt><dd>{infos?.compagnie ?? nomCompagnie(a.compagnie!)}</dd></>}
          {infos?.proprietaire && <><dt>Propriétaire</dt><dd>{infos.proprietaire}{infos.paysProprietaire ? ` (${infos.paysProprietaire})` : ""}</dd></>}
          <dt>Vol</dt><dd>{a.nom}</dd>
          {rare ? (
            <><dt>Vu</dt><dd>{rare.passages} fois, du {date(rare.premier)} au {date(rare.date)}</dd></>
          ) : (
            <><dt>Vu le</dt><dd>{date(a.date)}</dd></>
          )}
        </dl>
        <div className="fiche-stats-liens">
          {a.type && <button type="button" className="stats-lien" onClick={() => surChoisir({ genre: "modele", code: a.type! })}>Voir le modèle {a.type}</button>}
          {a.compagnie && <button type="button" className="stats-lien" onClick={() => surChoisir({ genre: "compagnie", code: a.compagnie! })}>Voir la compagnie {a.compagnie}</button>}
        </div>
      </div>
    );
  }

  const nom = fiche?.nom ?? (choix.genre === "modele" ? nomModele(choix.code) : nomCompagnie(choix.code));
  const wiki = fiche?.wiki ?? null;
  return (
    <div className="fiche-stats">
      {retour}
      <h3 className="fiche-stats-titre">{nom}</h3>
      <p className="autour-note">{choix.genre === "modele" ? `Modèle ${choix.code}` : `Compagnie ${choix.code}`}</p>
      {etat === "chargement" && <p className="autour-note">Chargement de la fiche…</p>}
      {etat === "erreur" && <p className="autour-note">Fiche indisponible pour le moment.</p>}
      {wiki?.photo && (
        <a className="vol-photo" href={wiki.lienPhoto ?? wiki.lien} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wiki.photo} alt={`Image : ${wiki.titre}`} loading="lazy" />
          <span>{wiki.lienPhoto ? "Wikipédia (anglais)" : "Wikipédia"}</span>
        </a>
      )}
      {fiche?.genre === "compagnie" && (fiche.pays || fiche.iata || fiche.indicatifRadio) && (
        <dl className="stats-records">
          {fiche.pays && <><dt>Pays</dt><dd>{fiche.pays}</dd></>}
          {fiche.iata && <><dt>Code IATA</dt><dd>{fiche.iata}</dd></>}
          {fiche.indicatifRadio && <><dt>Indicatif radio</dt><dd>{fiche.indicatifRadio}</dd></>}
        </dl>
      )}
      {wiki && <p className="fiche-stats-texte">{wiki.extrait}</p>}
      {etat === "ok" && !wiki && <p className="autour-note">Pas de descriptif trouvé pour {nom}.</p>}
      {wiki && (
        <p className="autour-note">
          Texte et image : <a href={wiki.lien} target="_blank" rel="noreferrer">Wikipédia, « {wiki.titre} »</a> (CC BY-SA)
        </p>
      )}
    </div>
  );
}
