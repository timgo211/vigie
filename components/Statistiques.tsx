"use client";
// Le panneau "Statistiques" : ce qui est passé près de toi (25 km), avec un onglet par type de véhicule :
// avions, bateaux, trains, bus/trams/métros et satellites (prochains passages au-dessus de toi).
import { useEffect, useState, type ReactNode } from "react";
import {
  lesPlusFrequents, listeBateauxRemarquables, listeRares, listeTrainsRares, nettoyerStats, RAYON_STATS_KM, statsVides,
  type AppareilVu, type BateauVu, type Record_, type Stats, type TrainRare, type TrainVu,
} from "@/lib/stats.ts";
import { codeCompagnie } from "@/lib/filtres.ts";
import { cleSujet, serviceTrain, TRAINS_CONNUS } from "@/lib/fiche-stats.ts";
import { nomPavillon } from "@/lib/pavillons.ts";
import { lire, ecrire } from "@/lib/memoire-appareil.ts";
import type { Point } from "@/lib/distance.ts";
import type { Passage } from "@/lib/passages.ts";
import FicheStats, { nomCompagnie, nomModele, type ChoixFiche } from "./FicheStats";

export const CLE_STATS = "vigie-stats";
const CLE_ONGLET = "vigie-stats-onglet";

type Onglet = "avions" | "bateaux" | "trains" | "urbains" | "satellites";
const ONGLETS: { id: Onglet; emoji: string; nom: string }[] = [
  { id: "avions", emoji: "✈️", nom: "Avions" },
  { id: "bateaux", emoji: "🚢", nom: "Bateaux" },
  { id: "trains", emoji: "🚆", nom: "Trains" },
  { id: "urbains", emoji: "🚌", nom: "Bus, trams" },
  { id: "satellites", emoji: "🛰️", nom: "Satellites" },
];

const date = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const jour = (ms: number) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const heure = (ms: number) => new Date(ms).toLocaleString("fr-FR", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const km = (v: number) => `${v.toLocaleString("fr-FR")} km`;

/** L'avion d'un record (on ne connaît que son nom et son code hex). */
const appareilDuRecord = (r: Record_): AppareilVu => ({ hex: r.hex!, nom: r.nom, immat: null, type: null, compagnie: codeCompagnie(r.nom), date: r.date });
/** Le bateau d'un record. */
const bateauDuRecord = (r: Record_): BateauVu => ({ mmsi: r.mmsi!, nom: r.nom, type: null, date: r.date });

/** Un titre de section, puis une liste classée « nom · nombre » (rien si la liste est vide). */
function Classement({ titre, comptes, libelle, surToucher }: {
  titre: string; comptes: Record<string, number> | undefined;
  libelle?: (cle: string) => string;
  /** Si fourni et non nul pour cette clé : la ligne est touchable. */
  surToucher?: (cle: string) => (() => void) | null;
}) {
  const liste = lesPlusFrequents(comptes ?? {});
  if (liste.length === 0) return null;
  return (
    <>
      <h3 className="fiche-sous-titre">{titre}</h3>
      <ol className="stats-liste">
        {liste.map(([cle, n]) => {
          const action = surToucher?.(cle);
          const texte = libelle ? libelle(cle) : cle;
          return (
            <li key={cle}>
              {action ? <button type="button" className="stats-lien" onClick={action}>{texte}</button> : texte} · {n}
            </li>
          );
        })}
      </ol>
    </>
  );
}

export default function Statistiques({ surFermer, position }: { surFermer: () => void; position?: Point | null }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [choix, setChoix] = useState<ChoixFiche | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("avions");
  useEffect(() => {
    setStats(nettoyerStats(lire<Stats>(CLE_STATS, statsVides())));
    const garde = lire<string>(CLE_ONGLET, "avions");
    if (ONGLETS.some((o) => o.id === garde)) setOnglet(garde as Onglet);
  }, []);
  if (!stats) return null;
  const changerOnglet = (o: Onglet) => { setOnglet(o); ecrire(CLE_ONGLET, o); };
  const sujet = (code: string | null) => (code ? () => setChoix({ genre: "sujet", code }) : null);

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

  const nombres: Record<Onglet, number | null> = {
    avions: stats.avions, bateaux: stats.bateaux, trains: stats.trains, urbains: stats.urbains ?? 0, satellites: null,
  };
  let contenu: ReactNode;
  if (onglet === "avions") contenu = <OngletAvions stats={stats} setChoix={setChoix} />;
  else if (onglet === "bateaux") contenu = <OngletBateaux stats={stats} setChoix={setChoix} sujet={sujet} />;
  else if (onglet === "trains") contenu = <OngletTrains stats={stats} sujet={sujet} />;
  else if (onglet === "urbains") contenu = <OngletUrbains stats={stats} sujet={sujet} />;
  else contenu = <OngletSatellites position={position ?? null} sujet={sujet} />;

  return (
    <section className="historique" aria-label="Statistiques">
      {entete}
      <div className="onglets stats-onglets" role="tablist">
        {ONGLETS.map((o) => (
          <button
            key={o.id} type="button" role="tab" aria-selected={onglet === o.id}
            className={onglet === o.id ? "actif" : ""} onClick={() => changerOnglet(o.id)}
          >
            <span aria-hidden="true">{o.emoji}</span> {o.nom}{nombres[o.id] !== null ? <small> {nombres[o.id]}</small> : null}
          </button>
        ))}
      </div>
      {onglet !== "satellites" && (
        <p className="autour-note">Passé à moins de {RAYON_STATS_KM} km de toi depuis le {date(stats.depuis)} (quand Vigie est ouvert).</p>
      )}
      {contenu}
      {onglet !== "satellites" && <button
        type="button" className="filtre historique-effacer"
        onClick={() => { const vides = statsVides(); ecrire(CLE_STATS, vides); setStats(vides); }}
      >
        Remettre à zéro
      </button>}
    </section>
  );
}

function OngletAvions({ stats, setChoix }: { stats: Stats; setChoix: (c: ChoixFiche) => void }) {
  const r = stats.records;
  const rares = listeRares(stats);
  // Un nom de record : touchable s'il s'agit d'un avion (on a son code hex).
  const nomRecord = (rec: Record_) => rec.hex
    ? <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "appareil", appareil: appareilDuRecord(rec) })}>{rec.nom}</button>
    : rec.nom;
  return (
    <>
      <div className="stats-chiffres"><div><strong>{stats.avions}</strong><span>avions passés</span></div></div>
      <h3 className="fiche-sous-titre">Records</h3>
      <dl className="stats-records">
        {r.plusHaut && (<><dt>Le plus haut</dt><dd>{nomRecord(r.plusHaut)} · {r.plusHaut.valeur.toLocaleString("fr-FR")} ft ({Math.round(r.plusHaut.valeur * 0.3048).toLocaleString("fr-FR")} m)</dd></>)}
        {r.plusRapide && (<><dt>Le plus rapide</dt><dd>{nomRecord(r.plusRapide)} · {Math.round(r.plusRapide.valeur * 1.852)} km/h</dd></>)}
        {r.plusProche && (<><dt>Le plus proche</dt><dd>{nomRecord(r.plusProche)} · {km(r.plusProche.valeur)}</dd></>)}
      </dl>
      {!r.plusHaut && <p className="autour-note">Pas encore de record : laisse Vigie ouvert un moment.</p>}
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
        <p className="autour-note">Aucun pour l&apos;instant. Les A380, Beluga, 747, A340, MD-11, Antonov, avions anciens, historiques, militaires ou marqués remarquables qui passent près de toi s&apos;afficheront ici.</p>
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
      <Classement
        titre="Compagnies les plus vues" comptes={stats.compagnies}
        libelle={(c) => (nomCompagnie(c) === c ? c : `${nomCompagnie(c)} (${c})`)}
        surToucher={(c) => () => setChoix({ genre: "compagnie", code: c })}
      />
      <Classement
        titre="Modèles les plus vus" comptes={stats.types}
        libelle={(t) => (nomModele(t) === t ? t : `${nomModele(t)} (${t})`)}
        surToucher={(t) => () => setChoix({ genre: "modele", code: t })}
      />
      {(rares.length > 0 || lesPlusFrequents(stats.types).length > 0) && (
        <p className="autour-note">Touche un appareil, un modèle ou une compagnie pour voir sa fiche.</p>
      )}
    </>
  );
}

type Sujet = (code: string | null) => (() => void) | null;

function OngletBateaux({ stats, setChoix, sujet }: { stats: Stats; setChoix: (c: ChoixFiche) => void; sujet: Sujet }) {
  const r = stats.recordsBateaux ?? {};
  const remarquables = listeBateauxRemarquables(stats);
  const derniers = stats.bateauxDerniers ?? [];
  const nomRecord = (rec: Record_) => rec.mmsi
    ? <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "bateau", bateau: bateauDuRecord(rec) })}>{rec.nom}</button>
    : rec.nom;
  return (
    <>
      <div className="stats-chiffres"><div><strong>{stats.bateaux}</strong><span>bateaux passés</span></div></div>
      <h3 className="fiche-sous-titre">Records</h3>
      <dl className="stats-records">
        {r.plusRapide && (<><dt>Le plus rapide</dt><dd>{nomRecord(r.plusRapide)} · {r.plusRapide.valeur.toLocaleString("fr-FR")} nœuds ({Math.round(r.plusRapide.valeur * 1.852)} km/h)</dd></>)}
        {r.plusProche && (<><dt>Le plus proche</dt><dd>{nomRecord(r.plusProche)} · {km(r.plusProche.valeur)}</dd></>)}
      </dl>
      {!r.plusProche && <p className="autour-note">Pas encore de bateau : il faut être à moins de {RAYON_STATS_KM} km d&apos;une côte, d&apos;un fleuve ou d&apos;un lac suivi.</p>}
      <h3 className="fiche-sous-titre">Bateaux rares</h3>
      {remarquables.length > 0 ? (
        <ul className="stats-liste stats-rares">
          {remarquables.map((b) => (
            <li key={b.mmsi}>
              <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "bateau", bateau: b })}>{b.type} · {b.nom}</button>
              <span className="historique-date"> {b.passages > 1 ? `${b.passages} fois, ` : ""}le {jour(b.date)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="autour-note">Aucun pour l&apos;instant. Les navires militaires, de police, de sauvetage, pilotes ou à grande vitesse s&apos;afficheront ici.</p>
      )}
      {derniers.length > 0 && (
        <>
          <h3 className="fiche-sous-titre">Derniers passages</h3>
          <ul className="stats-liste stats-rares">
            {derniers.map((b) => (
              <li key={b.mmsi}>
                <button type="button" className="stats-lien" onClick={() => setChoix({ genre: "bateau", bateau: b })}>{b.nom}{b.type ? ` · ${b.type}` : ""}</button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Classement titre="Pavillons les plus vus" comptes={stats.bateauxPavillons} libelle={nomPavillon} />
      <Classement titre="Types les plus vus" comptes={stats.bateauxTypes} surToucher={(t) => sujet(cleSujet("navire", t))} />
      {derniers.length > 0 && <p className="autour-note">Touche un bateau ou un type pour voir sa fiche.</p>}
    </>
  );
}

/** La fiche d'un train : son service s'il est connu (TGV inOui, Eurostar…), sinon son genre. */
const sujetDuTrain = (sujet: Sujet, nom: string, genre: string, urbain = false) => {
  const service = urbain ? null : serviceTrain(nom);
  return sujet((service && cleSujet("service", service.cle)) || cleSujet(urbain ? "urbain" : "train", genre));
};

/** Liste de trains ou de lignes rares. */
function ListeRares({ titre, liste, vide, action }: { titre: string; liste: TrainRare[]; vide: string; action: (t: TrainRare) => (() => void) | null }) {
  return (
    <>
      <h3 className="fiche-sous-titre">{titre}</h3>
      {liste.length > 0 ? (
        <ul className="stats-liste stats-rares">
          {liste.map((t) => {
            const a = action(t);
            const texte = `${t.emoji} ${t.raison} · ${t.nom}`;
            return (
              <li key={t.nom}>
                {a ? <button type="button" className="stats-lien" onClick={a}>{texte}</button> : texte}
                <span className="historique-date"> {t.passages > 1 ? `${t.passages} fois, ` : ""}le {jour(t.date)}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className="autour-note">{vide}</p>}
    </>
  );
}

/** Derniers passages de trains ou de bus/trams. */
function ListeDerniers({ liste, action }: { liste: TrainVu[]; action: (t: TrainVu) => (() => void) | null }) {
  if (liste.length === 0) return null;
  return (
    <>
      <h3 className="fiche-sous-titre">Derniers passages</h3>
      <ul className="stats-liste stats-rares">
        {liste.map((t) => {
          const a = action(t);
          const texte = `${t.nom} · ${t.depuis} → ${t.vers}`;
          return (
            <li key={t.id}>
              {a ? <button type="button" className="stats-lien" onClick={a}>{texte}</button> : texte}
              <span className="historique-date"> {t.retardMin > 0 ? `+${t.retardMin} min, ` : ""}le {jour(t.date)}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function OngletTrains({ stats, sujet }: { stats: Stats; sujet: Sujet }) {
  const r = stats.recordsTrains ?? {};
  const derniers = stats.trainsDerniers ?? [];
  const nomRecord = (rec: Record_) => {
    const action = sujetDuTrain(sujet, rec.nom, rec.genre ?? "");
    return action ? <button type="button" className="stats-lien" onClick={action}>{rec.nom}</button> : rec.nom;
  };
  const nomService = (cle: string) => TRAINS_CONNUS.find((t) => t.cle === cle)?.nom ?? cle;
  return (
    <>
      <div className="stats-chiffres"><div><strong>{stats.trains}</strong><span>trains passés</span></div></div>
      <h3 className="fiche-sous-titre">Records</h3>
      <dl className="stats-records">
        {r.plusRapide && (<><dt>Le plus rapide</dt><dd>{nomRecord(r.plusRapide)} · {r.plusRapide.valeur} km/h (moyenne estimée)</dd></>)}
        {r.plusEnRetard && (<><dt>Le plus en retard</dt><dd>{nomRecord(r.plusEnRetard)} · {r.plusEnRetard.valeur} min</dd></>)}
        {r.plusProche && (<><dt>Le plus proche</dt><dd>{nomRecord(r.plusProche)} · {km(r.plusProche.valeur)}</dd></>)}
      </dl>
      {!r.plusProche && !r.plusRapide && !r.plusEnRetard && <p className="autour-note">Pas encore de train : laisse Vigie ouvert avec les trains affichés.</p>}
      <ListeRares
        titre="Trains rares" liste={listeTrainsRares(stats.trainsRares)}
        vide="Aucun pour l'instant. Les trains de nuit, Eurostar, ICE, Lyria, Frecciarossa ou AVE qui passent près de toi s'afficheront ici."
        action={(t) => sujetDuTrain(sujet, t.nom, t.genre)}
      />
      <ListeDerniers liste={derniers} action={(t) => sujetDuTrain(sujet, t.nom, t.genre)} />
      <Classement titre="Services les plus vus" comptes={stats.trainsServices} libelle={nomService} surToucher={(c) => sujet(cleSujet("service", c))} />
      <Classement titre="Genres les plus vus" comptes={stats.trainsGenres} surToucher={(g) => sujet(cleSujet("train", g))} />
      {derniers.length > 0 && <p className="autour-note">Touche un train, un service ou un genre pour voir sa fiche.</p>}
    </>
  );
}

function OngletUrbains({ stats, sujet }: { stats: Stats; sujet: Sujet }) {
  const r = stats.recordsUrbains ?? {};
  const vide = !stats.urbains;
  const nomRecord = (rec: Record_) => {
    const action = sujet(cleSujet("urbain", rec.genre ?? ""));
    return action ? <button type="button" className="stats-lien" onClick={action}>{rec.nom}</button> : rec.nom;
  };
  return (
    <>
      <div className="stats-chiffres"><div><strong>{stats.urbains ?? 0}</strong><span>bus, trams et métros passés</span></div></div>
      <h3 className="fiche-sous-titre">Records</h3>
      <dl className="stats-records">
        {r.plusRapide && (<><dt>Le plus rapide</dt><dd>{nomRecord(r.plusRapide)} · {r.plusRapide.valeur} km/h (moyenne estimée)</dd></>)}
        {r.plusProche && (<><dt>Le plus proche</dt><dd>{nomRecord(r.plusProche)} · {km(r.plusProche.valeur)}</dd></>)}
      </dl>
      {vide && <p className="autour-note">Rien pour l&apos;instant : affiche les bus, trams et métros sur la carte (filtres) et laisse Vigie ouvert.</p>}
      <ListeRares
        titre="Lignes rares" liste={listeTrainsRares(stats.urbainsRares)}
        vide="Aucune pour l'instant. Les funiculaires, téléphériques, navettes fluviales et bus de nuit s'afficheront ici."
        action={(t) => sujet(cleSujet("urbain", t.genre))}
      />
      <ListeDerniers liste={stats.urbainsDerniers ?? []} action={(t) => sujet(cleSujet("urbain", t.genre))} />
      <Classement titre="Réseaux les plus vus (GPS en direct)" comptes={stats.urbainsReseaux} />
      <Classement titre="Types les plus vus" comptes={stats.urbainsGenres} surToucher={(g) => sujet(cleSujet("urbain", g))} />
      <Classement titre="Lignes les plus vues" comptes={stats.urbainsLignes} />
      {!vide && <p className="autour-note">Touche une ligne ou un type pour voir sa fiche.</p>}
    </>
  );
}

/** Nom court d'un satellite (« ISS (ZARYA) » → « ISS »). */
const nomSatellite = (nom: string) => (/^ISS/.test(nom) ? "ISS" : /^(CSS|TIANHE)/.test(nom) ? "Tiangong" : /^HST|HUBBLE/.test(nom) ? "Hubble" : nom);

/** Satellites : les prochains passages des stations et de Hubble au-dessus de toi (calculés à l'ouverture de l'onglet). */
function OngletSatellites({ position, sujet }: { position: Point | null; sujet: Sujet }) {
  const [liste, setListe] = useState<Passage[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const lat = position?.latitude, lon = position?.longitude;
  useEffect(() => {
    if (lat === undefined || lon === undefined) return;
    let actif = true;
    (async () => {
      const [{ lireSatellites }, { passages, SATELLITES_PASSAGES }] = await Promise.all([import("@/lib/espace.ts"), import("@/lib/passages.ts")]);
      const d = await fetch("/api/satellites?groupe=stations").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const sats = lireSatellites(d?.elements, "stations").filter((x) => SATELLITES_PASSAGES.has(x.id));
      if (!actif) return;
      if (sats.length === 0) { setErreur(true); return; }
      // 3 jours, passages à plus de 10° au-dessus de l'horizon.
      setListe(passages(sats, lat, lon, Date.now(), 3 * 24 * 60, 10, 20).map((p) => ({ ...p, nom: nomSatellite(p.nom) })).sort((a, b) => a.debut - b.debut));
    })().catch(() => { if (actif) setErreur(true); });
    return () => { actif = false; };
  }, [lat, lon]);

  if (lat === undefined) return <p className="autour-note">Active ta position pour voir les passages de satellites au-dessus de toi.</p>;
  if (erreur) return <p className="autour-note">Positions des satellites indisponibles pour le moment.</p>;
  if (!liste) return <p className="autour-note">Calcul des prochains passages…</p>;
  const visibles = liste.filter((p) => p.visible);
  const plusHaut = [...liste].sort((a, b) => b.hauteurMax - a.hauteurMax)[0];
  const plusLong = [...liste].sort((a, b) => (b.fin - b.debut) - (a.fin - a.debut))[0];
  const parSatellite: Record<string, number> = {};
  for (const p of liste) parSatellite[p.nom] = (parSatellite[p.nom] ?? 0) + 1;
  const idDe = (nom: string) => liste.find((p) => p.nom === nom)?.id;
  return (
    <>
      <p className="autour-note">ISS, Tiangong et Hubble au-dessus de toi dans les 3 prochains jours.</p>
      <div className="stats-chiffres">
        <div><strong>{liste.length}</strong><span>passages</span></div>
        <div><strong>{visibles.length}</strong><span>visibles à l&apos;œil nu</span></div>
      </div>
      {plusHaut && (
        <>
          <h3 className="fiche-sous-titre">Records</h3>
          <dl className="stats-records">
            <dt>Le prochain</dt>
            <dd>{liste[0].nom} · {heure(liste[0].debut)}</dd>
            <dt>Le plus haut</dt>
            <dd>{plusHaut.nom} · {Math.round(plusHaut.hauteurMax)}° le {heure(plusHaut.heureMax)}</dd>
            <dt>Le plus long</dt>
            <dd>{plusLong.nom} · {Math.round((plusLong.fin - plusLong.debut) / 60_000)} min le {heure(plusLong.debut)}</dd>
          </dl>
        </>
      )}
      <h3 className="fiche-sous-titre">Visibles à l&apos;œil nu</h3>
      {visibles.length > 0 ? (
        <ul className="stats-liste stats-rares">
          {visibles.map((p) => {
            const action = sujet(cleSujet("satellite", p.id));
            return (
              <li key={`${p.id}-${p.debut}`}>
                {action ? <button type="button" className="stats-lien" onClick={action}>{p.nom}</button> : p.nom}
                <span className="historique-date"> {heure(p.debut)}, {p.depuis} → {p.vers}, jusqu&apos;à {Math.round(p.hauteurMax)}°</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="autour-note">Aucun passage visible ces 3 prochains jours (ils se voient seulement à l&apos;aube ou au crépuscule).</p>
      )}
      <Classement titre="Passages par satellite" comptes={parSatellite} surToucher={(nom) => { const id = idDe(nom); return id ? sujet(cleSujet("satellite", id)) : null; }} />
      <p className="autour-note">Touche un satellite pour voir sa fiche.</p>
    </>
  );
}
