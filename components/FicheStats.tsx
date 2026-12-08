"use client";
// Fiche ouverte depuis les statistiques : un appareil (avion précis), un modèle, une compagnie,
// un bateau précis ou un sujet (type de bateau, genre de train, bus/tram/métro, satellite),
// avec un descriptif et une photo.
// - Bateau : /api/bateau (Open Waters).
// - Appareil : /api/vol (adsbdb + photo Planespotters, crédit du photographe obligatoire).
// - Modèle et compagnie : /api/fiche (texte et photo de Wikipédia, article toujours cité).
import { useEffect, useState } from "react";
import { cleSujet, SUJETS_WIKI, type FicheStats as Fiche } from "@/lib/fiche-stats.ts";
import type { InfosNavire } from "@/lib/navire.ts";
import { NOMS_COMPAGNIES, NOMS_TYPES_AVION } from "@/lib/filtres.ts";
import type { AppareilVu, AppareilRare, BateauVu, BateauRemarquable } from "@/lib/stats.ts";
import type { InfosVol } from "@/lib/vol.ts";

/** Ce qu'on a touché dans les statistiques. */
export type ChoixFiche =
  | { genre: "appareil"; appareil: AppareilVu | AppareilRare }
  | { genre: "modele"; code: string }
  | { genre: "compagnie"; code: string }
  | { genre: "bateau"; bateau: BateauVu | BateauRemarquable }
  /** Un sujet de SUJETS_WIKI (navire-cargo, train-nuit, urbain-tram, satellite-25544…). */
  | { genre: "sujet"; code: string };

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
  const [navire, setNavire] = useState<InfosNavire | null>(null);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [etat, setEtat] = useState<"chargement" | "ok" | "erreur">("chargement");
  const cle = choix.genre === "appareil" ? choix.appareil.hex : choix.genre === "bateau" ? `bateau/${choix.bateau.mmsi}` : `${choix.genre}/${choix.code}`;

  useEffect(() => {
    let actif = true;
    setEtat("chargement");
    setInfos(null);
    setFiche(null);
    setNavire(null);
    const adresse = choix.genre === "appareil"
      ? `/api/vol?hex=${encodeURIComponent(choix.appareil.hex)}`
      : choix.genre === "bateau"
        ? `/api/bateau?mmsi=${choix.bateau.mmsi}`
        : `/api/fiche?genre=${choix.genre}&code=${encodeURIComponent(choix.code)}`;
    fetch(adresse)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { infos?: InfosVol | InfosNavire; fiche?: Fiche }) => {
        if (!actif) return;
        if (d.infos && choix.genre === "bateau") setNavire(d.infos as InfosNavire);
        else if (d.infos) setInfos(d.infos as InfosVol);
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

  if (choix.genre === "bateau") {
    const b = choix.bateau;
    const remarquable = "passages" in b ? b : null;
    const sujet = b.type ? cleSujet("navire", b.type) : null;
    const dimensions = navire?.longueur ? `${navire.longueur} m${navire.largeur ? ` × ${navire.largeur} m` : ""}` : null;
    return (
      <div className="fiche-stats">
        {retour}
        <h3 className="fiche-stats-titre">🚢 {b.nom}</h3>
        {b.type && <p className="fiche-stats-rare">{b.type}</p>}
        {etat === "chargement" && <p className="autour-note">Chargement de la fiche…</p>}
        {etat === "erreur" && <p className="autour-note">Fiche indisponible pour le moment.</p>}
        {navire?.photo && (
          <a className="vol-photo" href={navire.photo} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={navire.photo} alt={`Photo de ${b.nom}`} loading="lazy" />
            <span>Photo : Wikimedia Commons</span>
          </a>
        )}
        <dl className="stats-records">
          {navire?.pavillon && <><dt>Pavillon</dt><dd>{navire.pavillon}</dd></>}
          {dimensions && <><dt>Dimensions</dt><dd>{dimensions}</dd></>}
          {navire?.anneeConstruction && <><dt>Construit en</dt><dd>{navire.anneeConstruction}</dd></>}
          {(navire?.exploitant || navire?.proprietaire) && <><dt>Armateur</dt><dd>{navire.exploitant ?? navire.proprietaire}</dd></>}
          {navire?.portAttache && <><dt>Port d&apos;attache</dt><dd>{navire.portAttache}</dd></>}
          {navire?.destination && <><dt>Destination</dt><dd>{navire.destination}</dd></>}
          <dt>MMSI</dt><dd>{b.mmsi}</dd>
          {navire?.imo && <><dt>IMO</dt><dd>{navire.imo}</dd></>}
          {remarquable ? (
            <><dt>Vu</dt><dd>{remarquable.passages} fois, du {date(remarquable.premier)} au {date(remarquable.date)}</dd></>
          ) : (
            <><dt>Vu le</dt><dd>{date(b.date)}</dd></>
          )}
        </dl>
        {sujet && (
          <div className="fiche-stats-liens">
            <button type="button" className="stats-lien" onClick={() => surChoisir({ genre: "sujet", code: sujet })}>En savoir plus : {b.type}</button>
          </div>
        )}
      </div>
    );
  }

  const nom = fiche?.nom ?? (choix.genre === "modele" ? nomModele(choix.code) : choix.genre === "compagnie" ? nomCompagnie(choix.code) : SUJETS_WIKI[choix.code]?.nom ?? choix.code);
  const wiki = fiche?.wiki ?? null;
  return (
    <div className="fiche-stats">
      {retour}
      <h3 className="fiche-stats-titre">{nom}</h3>
      {choix.genre !== "sujet" && <p className="autour-note">{choix.genre === "modele" ? `Modèle ${choix.code}` : `Compagnie ${choix.code}`}</p>}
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
