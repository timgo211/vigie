// La fiche d'un avion, affichée quand on clique dessus.
// Elle montre d'abord les infos en direct (adsb.lol), puis, quand elles
// arrivent, les détails du vol (compagnie, départ, arrivée, photo…).
import { categorieEnClair, paysImmatriculation, type Avion } from "@/lib/avions.ts";
import { distanceKm } from "@/lib/distance.ts";
import { minutesRestantes, routeCoherente, type Aeroport } from "@/lib/vol.ts";
import type { DetailsVol } from "./Carte";
import FicheRepliee, { BoutonPartager, BoutonReduire, BoutonsVue } from "./FicheRepliee";
import Onglets from "./Onglets";
import type { ReactNode } from "react";

type Props = {
  avion: Avion;
  /** Détails du vol (null tant qu'ils chargent ou s'ils sont introuvables). */
  vol: DetailsVol | null;
  /** Positions vues dans l'appli ([longitude, latitude]), pour vérifier la route annoncée. */
  trace?: [number, number][];
  /** Distance jusqu'à l'aéroport d'arrivée, si on le connaît. */
  distanceRestanteKm: number | null;
  surFermer: () => void;
  /** Est-ce un favori ? (étoile pleine) */
  favori: boolean;
  surFavori: () => void;
  /** Fiche réduite en petit bandeau (pendant qu'on bouge la carte) ? */
  replie: boolean;
  /** Vue spéciale en cours : 3D de l'extérieur ou cockpit (à bord). */
  vue?: "3d" | "cockpit" | null;
  surVue?: (v: "3d" | "cockpit") => void;
  /** Contenu de l'onglet « Historique » (trajets passés). */
  historique?: ReactNode;
  surReduire: () => void;
  surDeplier: () => void;
};

/** Affiche une valeur, ou un tiret si elle est inconnue. */
function ou(valeur: string | number | null | undefined, unite = ""): string {
  if (valeur === null || valeur === undefined || valeur === "") return "—";
  return typeof valeur === "number" ? `${Math.round(valeur).toLocaleString("fr-FR")}${unite}` : valeur;
}

/** "CDG" + "Paris" pour un aéroport. */
function Escale({ aeroport, sens }: { aeroport: Aeroport | null | undefined; sens: string }) {
  return (
    <div className="vol-escale">
      <span className="vol-code">{aeroport?.iata ?? aeroport?.icao ?? "?"}</span>
      <span className="vol-ville">{aeroport ? (aeroport.ville ?? aeroport.nom) : sens}</span>
    </div>
  );
}

/** "1 h 25" à partir d'un nombre de minutes. */
function duree(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

/** Montée, descente ou palier, d'après la vitesse verticale. */
function tendance(vitesseVerticale: number | null): string {
  if (vitesseVerticale === null) return "—";
  if (vitesseVerticale > 300) return `↗ monte (${ou(vitesseVerticale, " ft/min")})`;
  if (vitesseVerticale < -300) return `↘ descend (${ou(Math.abs(vitesseVerticale), " ft/min")})`;
  return "→ en palier";
}

export default function FicheAvion({ avion, vol, trace, distanceRestanteKm, surFermer, favori, surFavori, replie, surReduire, surDeplier, vue, surVue, historique }: Props) {
  const p = avion.plus;
  const altitude = avion.altitude === "sol" ? "Au sol" : ou(avion.altitude, " ft");
  const infosBrutes = vol?.infos ?? null;
  // La base d'indicatifs se trompe parfois de route : si elle ne colle pas
  // avec la position et le cap de l'avion, on ne l'affiche pas.
  const routeDouteuse = infosBrutes !== null && !routeCoherente(avion, infosBrutes.depart, infosBrutes.arrivee, trace);
  const infos = infosBrutes && routeDouteuse ? { ...infosBrutes, depart: null, arrivee: null } : infosBrutes;
  const reste = !routeDouteuse && distanceRestanteKm !== null && avion.altitude !== "sol" ? minutesRestantes(distanceRestanteKm, avion.vitesse) : null;
  const arriveeVers = reste !== null
    ? new Date(Date.now() + reste * 60_000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : null;

  // Avancement du vol : part de la distance déjà faite entre départ et arrivée.
  let avancement: number | null = null;
  if (infos?.depart && infos.arrivee && distanceRestanteKm !== null) {
    const total = distanceKm(infos.depart, infos.arrivee);
    if (total > 0) avancement = Math.min(1, Math.max(0, 1 - distanceRestanteKm / total));
  }

  const titre = avion.indicatif || avion.immatriculation || "Indicatif inconnu";

  // Pas de départ ni d'arrivée à montrer : on dit pourquoi, au lieu de ne rien afficher.
  const messageSansRoute = !avion.indicatif
    ? "Trajet inconnu : l'avion n'envoie pas de numéro de vol."
    : vol === null
      ? "Recherche du trajet…"
      : routeDouteuse && infosBrutes
        ? `Trajet inconnu : la route annoncée (${infosBrutes.depart?.iata ?? infosBrutes.depart?.icao ?? "?"} → ${infosBrutes.arrivee?.iata ?? infosBrutes.arrivee?.icao ?? "?"}) ne colle pas avec la direction de l'avion, elle n'est donc pas affichée.`
        : vol.infos === null
          ? "Trajet inconnu : les détails du vol sont indisponibles pour le moment."
          : `Trajet inconnu : aucune des bases de routes (adsbdb, adsb.lol, hexdb) ne connaît le vol ${avion.indicatif}.`;

  // Fiche réduite : juste l'essentiel, pour laisser la place à la carte.
  if (replie) {
    const route = infos?.depart || infos?.arrivee
      ? `${infos?.depart?.iata ?? infos?.depart?.icao ?? "?"} → ${infos?.arrivee?.iata ?? infos?.arrivee?.icao ?? "?"} · `
      : "";
    return (
      <FicheRepliee
        titre={titre}
        resume={`${route}${altitude} · ${ou(avion.vitesse, " nœuds")}`}
        surDeplier={surDeplier}
        surFermer={surFermer}
      />
    );
  }

  return (
    <aside className="fiche fiche-avion" aria-label="Fiche de l'avion">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <BoutonPartager
        titre={avion.indicatif || avion.immatriculation || avion.hex}
        parametres={{ avion: avion.hex, lat: avion.latitude.toFixed(3), lon: avion.longitude.toFixed(3) }}
      />
      <button
        className={`fiche-etoile ${favori ? "actif" : ""}`}
        onClick={surFavori}
        aria-pressed={favori}
        aria-label={favori ? "Retirer des favoris" : "Ajouter aux favoris"}
        title={favori ? "Retirer des favoris" : "Ajouter aux favoris (alerte quand il approche)"}
      >
        {favori ? "★" : "☆"}
      </button>
      <h2>{titre}</h2>
      <Onglets historique={historique}>
      {infos?.compagnie && <p className="fiche-note">{infos.compagnie}</p>}

      {infos?.miniature && (
        <a className="vol-photo" href={infos.photo ?? infos.miniature} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={infos.miniature} alt={`Photo de ${avion.immatriculation ?? "l'avion"}`} loading="lazy" />
          <span>
            {infos.sourcePhoto === "planespotters"
              ? `© ${infos.photographe ?? "photographe"} · Planespotters.net`
              : "Photo : airport-data.com"}
          </span>
        </a>
      )}

      {(infos?.depart || infos?.arrivee) ? (
        <div className="vol-route">
          <Escale aeroport={infos.depart} sens="Départ" />
          <div className="vol-barre" aria-label={avancement !== null ? `${Math.round(avancement * 100)} % du trajet` : undefined}>
            <div style={{ width: `${Math.round((avancement ?? 0) * 100)}%` }} />
            <span style={{ left: `${Math.round((avancement ?? 0.5) * 100)}%` }}>✈</span>
          </div>
          <Escale aeroport={infos.arrivee} sens="Arrivée" />
        </div>
      ) : (
        <p className="fiche-note vol-sans-route">{messageSansRoute}</p>
      )}
      {reste !== null && arriveeVers && (
        <p className="fiche-note">
          Arrivée estimée vers {arriveeVers} (dans {duree(reste)}, {ou(distanceRestanteKm, " km")} restants)
        </p>
      )}

      <dl>
        <dt>Altitude</dt><dd>{altitude}</dd>
        <dt>Tendance</dt><dd>{avion.altitude === "sol" ? "—" : tendance(avion.vitesseVerticale)}</dd>
        <dt>Vitesse</dt><dd>{ou(avion.vitesse, " nœuds")}{avion.vitesse ? ` (${ou(avion.vitesse * 1.852, " km/h")})` : ""}</dd>
        <dt>Cap</dt><dd>{ou(avion.cap, "°")}</dd>
        {p?.altitudeGps !== undefined && (<><dt>Altitude GPS</dt><dd>{ou(p.altitudeGps, " ft")}</dd></>)}
        {p?.altitudeVisee !== undefined && (<><dt>Altitude visée</dt><dd>{ou(p.altitudeVisee, " ft")}</dd></>)}
        {(p?.vitesseAir !== undefined || p?.mach !== undefined) && (
          <><dt>Vitesse air</dt><dd>{[p?.vitesseAir !== undefined ? ou(p.vitesseAir, " nœuds") : null, p?.mach !== undefined ? `Mach ${p.mach.toFixed(2)}` : null].filter(Boolean).join(" · ")}</dd></>
        )}
        {p?.ventVitesse !== undefined && (<><dt>Vent en altitude</dt><dd>{ou(p.ventVitesse, " nœuds")} du {ou(p.ventDirection, "°")}</dd></>)}
        {p?.temperature !== undefined && (<><dt>Température ext.</dt><dd>{ou(p.temperature, " °C")}</dd></>)}
        <dt>Appareil</dt><dd>{infos?.modele ?? p?.description ?? ou(avion.type)}</dd>
        {categorieEnClair(p?.categorie) && (<><dt>Catégorie</dt><dd>{categorieEnClair(p?.categorie)}</dd></>)}
        {p?.annee && (<><dt>Construit en</dt><dd>{p.annee} ({new Date().getFullYear() - p.annee} ans)</dd></>)}
        <dt>Immatriculation</dt><dd>{ou(avion.immatriculation)}</dd>
        {paysImmatriculation(avion.immatriculation) && (<><dt>Pays</dt><dd>{paysImmatriculation(avion.immatriculation)}</dd></>)}
        {(infos?.proprietaire || p?.exploitant) && (
          <><dt>Propriétaire</dt><dd>{infos?.proprietaire ?? p?.exploitant}{infos?.paysProprietaire ? ` (${infos.paysProprietaire})` : ""}</dd></>
        )}
        {p?.militaire && (<><dt>Statut</dt><dd>🎖️ Militaire</dd></>)}
        {p?.urgence && (<><dt>Urgence</dt><dd className="etat-supprime">⚠️ {p.urgence}</dd></>)}
        <dt>Code OACI</dt><dd>{avion.hex.toUpperCase()}</dd>
        {p?.vuIlYa !== undefined && (<><dt>Dernier signal</dt><dd>il y a {Math.round(p.vuIlYa)} s</dd></>)}
        <dt>Transpondeur</dt><dd>{avion.squawk === "7700" ? "7700 (urgence)" : ou(avion.squawk)}</dd>
      </dl>
      {(infos?.arrivee || infos?.depart) && (
        <p className="fiche-note fiche-petit">Route : {infos?.sourceRoute === "adsb.lol" ? "base de routes adsb.lol" : infos?.sourceRoute === "hexdb" ? "hexdb.io" : "adsbdb.com"}. Trait plein : positions vues dans Vigie. Trait clair : début du vol estimé depuis le départ. Pointillés : route directe jusqu'à l'arrivée (pas le plan de vol réel).</p>
      )}
      </Onglets>
      {surVue && <BoutonsVue vue={vue ?? null} surVue={surVue} />}
    </aside>
  );
}
