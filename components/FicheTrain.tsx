// La fiche d'un train en mouvement (position estimée à partir des horaires).
"use client";
import type { DetailsTrain, Train } from "@/lib/trains-monde.ts";
import FicheRepliee, { BoutonPartager, BoutonReduire, BoutonsVue } from "./FicheRepliee";
import Onglets from "./Onglets";
import PhotoLibre from "./PhotoLibre";
import { tramTrain } from "@/lib/fiche-stats.ts";
import type { ReactNode } from "react";

type Props = {
  train: Train;
  /** Détails (opérateur, arrêts…) chargés par la carte, null en attendant. */
  details: DetailsTrain | null;
  surFermer: () => void;
  replie: boolean;
  surReduire: () => void;
  surDeplier: () => void;
  /** Vue spéciale en cours : 3D de l'extérieur ou cockpit (à bord). */
  vue?: "3d" | "cockpit" | null;
  surVue?: (v: "3d" | "cockpit") => void;
  /** Contenu de l'onglet « Historique » (trajets passés). */
  historique?: ReactNode;
};

/**
 * La frise des arrêts : ceux déjà desservis (grisés), la position du véhicule,
 * le prochain arrêt (mis en avant) et les suivants, avec leurs horaires.
 */
function FriseArrets({ arrets, nom }: { arrets: DetailsTrain["arrets"]; nom: string }) {
  const maintenant = Date.now();
  // Le prochain arrêt : le premier dont l'heure n'est pas encore passée.
  let prochain = arrets.findIndex((a) => a.heure === null || a.heure >= maintenant);
  if (prochain === -1) prochain = arrets.length;
  return (
    <ol className="frise-arrets" aria-label="Arrêts">
      {arrets.map((a, i) => (
        <li key={`${a.nom}-${i}`} className={i < prochain ? "passe" : i === prochain ? "prochain" : ""}>
          {i === prochain && prochain > 0 && <span className="frise-ici">🚆 {nom} est ici</span>}
          <span className="frise-nom">{a.nom}{a.voie ? <span className="fiche-petit"> · voie {a.voie}</span> : null}</span>
          <span className={`frise-heure ${a.supprime ? "etat-supprime" : a.retardMin > 0 ? "etat-retard" : ""}`}>
            {a.supprime ? "supprimé" : a.heure !== null ? heure(a.heure) : "—"}
            {!a.supprime && a.retardMin > 0 ? ` (+${a.retardMin})` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Adresse de la photo du type de train (le serveur la choisit d'après le nom, le genre et l'opérateur). */
function adressePhoto(train: Train, operateur: string | null | undefined): string {
  const p = new URLSearchParams({ type: "train", nom: train.nom, genre: train.genre });
  if (operateur) p.set("operateur", operateur);
  return `/api/photo?${p}`;
}

/** "14:05" */
function heure(ms: number): string {
  return new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export default function FicheTrain({ train, details, surFermer, replie, surReduire, surDeplier, vue, surVue, historique }: Props) {

  // Bus ou tram suivi par son vrai GPS : fiche simple (pas d'horaires).
  if (train.gps) {
    const resume = `${train.vers ? `vers ${train.vers} · ` : ""}GPS en direct${train.vitesseKmh !== null ? ` · ${train.vitesseKmh} km/h` : ""}`;
    if (replie) return <FicheRepliee titre={train.nom} resume={resume} surDeplier={surDeplier} surFermer={surFermer} />;
    return (
      <aside className="fiche fiche-avion fiche-train" aria-label="Fiche du véhicule">
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
        <BoutonReduire surReduire={surReduire} />
        <h2>{train.nom}</h2>
        <Onglets historique={historique}>
        <p className="fiche-note">{train.genre} · {train.gps}</p>
        <PhotoLibre adresse={adressePhoto(train, null)} alt={`Photo d'un ${train.genre.toLowerCase()}`} note="photo du type de véhicule" />
        <dl>
          {train.vers && (<><dt>Direction</dt><dd>{train.vers}</dd></>)}
          {train.vitesseKmh !== null && (<><dt>Vitesse</dt><dd>{train.vitesseKmh} km/h</dd></>)}
          <dt>Position</dt><dd>GPS, vue à {heure(train.depart)}</dd>
        </dl>
        <p className="fiche-note fiche-petit">Position GPS réelle publiée par le réseau (source : {train.gps}, licence ODbL).</p>
        </Onglets>
        {surVue && <BoutonsVue vue={vue ?? null} surVue={surVue} />}
      </aside>
    );
  }

  const retard = train.retardMin > 0 ? `+${train.retardMin} min` : train.tempsReel ? "à l'heure" : "horaire prévu";

  if (replie) {
    return (
      <FicheRepliee
        titre={train.nom}
        resume={`vers ${train.vers} · ${heure(train.arrivee)} · ${retard}${train.vitesseKmh !== null ? ` · ~${train.vitesseKmh} km/h` : ""}`}
        surDeplier={surDeplier}
        surFermer={surFermer}
      />
    );
  }

  return (
    <aside className="fiche fiche-avion fiche-train" aria-label="Fiche du train">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <BoutonPartager
        titre={train.nom}
        parametres={{ train: train.id, lat: train.latitude.toFixed(3), lon: train.longitude.toFixed(3) }}
      />
      <h2>{train.nom}</h2>
      <Onglets historique={historique}>
      <p className="fiche-note">{tramTrain(details?.operateur) ? "Tram-train" : train.genre}</p>
      <PhotoLibre
        adresse={details !== null ? adressePhoto(train, details.operateur) : null}
        alt={`Photo du type de train ${train.nom}`}
        note="photo du type de train"
      />
      {details?.supprime && <p className="fiche-note etat-supprime">Train supprimé</p>}
      <dl>
        {details?.operateur && (<><dt>Opérateur</dt><dd>{details.operateur}</dd></>)}
        {details?.ligne && details.ligne !== train.nom && (<><dt>Ligne</dt><dd>{details.ligne}</dd></>)}
        {(details?.origine || details?.terminus) && (<><dt>Trajet</dt><dd>{details.origine} → {details.terminus}</dd></>)}
        <dt>Depuis</dt><dd>{train.depuis} ({heure(train.depart)})</dd>
        <dt>Prochain arrêt</dt><dd>{train.vers} ({heure(train.arrivee)})</dd>
        {train.vitesseKmh !== null && (<><dt>Vitesse</dt><dd>~{train.vitesseKmh} km/h <span className="fiche-petit">(moyenne estimée)</span></dd></>)}
        <dt>Retard</dt>
        <dd className={train.retardMin > 0 ? "etat-retard" : "etat-ok"}>{retard}</dd>
        {details?.velos !== null && details?.velos !== undefined && (<><dt>Vélos</dt><dd>{details.velos ? "acceptés" : "non"}</dd></>)}
      </dl>
      {details && details.alertes.length > 0 && (
        <ul className="gare-alertes">{details.alertes.map((a) => <li key={a}><strong>{a}</strong></li>)}</ul>
      )}
      {details && details.arrets.length > 0 && <FriseArrets arrets={details.arrets} nom={train.nom} />}
      <p className="fiche-note fiche-petit">
        Position estimée d&apos;après les horaires{train.tempsReel ? " et les retards en direct" : ""} (source : Transitous).
        Pas un GPS : le train peut être un peu en avance ou en retard sur ce point.
      </p>
      </Onglets>
      {surVue && <BoutonsVue vue={vue ?? null} surVue={surVue} />}
    </aside>
  );
}
