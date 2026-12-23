"use client";
// La carte principale : fond OpenFreeMap + un calque avions + un calque bateaux.
// "use client" signifie que ce composant s'exécute dans le navigateur
// (la carte a besoin de la fenêtre, de la géolocalisation, etc.).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Map as CarteMapLibre, FilterSpecification, GeoJSONSource, MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Avion } from "@/lib/avions.ts";
import type { Bateau } from "@/lib/bateaux.ts";
import type { Gare } from "@/lib/trains.ts";
import { autourDe, cercle, distanceKm, type Point } from "@/lib/distance.ts";
import { ajouterPositions, capVers, orthodromie, routeCoherente, type Historique, type InfosVol } from "@/lib/vol.ts";
import type { InfosNavire, TraceNavire } from "@/lib/navire.ts";
import { couperTrace, trainsMaintenant, type DetailsTrain, type SegmentTrain, type Train } from "@/lib/trains-monde.ts";
import { ajouterHistorique } from "@/lib/historique.ts";
import { idTrain, messagesAlerte, nouveauxArrivants, type MessageAlerte, type Proximite } from "@/lib/alertes.ts";
import { lire, ecrire } from "@/lib/memoire-appareil.ts";
import { CLE_ECONOMIE, intervalleCarte, pageVisible, rechargerBateaux, POSITION_ECONOME, useEconomie } from "@/lib/economie.ts";
import { arbresVersGeoJSON, CLASSES_VEGETATION, CLASSES_VOIES, DETAIL_ARBRES, garderTuilesProches, planterArbres, type Tuile, type Vegetation } from "@/lib/arbres.ts";
import { COULOIR, COULOIR_VILLE, couloirARefaire, couloirDevant, filtreHorsCouloir, pointVers, type Couloir, type ReglageCouloir } from "@/lib/cabine.ts";
import { accrocherALaVoie, altitudeCabine, decalageGauche, DEMI_VOIE_M, enMetres, RAILS, VOIE } from "@/lib/voie.ts";
import { DOUCEUR_RECUE, DOUCEUR_TRAIN, imagesCockpit, predire, PROLONGER_MAX_MS, rapprocher, type Camera, type Suivi } from "@/lib/pilote.ts";
import { EXPRESSION_FACADE, EXPRESSION_TOIT, facades } from "@/lib/facades.ts";
import { activerVeille, arreterVeille, notifier, notificationsPossibles, preparerNotifications } from "@/lib/notifications.ts";
import { arreterSurveillance, dansLAppli, demarrerSurveillance, surveillanceEnregistree } from "@/lib/appli.ts";
import AutourDeMoi, { type Proche } from "./AutourDeMoi";
import FiltresPlus from "./FiltresPlus";
import Parametres from "./Parametres";
import Statistiques, { CLE_STATS } from "./Statistiques";
import Survols, { CLE_SURVOLS } from "./Survols";
import ModeCiel from "./ModeCiel";
import { chargerAvions } from "@/lib/avions-direct.ts";
import { ECHELLE_FORME, FORMES_AVION, formeAvion, imageAvion } from "@/lib/silhouettes-avions.ts";
import { chargerJSON } from "@/lib/charger.ts";
import Spotter, { type ObjetCourant } from "./Spotter";
import Replay from "./Replay";
import Classement from "./Classement";
import type { Observation } from "@/lib/spotter.ts";
import type { Instantane } from "@/lib/replay.ts";
import dynamic from "next/dynamic";

import { adresseVent, convertirVent, grille, RADAR_ZOOM_MAX, RAINVIEWER_INDEX, tuilesRadar, type Vent } from "@/lib/meteo.ts";
import { noterPassages, statsVides, type Stats } from "@/lib/stats.ts";
import { couleurBruit, lireJournal, noterSurvols, type JournalSurvols } from "@/lib/survols.ts";
import { volSpecial } from "@/lib/vols-speciaux.ts";
import { cercleDeZone, COINS_MAX, COINS_MIN, dansZone, lireZone, type Zone } from "@/lib/zone.ts";
import { CHOIX_PASSAGES_VIDE, lireChoixPassages, type ChoixPassages } from "@/lib/choix-passages.ts";
import { CLE_THEME, themeChoisi, type Theme } from "@/lib/theme.ts";
import { dansHeureCalme, type HeureCalme } from "@/lib/calme.ts";
import FicheAeroport from "./FicheAeroport";
import FichePort from "./FichePort";
import { convertirAeroports, convertirPorts, type Aeroport, type Port } from "@/lib/lieux.ts";
import HistoriqueAlertes from "./Historique";
import { filtrerAvions, filtrerBateaux, filtrerTrains, codeCompagnie, compterGenres, debutDe, optionsCompletes, NOMS_COMPAGNIES, NOMS_TYPES_AVION, TYPES_BATEAU, TYPES_TRAIN, TYPES_URBAIN, filtresActifs, lireFiltres, SANS_FILTRE, type FiltresDetail } from "@/lib/filtres.ts";
import FicheAvion from "./FicheAvion";
import FicheBateau from "./FicheBateau";
import FicheGare from "./FicheGare";
import FicheTrain from "./FicheTrain";
import Filtres, { type Calques } from "./Filtres";
import Recherche, { type Resultat } from "./Recherche";
import Cockpit, { type InfosCockpit } from "./Cockpit";
import HistoriqueTrajets from "./HistoriqueTrajets";
import { noterPosition, type Carnet } from "@/lib/carnet.ts";
import { agrandissement, COULEUR_DEFAUT, genreAvion, genreBateau, genreRoulant, maquette, PIXELS_MIN, styleCockpit, type GenreMaquette } from "@/lib/maquettes.ts";

// La vue Espace (three.js) est lourde : on ne la charge que quand on l'ouvre.
const Espace = dynamic(() => import("./Espace"), { ssr: false });

/** Toutes les combien de millisecondes on recharge les données. */
/** Centre de la France, utilisé si la géolocalisation est refusée. */
const CENTRE_FRANCE: [number, number] = [2.5, 46.6];
const STYLE_CARTE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";
/** Le fond de carte sombre d'OpenFreeMap, quand le téléphone est en mode sombre. */
const STYLE_CARTE_SOMBRE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/dark";

/** true si l'affichage est sombre (classe posée par le script de app/layout.tsx). */
const modeSombre = () => typeof document !== "undefined" && document.documentElement.classList.contains("sombre");

/** Les gares ne s'affichent qu'à partir de ce zoom (sinon il y en a trop). */
const ZOOM_MIN_GARES = 8;

/** Ce que l'utilisateur a sélectionné en cliquant. */
type Selection =
  | { genre: "avion"; hex: string }
  | { genre: "bateau"; mmsi: number }
  | { genre: "gare"; uic: string }
  | { genre: "train"; id: string }
  | { genre: "aeroport"; id: string }
  | { genre: "port"; id: string }
  | null;

/** Combien de temps un bandeau d'alerte reste affiché. */
const DUREE_BANDEAU_MS = 6_000;

/** Identifiant d'un avion ou d'un bateau pour les favoris et les alertes. */
const idAvion = (hex: string) => `a-${hex}`;
const idBateau = (mmsi: number) => `b-${mmsi}`;

/** Les détails d'un vol renvoyés par /api/vol. */
export type DetailsVol = { infos: InfosVol | null };

/** Un bandeau d'alerte affiché dans l'appli. */
type Bandeau = MessageAlerte & { cle: number };

/**
 * Taille des icônes selon le zoom : petites quand on voit tout le pays
 * (sinon des centaines de bateaux se chevauchent en grosses taches),
 * normales en zoomant. L'élément sélectionné est plus gros.
 */
function tailleIcone(champ: string, valeurChoisie: string | number, petite: number, normale: number, echelle?: string): unknown {
  const choisi = ["==", ["get", champ], valeurChoisie];
  // `echelle` : nom d'une propriété qui agrandit ou réduit chaque icône (ex. A380 plus grand qu'un Cessna).
  const fois = (taille: unknown) => (echelle ? ["*", ["coalesce", ["get", echelle], 1], taille] : taille);
  return [
    "interpolate", ["linear"], ["zoom"],
    5, fois(["case", choisi, normale, petite]),
    9, fois(["case", choisi, normale * 1.5, normale]),
  ];
}

/** Le calque (filtre) dont dépend chaque genre d'élément. */
const CALQUE_DU_GENRE = { avion: "avions", bateau: "bateaux", gare: "trains", train: "trains", aeroport: "avions", port: "bateaux" } as const;

/** Liste d'avions → GeoJSON (le format qu'attend MapLibre). */
/** Le genre de maquette 3D d'un avion, d'un bateau ou d'un train. */
function genreObjet(o: Avion | Bateau | Train): GenreMaquette {
  if ("hex" in o) return genreAvion(o);
  if ("mmsi" in o) return genreBateau(o);
  return genreRoulant(o);
}

/** Couleur d'un train, bus, tram ou métro : celle de sa ligne si on la connaît. */
function couleurRoulant(t: Train, genre: GenreMaquette): string {
  return t.couleur ?? COULEUR_DEFAUT[genre] ?? "#a78bfa";
}

/** Un cap : annoncé par l'engin, ou déduit de ses deux dernières positions (estime). */
type CapConnu = { valeur: number | null; estime: boolean };

/** Les valeurs affichées sur les écrans du cockpit. */
function infosCockpit(o: Avion | Bateau | Train, capConnu: CapConnu | null): InfosCockpit {
  // Cap inconnu : « — » (et pas 000°). Cap déduit du déplacement : précédé de ≈.
  const cap = capConnu?.valeur == null ? "—" : `${capConnu.estime ? "≈" : ""}${String(Math.round(capConnu.valeur) % 360).padStart(3, "0")}°`;
  if ("hex" in o) {
    const alt = o.altitude === "sol" ? "SOL" : typeof o.altitude === "number" ? `${Math.round(o.altitude / 100) * 100} ft` : "—";
    const vs = o.vitesseVerticale == null ? undefined : `${o.vitesseVerticale > 0 ? "+" : ""}${Math.round(o.vitesseVerticale / 100) * 100}`;
    return { vitesse: o.vitesse == null ? "—" : `${Math.round(o.vitesse)} kt`, altitude: alt, cap, extra: vs };
  }
  if ("mmsi" in o) return { vitesse: o.vitesse == null ? "—" : `${o.vitesse.toFixed(1)} nd`, cap };
  return { vitesse: o.vitesseKmh == null ? "—" : `≈${Math.round(o.vitesseKmh)} km/h`, cap };
}

function avionsVersGeoJSON(avions: Avion[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: avions.map((a) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [a.longitude, a.latitude] },
      properties: (() => {
        // Silhouette et taille selon le type d'appareil (hélico, Cessna, A320, A380…).
        const forme = formeAvion(a);
        const echelle = ECHELLE_FORME[forme];
        // Le nom (indicatif) sous l'icône : plus bas pour un gros porteur, plus haut pour un petit avion.
        return { hex: a.hex, indicatif: a.indicatif, cap: a.cap ?? 0, icone: imageAvion(forme), echelle, decalageTexte: [0, 0.6 + 1.1 * echelle] };
      })(),
    })),
  };
}

/** Liste de bateaux → GeoJSON. */
function bateauxVersGeoJSON(bateaux: Bateau[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: bateaux.map((b) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [b.longitude, b.latitude] },
      properties: { mmsi: b.mmsi, nom: b.nom ?? "", cap: b.cap ?? 0 },
    })),
  };
}

/** Liste de gares → GeoJSON. */
function garesVersGeoJSON(gares: Gare[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: gares.map((g) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [g.longitude, g.latitude] },
      properties: { uic: g.uic, nom: g.nom },
    })),
  };
}

/** Trains en mouvement → GeoJSON. */
/** Écart (pixels) entre un train et son tracé sur la carte, vers la gauche de son sens de marche. */
const DECALAGE_TRAIN_PX = 9;

/**
 * `orientation` : rotation de la carte. Chaque train est un peu décalé vers la gauche de son sens
 * de marche (double voie, circulation à gauche) : deux trains qui se croisent sur le même tracé
 * ne se superposent plus. Les icônes sont agrandies de 0,7 au zoom 9 et le texte fait 11 px.
 */
function trainsVersGeoJSON(trains: Train[], orientation = 0): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: trains.map((t) => {
      const [dx, dy] = t.urbain ? [0, 0] : decalageGauche(t.cap, orientation, DECALAGE_TRAIN_PX);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [t.longitude, t.latitude] },
        properties: {
          id: t.id, nom: t.nom, urbain: t.urbain === true, local: t.local === true,
          decalageIcone: [dx / 0.7, dy / 0.7],
          decalageTexte: [dx / 11, 1.3 + dy / 11],
        },
      };
    }),
  };
}

function aeroportsVersGeoJSON(liste: Aeroport[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: liste.map((a) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [a.longitude, a.latitude] },
      properties: { id: a.id, taille: a.taille, code: a.iata ?? a.id, nom: a.nom },
    })),
  };
}

function portsVersGeoJSON(liste: Port[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: liste.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.longitude, p.latitude] },
      properties: { id: p.id, nom: p.nom },
    })),
  };
}

/** Aéroports et ports : leurs listes (environ 500 ko) sont chargées à partir de ce zoom. */
const ZOOM_MIN_LIEUX = 6;

/** Les trains en mouvement ne sont demandés qu'à partir de ce zoom. */
const ZOOM_MIN_TRAINS = 5;
/** Les trains de proximité (S-Bahn, tram-trains) ne sont montrés qu'à partir de ce zoom… */
const ZOOM_MIN_TRAINS_LOCAUX = 10;
/** … et leur nom à partir de celui-ci. */
const ZOOM_NOM_TRAINS_LOCAUX = 12;
/** Les bus, trams et métros ne sont montrés qu'à partir de ce zoom (sinon, des milliers). */
const ZOOM_MIN_URBAINS = 11;
/** On redemande les tronçons de trains au plus une fois par minute. */
const RECHARGER_TRAINS_MS = 55_000;

/** Distance en milles nautiques entre le centre de la carte et son coin. */
function rayonVisibleNM(carte: CarteMapLibre): number {
  const centre = carte.getCenter();
  const coin = carte.getBounds().getNorthEast();
  return Math.max(10, Math.min(250, Math.ceil(centre.distanceTo(coin) / 1852)));
}

/** Rectangle visible de la carte, au format attendu par /api/vessels. */
function zoneVisible(carte: CarteMapLibre): string {
  const b = carte.getBounds();
  const borner = (n: number, max: number) => Math.max(-max, Math.min(max, n)).toFixed(3);
  return (
    `latMin=${borner(b.getSouth(), 90)}&latMax=${borner(b.getNorth(), 90)}` +
    `&lonMin=${borner(b.getWest(), 180)}&lonMax=${borner(b.getEast(), 180)}`
  );
}

/** Charge une adresse de l'API et renvoie le JSON, ou lève une erreur lisible. */

/** Charge une image (SVG) et l'ajoute à la carte sous un nom donné. */
async function ajouterIcone(carte: CarteMapLibre, nom: string, adresse: string, finesse = 1) {
  // `finesse` 2 : image dessinée en 64 px pour 32 px affichés (plus nette une fois agrandie).
  const image = new Image(32 * finesse, 32 * finesse);
  image.src = adresse;
  await image.decode();
  if (!carte.hasImage(nom)) carte.addImage(nom, image, { pixelRatio: finesse });
}

/** Les couches de la carte 3D (relief, ombrage, bâtiments, forêts). */
// Les forêts « en bloc » (arbres-3d) ne sont plus affichées : des arbres un par un les remplacent.
const COUCHES_DECOR_3D = ["batiments-3d", "ombrage-relief"];
/** Relief un peu accentué (×1,5) : les montagnes se voient mieux. */
const ACCENT_RELIEF = 1.5;

/** Latitude pour laquelle les largeurs des rails sont calculées (le mètre en pixels en dépend). */
let latitudeRails = 46;

/** Largeurs des rails (ballast, traverses, rails, écartement) à leur vraie taille, pour cette latitude. */
function largeursRails(latitude: number) {
  return {
    ballast: enMetres(RAILS.ballastM, latitude),
    traverses: enMetres(RAILS.traverseM, latitude),
    rail: enMetres(RAILS.railM, latitude, 0.6),
    gauche: enMetres(-DEMI_VOIE_M, latitude),
    droite: enMetres(DEMI_VOIE_M, latitude),
  };
}

/** Recalcule les largeurs des rails quand le train a changé de latitude (plus d'un quart de degré). */
function reglerRails(carte: CarteMapLibre, latitude: number) {
  if (!carte.getLayer("rails-ballast") || Math.abs(latitude - latitudeRails) < 0.25) return;
  latitudeRails = latitude;
  const l = largeursRails(latitude);
  carte.setPaintProperty("rails-ballast", "line-width", l.ballast);
  carte.setPaintProperty("rails-traverses", "line-width", l.traverses);
  for (const [id, decalage] of [["rails-gauche", l.gauche], ["rails-droite", l.droite]] as const) {
    carte.setPaintProperty(id, "line-width", l.rail);
    carte.setPaintProperty(id, "line-offset", decalage);
  }
}

/** Couches des rails (traverses seulement en mode détaillé, pas en économie de batterie). */
const COUCHES_RAILS = ["rails-ballast", "rails-traverses", "rails-gauche", "rails-droite"];
function montrerRails(carte: CarteMapLibre, oui: boolean) {
  for (const id of COUCHES_RAILS) {
    if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", oui && (id !== "rails-traverses" || detail3D) ? "visible" : "none");
  }
}

/** Ajoute (une seule fois) les couches de la carte 3D. */
function ajouterDecor3D(carte: CarteMapLibre) {
  // Relief gratuit : Terrain Tiles (AWS Open Data, Mapzen), encodage "terrarium".
  const RELIEF = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
  for (const nom of ["relief", "relief-ombrage"]) {
    if (!carte.getSource(nom)) carte.addSource(nom, { type: "raster-dem", encoding: "terrarium", tileSize: 256, maxzoom: 15, tiles: [RELIEF] });
  }
  if (!carte.getSource("objet3d")) {
    carte.addSource("objet3d", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    carte.addLayer({
      id: "objet3d", type: "fill-extrusion", source: "objet3d",
      paint: {
        "fill-extrusion-color": ["get", "couleur"],
        "fill-extrusion-base": ["get", "bas"],
        "fill-extrusion-height": ["get", "haut"],
        "fill-extrusion-opacity": 0.95,
      },
    });
  }
  // Ombrage du relief : les montagnes ressortent (sous les routes et les noms).
  if (!carte.getLayer("ombrage-relief")) {
    const premierTexte = carte.getStyle().layers.find((c) => c.type === "symbol")?.id;
    carte.addLayer({
      id: "ombrage-relief", type: "hillshade", source: "relief-ombrage",
      paint: { "hillshade-exaggeration": 0.6, "hillshade-shadow-color": modeSombre() ? "#000000" : "#473b24" },
    }, premierTexte);
  }
  // Bâtiments en 3D (hauteurs OpenStreetMap, déjà dans les tuiles OpenFreeMap), dès le zoom 13.
  const tuilesCarte = Object.entries(carte.getStyle().sources).find(([, src]) => src.type === "vector")?.[0];
  if (!carte.getLayer("batiments-3d") && tuilesCarte) {
    carte.addLayer({
      id: "batiments-3d", type: "fill-extrusion", source: tuilesCarte, "source-layer": "building", minzoom: 13,
      paint: {
        // Couleur selon la hauteur : les tours ressortent.
        "fill-extrusion-color": modeSombre()
          ? ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8], 0, "#374151", 40, "#4b5563", 150, "#6b7280"]
          : ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8], 0, "#ece7e1", 40, "#d6cfc7", 150, "#b8b0a6"],
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.85,
      },
    }, "objet3d");
  }
  // Façades avec fenêtres (images dessinées dans lib/facades.ts) et toits, pour le mode détaillé.
  for (const f of facades(modeSombre())) {
    if (!carte.hasImage(f.nom)) carte.addImage(f.nom, { width: f.largeur, height: f.hauteur, data: f.donnees });
  }
  if (!carte.getLayer("toits-3d") && tuilesCarte && carte.getLayer("batiments-3d")) {
    const hauteur = ["coalesce", ["get", "render_height"], 8];
    carte.addLayer({
      id: "toits-3d", type: "fill-extrusion", source: tuilesCarte, "source-layer": "building", minzoom: 14,
      layout: { visibility: "none" },
      paint: {
        "fill-extrusion-color": EXPRESSION_TOIT as unknown as string,
        "fill-extrusion-base": hauteur as unknown as number,
        "fill-extrusion-height": ["+", hauteur, 0.7] as unknown as number,
        "fill-extrusion-opacity": 0.95,
      },
    }, "objet3d");
  }
  // Rails sur le vrai tracé des voies (couche « transportation » des tuiles), pour la cabine des
  // trains : ballast, traverses et deux rails, à leur vraie taille. Pas dans les tunnels.
  if (!carte.getLayer("rails-ballast") && tuilesCarte) {
    const premierTexte = carte.getStyle().layers.find((c) => c.type === "symbol")?.id;
    const filtre = ["all", ["in", ["get", "class"], ["literal", ["rail", "transit"]]], ["!=", ["get", "brunnel"], "tunnel"]] as FilterSpecification;
    const commun = { type: "line" as const, source: tuilesCarte, "source-layer": "transportation", minzoom: 15, filter: filtre };
    const rond = { visibility: "none" as const, "line-cap": "butt" as const, "line-join": "round" as const };
    const l = largeursRails(latitudeRails);
    carte.addLayer({ ...commun, id: "rails-ballast", layout: rond, paint: { "line-color": "#8d8478", "line-width": l.ballast } }, premierTexte);
    carte.addLayer({ ...commun, id: "rails-traverses", layout: rond, paint: { "line-color": "#5a4636", "line-width": l.traverses, "line-dasharray": [...RAILS.traversesTirets] } }, premierTexte);
    for (const [id, decalage] of [["rails-gauche", l.gauche], ["rails-droite", l.droite]] as const) {
      carte.addLayer({ ...commun, id, layout: rond, paint: { "line-color": "#d9dde2", "line-width": l.rail, "line-offset": decalage } }, premierTexte);
    }
  }
  // Arbres un par un (calculés autour de la caméra, voir l'étape « Arbres » plus bas).
  if (!carte.getSource("arbres-vie")) {
    // maxzoom 16 : des tuiles de 600 m suffisent pour des arbres, et le calcul reste léger.
    carte.addSource("arbres-vie", { type: "geojson", maxzoom: 16, data: { type: "FeatureCollection", features: [] } });
    carte.addLayer({
      id: "arbres-vie", type: "fill-extrusion", source: "arbres-vie", minzoom: 13,
      paint: {
        "fill-extrusion-color": ["get", "couleur"],
        "fill-extrusion-base": ["get", "bas"],
        "fill-extrusion-height": ["get", "haut"],
        "fill-extrusion-vertical-gradient": true,
      },
    }, "objet3d");
  }
  // Le ciel (sinon, au-dessus de l'horizon, la carte inclinée laisse un vide blanc).
  carte.setSky(modeSombre()
    ? { "sky-color": "#0b1d3a", "horizon-color": "#1e3a5f", "fog-color": "#1f2937", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.4, "atmosphere-blend": 0 }
    : { "sky-color": "#6fa8dc", "horizon-color": "#d6e6f5", "fog-color": "#e4edf5", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.4, "atmosphere-blend": 0 });
  // Forêts et bois en volume (canopée basse), seulement de près (zoom 13).
  if (!carte.getLayer("arbres-3d") && tuilesCarte) {
    carte.addLayer({
      id: "arbres-3d", type: "fill-extrusion", source: tuilesCarte, "source-layer": "landcover", minzoom: 13,
      layout: { visibility: "none" },
      filter: ["==", ["get", "class"], "wood"],
      paint: {
        "fill-extrusion-color": modeSombre() ? "#1f3d24" : "#5f8f4e",
        "fill-extrusion-height": 10,
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.55,
      },
    }, "batiments-3d");
  }
}

/**
 * Niveau de détail de la 3D : façades avec fenêtres, toits et arbres nombreux quand
 * l'économie de batterie est coupée ; version légère (couleurs unies) sinon.
 */
let detail3D = true;

/** Applique le niveau de détail aux bâtiments (façades, toits) selon qu'ils sont affichés. */
function appliquerDetail3D(carte: CarteMapLibre) {
  if (!carte.getLayer("batiments-3d")) return;
  carte.setPaintProperty("batiments-3d", "fill-extrusion-pattern", detail3D ? EXPRESSION_FACADE : undefined);
  const visibles = carte.getLayoutProperty("batiments-3d", "visibility") !== "none";
  if (carte.getLayer("toits-3d")) carte.setLayoutProperty("toits-3d", "visibility", visibles && detail3D ? "visible" : "none");
}

/** Le couloir que suit l'engin quand on est dans sa cabine (null hors de la cabine), et celui du filtre des bâtiments. */
let couloirCabine: Couloir | null = null;
let couloirFiltre: Couloir | null = null;

/**
 * Bâtiments dans la cabine d'un train, d'un bateau ou d'un bus. La caméra est à quelques mètres
 * du sol : une gare, une halle ou un abri de quai posé sur la voie devenait un mur devant le
 * pare-brise (c'est ce qui « cassait » le cockpit des trains). On cache les bâtiments proches du
 * couloir que suit l'engin (lib/cabine.ts) ; les autres restent, avec leurs façades.
 * En économie de batterie : pas de bâtiments en cabine (plus léger).
 * `position` null : on sort de la cabine, tout redevient normal.
 */
function batimentsCabine(
  carte: CarteMapLibre, position: { longitude: number; latitude: number; cap: number } | null,
  reglage: ReglageCouloir = COULOIR, trace?: [number, number][] | null,
) {
  const couches = ["batiments-3d", "toits-3d"].filter((id) => carte.getLayer(id));
  if (!position) {
    if (couloirFiltre) for (const id of couches) carte.setFilter(id, null);
    couloirCabine = couloirFiltre = null;
    return;
  }
  if (couloirARefaire(couloirCabine, position.longitude, position.latitude, position.cap, reglage)) {
    couloirCabine = couloirDevant(position.longitude, position.latitude, position.cap, reglage, trace);
  }
  if (!detail3D) {
    for (const id of couches) carte.setLayoutProperty(id, "visibility", "none");
    return;
  }
  // Changer le filtre fait relire les tuiles : seulement quand le couloir a changé.
  if (couloirFiltre !== couloirCabine && couloirCabine) {
    couloirFiltre = couloirCabine;
    const filtre = filtreHorsCouloir(couloirCabine) as FilterSpecification;
    for (const id of couches) carte.setFilter(id, filtre);
  }
}

/** Nos propres couches posées sur les tuiles de la carte (elles restent en cabine). */
const NOS_COUCHES = new Set(["batiments-3d", "toits-3d", "arbres-3d", ...COUCHES_RAILS]);
/** Couches du fond de carte cachées en cabine, et couleur du fond d'origine (pour tout remettre). */
let fondCache: { couches: string[]; fond: { id: string; couleur: unknown } | null } | null = null;
/** Couleur du sol en cabine, là où les photos aériennes ne sont pas (encore) arrivées : un vert-gris de terrain. */
const SOL_CABINE = "#465a3c";

/**
 * Fond de carte dans une cabine au sol (train, bus, tram, bateau). Les routes, les voies
 * (même en tunnel), les bâtiments à plat et les noms du fond de carte étaient dessinés PAR-DESSUS
 * les photos aériennes : en ville, la nuit, des pâtés de maisons noirs, des rails sous un bus
 * (le RER sous le boulevard), et des noms de rues couchés au sol, étirés et répétés
 * (« DENISDENIS… »). En cabine, seul le sol en photo reste, avec nos bâtiments, arbres et rails.
 * `oui` false : on remet le fond de carte comme avant.
 */
function fondCabine(carte: CarteMapLibre, oui: boolean) {
  if (oui) {
    if (fondCache) return;
    const tuiles = Object.entries(carte.getStyle().sources).find(([, src]) => src.type === "vector")?.[0];
    const couches = carte.getStyle().layers
      .filter((c) => "source" in c && c.source === tuiles && !NOS_COUCHES.has(c.id) && c.layout?.visibility !== "none")
      .map((c) => c.id);
    for (const id of couches) carte.setLayoutProperty(id, "visibility", "none");
    const fond = carte.getStyle().layers.find((c) => c.type === "background");
    fondCache = { couches, fond: fond ? { id: fond.id, couleur: carte.getPaintProperty(fond.id, "background-color") } : null };
    if (fond) carte.setPaintProperty(fond.id, "background-color", SOL_CABINE);
    return;
  }
  if (!fondCache) return;
  for (const id of fondCache.couches) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "visible");
  if (fondCache.fond && carte.getLayer(fondCache.fond.id)) carte.setPaintProperty(fondCache.fond.id, "background-color", fondCache.fond.couleur);
  fondCache = null;
}

/**
 * Voies ferrées autour du train (300 m), lues dans les tuiles de la carte déjà chargées :
 * rien à télécharger en plus. Sert à poser la caméra sur le vrai tracé des rails.
 */
function voiesProches(carte: CarteMapLibre, lon: number, lat: number): [number, number][][] {
  const tuiles = Object.entries(carte.getStyle().sources).find(([, src]) => src.type === "vector")?.[0];
  if (!tuiles) return [];
  const elements = garderTuilesProches(
    carte.querySourceFeatures(tuiles, {
      sourceLayer: "transportation",
      filter: ["in", ["get", "class"], ["literal", ["rail", "transit"]]] as FilterSpecification,
    }) as unknown as (MapGeoJSONFeature & { tile?: Tuile })[],
    { latitude: lat, longitude: lon }, 300,
  );
  const lignes: [number, number][][] = [];
  for (const f of elements) {
    const g = f.geometry;
    if (g.type === "LineString") lignes.push(g.coordinates as [number, number][]);
    else if (g.type === "MultiLineString") lignes.push(...(g.coordinates as [number, number][][]));
  }
  return lignes;
}

/**
 * Hauteur du sol sous la cabine et juste devant (VOIE.devantM), en mètres « carte »
 * (déjà multipliés par l'accentuation du relief). null là où le relief n'est pas encore chargé.
 */
function reliefDevant(carte: CarteMapLibre, ici: { longitude: number; latitude: number; cap: number }): (number | null)[] {
  if (!carte.getTerrain() || !carte.terrain || !carte.getSource("relief")) return VOIE.devantM.map(() => null);
  // Tant que les tuiles de relief arrivent, MapLibre répond 0 m : on le compte comme « inconnu ».
  const charge = carte.isSourceLoaded("relief");
  return VOIE.devantM.map((d) => {
    const [x, y] = pointVers(ici.longitude, ici.latitude, ici.cap, d);
    // Pas queryTerrainElevation : il choisit le niveau de tuiles d'après la vue et, caméra au ras
    // du sol, tombait sur le niveau 0 (jamais chargé) en répondant 0 m. hauteurSol lit la tuile
    // la plus précise (niveau 15 de la source, ou une tuile parente déjà chargée).
    const h = hauteurSol(carte, x, y);
    return h === 0 && !charge ? null : h;
  });
}

/** Photos aériennes de l'IGN (Géoplateforme, WMTS public, Licence Ouverte). */
const ORTHO_IGN = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS"
  + "&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";

/**
 * Fond photo du cockpit : Sentinel-2 partout, et les photos IGN haute définition (France) en
 * mode détaillé seulement (en économie de batterie : moins d'images à télécharger).
 */
function montrerPhotos(carte: CarteMapLibre, oui: boolean) {
  if (carte.getLayer("satellite")) carte.setLayoutProperty("satellite", "visibility", oui ? "visible" : "none");
  if (carte.getLayer("ortho-ign")) carte.setLayoutProperty("ortho-ign", "visibility", oui && detail3D ? "visible" : "none");
}

/** Hauteur du relief affiché (m, accentuation comprise) en un point ; null sans relief. */
function hauteurSol(carte: CarteMapLibre, longitude: number, latitude: number): number | null {
  if (!carte.getTerrain() || !carte.terrain) return null;
  const point = carte.getCenter(); // un LngLat neuf, déplacé au point voulu
  point.lng = longitude;
  point.lat = latitude;
  return carte.terrain.getElevationForLngLatZoom(point, 16);
}

/** Ce que la caméra du cockpit suit. */
type Pilote = {
  /** train : cabine d'un train (rails, relief) ; sol : bateau, bus, tram ; avion : poste de pilotage. */
  mode: "train" | "sol" | "avion";
  /** Bus, tram ou métro en ville : bâtiments cachés seulement sur le trajet (lib/cabine.ts, COULOIR_VILLE). */
  ville: boolean;
  hauteurYeuxM: number;
  suivi: Suivi;
  altitudeAvionM: number;
  vitesseVerticaleMs: number;
};

/** Voies ferrées lues autour du train (relues toutes les 3 s, ou après 150 m). */
let voiesCockpit: { lignes: [number, number][][]; longitude: number; latitude: number; quand: number } | null = null;

/**
 * Où doit être la caméra du cockpit à l'instant `quand` : position (accrochée à la voie pour un
 * train), altitude et cap, inclinaison du regard, et hauteur du sol devant (pour le point visé).
 */
function cibleCockpit(
  carte: CarteMapLibre, p: Pilote, quand: number,
  voiePrecedente: { longitude: number; latitude: number; cap: number; altitude: number | null } | null,
): { camera: Camera; pitch: number; sol: number; voie: { longitude: number; latitude: number; cap: number; altitude: number } | null } | null {
  const pos = predire(p.suivi, quand);
  const cap = pos.cap ?? (carte.getBearing() + 360) % 360;
  if (p.mode === "train") {
    const loin = (v: { longitude: number; latitude: number }) => Math.hypot((v.longitude - pos.longitude) * 111_320 * Math.cos((pos.latitude * Math.PI) / 180), (v.latitude - pos.latitude) * 111_320);
    if (!voiesCockpit || Date.now() - voiesCockpit.quand > 3000 || loin(voiesCockpit) > 150) {
      voiesCockpit = { lignes: voiesProches(carte, pos.longitude, pos.latitude), longitude: pos.longitude, latitude: pos.latitude, quand: Date.now() };
    }
    const ici = accrocherALaVoie(pos, pos.cap, voiesCockpit.lignes, VOIE.rayonAccrocheM, voiePrecedente) ?? { longitude: pos.longitude, latitude: pos.latitude, cap };
    const altitude = altitudeCabine(reliefDevant(carte, ici), voiePrecedente?.altitude ?? null) ?? p.hauteurYeuxM;
    return { camera: { ...ici, altitude }, pitch: 84, sol: altitude - p.hauteurYeuxM, voie: { ...ici, altitude } };
  }
  if (p.mode === "sol") {
    // Bateau, bus, tram : carte plate (sans relief), caméra à hauteur de passerelle ou de cabine.
    return { camera: { longitude: pos.longitude, latitude: pos.latitude, altitude: p.hauteurYeuxM, cap }, pitch: 84, sol: 0, voie: null };
  }
  // Avion : son altitude (prolongée avec sa vitesse verticale), jamais sous le relief.
  const ecoule = Math.min(Math.max(0, quand - p.suivi.quand), PROLONGER_MAX_MS) / 1000;
  const altitudeM = p.altitudeAvionM + p.vitesseVerticaleMs * ecoule;
  const sol = hauteurSol(carte, pos.longitude, pos.latitude) ?? 0;
  const h = Math.max(0, altitudeM - sol / ACCENT_RELIEF);
  let solMax = sol;
  for (const [cote, devant] of [[0, 300], [0, 800], [200, 0], [-200, 0]]) {
    const [x, y] = pointVers(pos.longitude, pos.latitude, cap + (cote > 0 ? 90 : cote < 0 ? -90 : 0), Math.abs(cote) || devant);
    solMax = Math.max(solMax, hauteurSol(carte, x, y) ?? 0);
  }
  const altitude = Math.max(sol + Math.max(h, 30), solMax + 30);
  // Plus haut, on regarde un peu plus vers le bas (75° au lieu de 80°).
  const pitch = 80 - 5 * Math.min(1, Math.max(0, (h - 500) / 1000));
  return { camera: { longitude: pos.longitude, latitude: pos.latitude, altitude, cap }, pitch, sol, voie: null };
}

/**
 * Place la caméra du cockpit (glissé de `duree` ms, ou tout de suite si 0). Le point visé (le
 * centre de la vue) est posé sur le sol devant ; on ne change son altitude que si elle s'écarte
 * de plus de 15 m. MapLibre remet sinon ce point sur le relief à chaque mouvement.
 */
function placerCockpit(carte: CarteMapLibre, camera: Camera, pitch: number, sol: number, duree: number) {
  if (duree > 0 || Math.abs(carte.getCenterElevation() - sol) > 15) carte.jumpTo({ elevation: sol });
  const v = carte.calculateCameraOptionsFromCameraLngLatAltRotation([camera.longitude, camera.latitude], camera.altitude, camera.cap, pitch);
  const pos = { center: v.center, zoom: v.zoom, pitch: v.pitch, bearing: v.bearing };
  if (duree > 0) carte.easeTo({ ...pos, duration: duree, freezeElevation: true });
  else carte.jumpTo({ ...pos, elevation: v.elevation });
}

/** Montre ou cache la carte 3D (relief, bâtiments, forêts). */
function montrerDecor3D(carte: CarteMapLibre, oui: boolean, relief = oui) {
  if (oui) ajouterDecor3D(carte);
  for (const id of COUCHES_DECOR_3D) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", oui ? "visible" : "none");
  appliquerDetail3D(carte);
  // On ne touche au relief que s'il change (le remettre recharge toutes ses tuiles).
  if (relief !== !!carte.getTerrain()) carte.setTerrain(relief ? { source: "relief", exaggeration: ACCENT_RELIEF } : null);
}

export default function Carte() {
  const conteneur = useRef<HTMLDivElement>(null);
  const carteRef = useRef<CarteMapLibre | null>(null);
  const [avions, setAvions] = useState<Avion[]>([]);
  const [bateaux, setBateaux] = useState<Bateau[]>([]);
  const [gares, setGares] = useState<Gare[]>([]);
  // Dernière zone pour laquelle on a chargé les gares (elles ne bougent pas).
  const zoneGaresRef = useRef<string | null>(null);
  // Trains en mouvement : tronçons reçus (et pour quelle zone, à quelle heure).
  const [trains, setTrains] = useState<Train[]>([]);
  const segmentsTrainsRef = useRef<SegmentTrain[]>([]);
  const urbainsGpsRef = useRef<Train[]>([]);
  // Aéroports et ports (chargés une seule fois, au premier zoom suffisant).
  const [aeroports, setAeroports] = useState<Aeroport[]>([]);
  const [ports, setPorts] = useState<Port[]>([]);
  const lieuxDemandesRef = useRef(false);
  const chargementTrainsRef = useRef<{ cle: string; date: number } | null>(null);
  const chargementBateauxRef = useRef<{ cle: string; date: number } | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const selectionRef = useRef<Selection>(null);
  // Alertes avancées : zone dessinée (au lieu du cercle) et filtres propres aux alertes.
  const [zoneAlerte, setZoneAlerte] = useState<Zone | null>(null);
  const [dessinZone, setDessinZone] = useState<Zone | null>(null); // coins posés pendant le dessin
  const [filtresAlertes, setFiltresAlertes] = useState<FiltresDetail>(SANS_FILTRE);
  const [speciauxSeulement, setSpeciauxSeulement] = useState(false);
  selectionRef.current = selection;
  // Fiche réduite en petit bandeau pendant qu'on bouge la carte.
  const [replie, setReplie] = useState(false);
  const [calques, setCalques] = useState<Calques>({ avions: true, bateaux: true, trains: true, urbains: false });
  // Filtres détaillés (compagnie, types…), retenus sur l'appareil.
  const [filtres, setFiltres] = useState<FiltresDetail>(SANS_FILTRE);
  const [filtresOuvert, setFiltresOuvert] = useState(false);
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);
  // Paramètres : thème et heure calme.
  const [parametresOuvert, setParametresOuvert] = useState(false);
  const [theme, setTheme] = useState<Theme>("auto");
  const [calme, setCalme] = useState<HeureCalme | null>(null);
  // Alertes de passage (ISS, Hubble, Tiangong) : lesquels, et même invisibles ou pas.
  const [choixPassages, setChoixPassages] = useState<ChoixPassages>(CHOIX_PASSAGES_VIDE);
  const passages = choixPassages.objets.length > 0;
  const [pannes, setPannes] = useState(0);
  // Météo (radar de pluie et vent), statistiques, vue 3D.
  const [meteo, setMeteo] = useState(false);
  const [statsOuvert, setStatsOuvert] = useState(false);
  // Vue spéciale de l'élément choisi : 3D de l'extérieur, ou cockpit (à bord).
  const [vue, setVue] = useState<"3d" | "cockpit" | null>(null);
  const vueRef = useRef(vue);
  vueRef.current = vue;
  const [ciel, setCiel] = useState(false);
  const [espace, setEspace] = useState(false);
  const espaceRef = useRef(false);
  espaceRef.current = espace;
  // Économie de batterie (⚙) : rafraîchissements espacés, 3D allégée.
  const economie = useEconomie();
  const economieRef = useRef(false);
  economieRef.current = economie.active;
  // Rafraîchissement adaptatif : dernière fois que l'utilisateur a touché l'écran.
  const derniereActiviteRef = useRef(Date.now());
  useEffect(() => {
    const actif = () => { derniereActiviteRef.current = Date.now(); };
    window.addEventListener("pointerdown", actif, { passive: true });
    window.addEventListener("wheel", actif, { passive: true });
    window.addEventListener("keydown", actif);
    return () => {
      window.removeEventListener("pointerdown", actif);
      window.removeEventListener("wheel", actif);
      window.removeEventListener("keydown", actif);
    };
  }, []);
  // Outils : carnet Spotter, replay 24 h, classement des lieux.
  const [outil, setOutil] = useState<"menu" | "spotter" | "replay" | "classement" | "survols" | null>(null);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [photoReplay, setPhotoReplay] = useState<Instantane | null>(null);
  const [erreurs, setErreurs] = useState<{ carte?: string; avions?: string; bateaux?: string; trains?: string }>({});
  const [carteChargee, setCarteChargee] = useState(false);
  // Mode "autour de moi" : actif ou non, rayon choisi, position de l'utilisateur.
  const [autourActif, setAutourActif] = useState(false);
  const [rayonKm, setRayonKm] = useState(25);
  const [maPosition, setMaPosition] = useState<Point | null>(null);
  const [messageAutour, setMessageAutour] = useState<string | null>(null);
  // Alertes "autour de moi" et favoris (retenus sur l'appareil).
  const [alertes, setAlertes] = useState(false);
  const [favorisSeulement, setFavorisSeulement] = useState(false);
  const [favoris, setFavoris] = useState<Set<string>>(new Set());
  const [noteAlertes, setNoteAlertes] = useState<string | null>(null);
  const [bandeaux, setBandeaux] = useState<Bandeau[]>([]);
  // Détails et trajet de l'avion sélectionné.
  const [vol, setVol] = useState<DetailsVol | null>(null);
  // Détails et trajet réel du bateau sélectionné.
  const [navire, setNavire] = useState<{ infos: InfosNavire; trace: TraceNavire } | null>(null);
  // Positions déjà vues de chaque avion (pour le trajet en trait plein).
  const historiqueRef = useRef<Historique>(new Map());
  // Veille appli fermée : le lieu surveillé par le serveur (retenu sur l'appareil).
  const [veille, setVeille] = useState<{ latitude: number; longitude: number; rayonKm: number } | null>(null);
  const [noteVeille, setNoteVeille] = useState<string | null>(null);
  // Vigie tourne-t-elle dans l'appli Android ? (sinon : navigateur)
  const [appli, setAppli] = useState(false);
  // Ce qui a déjà déclenché une alerte (null = pas encore de premier passage).
  const dejaSignalesRef = useRef<Set<string> | null>(null);
  // Copie des calques lisible depuis la boucle de rafraîchissement.
  const calquesRef = useRef(calques);
  calquesRef.current = calques;

  // M1. Radar de pluie : la dernière image RainViewer, mise à jour toutes les 10 minutes.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const enlever = () => {
      if (carte.getLayer("radar")) carte.removeLayer("radar");
      if (carte.getSource("radar")) carte.removeSource("radar");
    };
    if (!meteo) {
      enlever();
      setErreurs((x) => (x.carte?.startsWith("Le radar") ? { ...x, carte: undefined } : x));
      return;
    }
    let actif = true;
    const charger = () =>
      fetch(RAINVIEWER_INDEX)
        .then((r) => r.json())
        .then((index) => {
          const tuiles = tuilesRadar(index);
          if (!actif || !tuiles) return;
          enlever();
          carte.addSource("radar", { type: "raster", tiles: [tuiles], tileSize: 256, maxzoom: RADAR_ZOOM_MAX });
          // Sous le cercle "autour de moi" et tout le reste.
          carte.addLayer({ id: "radar", type: "raster", source: "radar", paint: { "raster-opacity": 0.6 } }, "autour-fond");
        })
        .catch(() => setErreurs((x) => ({ ...x, carte: "Le radar météo ne répond pas pour l'instant." })));
    charger();
    const minuteur = setInterval(charger, 10 * 60_000);
    return () => { actif = false; clearInterval(minuteur); };
  }, [meteo, carteChargee]);

  // M2. Vent au sol sur une grille de la zone visible (au plus une fois toutes les 2 minutes par zone).
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const source = carte.getSource("vent") as GeoJSONSource | undefined;
    if (!meteo) { source?.setData({ type: "FeatureCollection", features: [] }); return; }
    let derniere = "";
    let quand = 0;
    const charger = () => {
      // En vue 3D ou cockpit, la caméra bouge à chaque image : pas de vent (il sert sur la carte à plat).
      if (vueRef.current) return;
      const b = carte.getBounds();
      const zone = { latMin: b.getSouth(), latMax: b.getNorth(), lonMin: b.getWest(), lonMax: b.getEast() };
      const cle = [zone.latMin, zone.latMax, zone.lonMin, zone.lonMax].map((n) => n.toFixed(1)).join(",");
      if (cle === derniere && Date.now() - quand < 120_000) return;
      derniere = cle; quand = Date.now();
      fetch(adresseVent(grille(zone, 4)))
        .then((r) => r.json())
        .then((d) => {
          const vents: Vent[] = convertirVent(d);
          source?.setData({
            type: "FeatureCollection",
            features: vents.map((v) => ({
              type: "Feature",
              geometry: { type: "Point", coordinates: [v.longitude, v.latitude] },
              // La direction donnée est celle d'où vient le vent : la flèche pointe à l'opposé.
              properties: { vers: (v.direction + 180) % 360, texte: `${v.vitesse} km/h${v.rafales && v.rafales > v.vitesse + 10 ? ` (raf. ${v.rafales})` : ""}` },
            })),
          });
        })
        .catch(() => {});
    };
    charger();
    carte.on("moveend", charger);
    return () => { carte.off("moveend", charger); };
  }, [meteo, carteChargee]);

  // S. Statistiques perso : noter ce qui passe à moins de 25 km de moi.
  const statsRef = useRef<Stats | null>(null);
  const survolsRef = useRef<JournalSurvols | null>(null);
  useEffect(() => {
    if (!maPosition) return;
    statsRef.current ??= lire<Stats>(CLE_STATS, statsVides());
    const suivantes = noterPassages(statsRef.current, maPosition, avions, bateaux, trains);
    if (suivantes !== statsRef.current) { statsRef.current = suivantes; ecrire(CLE_STATS, suivantes); }
    // Survols et bruit : les avions passés bas près de moi (10 km, sous 10 000 ft).
    survolsRef.current ??= lireJournal(lire<unknown>(CLE_SURVOLS, []));
    const survols = noterSurvols(survolsRef.current, maPosition, avions);
    if (survols !== survolsRef.current) { survolsRef.current = survols; ecrire(CLE_SURVOLS, survols); }
  }, [maPosition, avions, bateaux, trains]);

  // Le badge « Powered by Netlify » (ajouté par Netlify sur l'offre gratuite) :
  // s'il est là, on remonte ce qui est en bas de l'écran (voir globals.css).
  useEffect(() => {
    let essais = 0;
    const minuteur = setInterval(() => {
      if (document.getElementById("nl-badge-frame")) document.documentElement.classList.add("badge-netlify");
      if (++essais >= 10) clearInterval(minuteur);
    }, 1000);
    return () => clearInterval(minuteur);
  }, []);

  // H. Historique des trajets.
  // Le trajet passé affiché sur la carte (onglet Historique de la fiche).
  const [trajetPasse, setTrajetPasse] = useState<[number, number][] | null>(null);
  const voirTrajetPasse = useCallback((points: [number, number][] | null) => setTrajetPasse(points), []);
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    (carte.getSource("trajet-passe") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: trajetPasse ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: trajetPasse } }] : [],
    });
    if (trajetPasse && trajetPasse.length > 1) {
      const lons = trajetPasse.map((p) => p[0]), lats = trajetPasse.map((p) => p[1]);
      carte.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 60, maxZoom: 12, duration: 800 });
    }
  }, [trajetPasse, carteChargee]);
  // Le carnet : Vigie retient sur le téléphone les trajets de l'appareil ouvert et des favoris.
  const carnetRef = useRef<Carnet | null>(null);
  useEffect(() => {
    carnetRef.current ??= lire<Carnet>("vigie-carnet", {});
    const avant = carnetRef.current;
    let carnet = avant;
    const maintenant = Date.now();
    const suivi = (id: string) => favoris.has(id) || (selection !== null && (
      (selection.genre === "avion" && id === idAvion(selection.hex)) ||
      (selection.genre === "bateau" && id === idBateau(selection.mmsi)) ||
      (selection.genre === "train" && id === idTrain(selection.id))));
    for (const a of avions) {
      const id = idAvion(a.hex);
      if (!suivi(id) || a.altitude === "sol") continue;
      const infos = selection?.genre === "avion" && selection.hex === a.hex ? vol?.infos : null;
      carnet = noterPosition(carnet, id, a.indicatif || a.immatriculation || a.hex, [a.longitude, a.latitude], maintenant,
        infos ? { depuis: infos.depart?.iata ?? infos.depart?.nom ?? null, vers: infos.arrivee?.iata ?? infos.arrivee?.nom ?? null } : undefined);
    }
    for (const b of bateaux) {
      const id = idBateau(b.mmsi);
      if (suivi(id)) carnet = noterPosition(carnet, id, b.nom ?? String(b.mmsi), [b.longitude, b.latitude], maintenant, { vers: b.destination });
    }
    for (const t of trains) {
      const id = idTrain(t.id);
      if (suivi(id)) carnet = noterPosition(carnet, id, t.nom, [t.longitude, t.latitude], maintenant, { depuis: t.depuis, vers: t.vers });
    }
    if (carnet !== avant) { carnetRef.current = carnet; ecrire("vigie-carnet", carnet); }
  }, [avions, bateaux, trains, favoris, selection, vol]);

  // V. Vue 3D (de l'extérieur) ou vue cockpit (à bord) : relief, bâtiments,
  // et l'avion, le bateau ou le train à sa vraie position et altitude.
  const objetTrouve =
    selection?.genre === "avion" ? avions.find((a) => a.hex === selection.hex)
    : selection?.genre === "bateau" ? bateaux.find((b) => b.mmsi === selection.mmsi)
    : selection?.genre === "train" ? trains.find((t) => t.id === selection.id)
    : undefined;
  // Un appareil peut manquer quelques secondes dans les données (signal perdu,
  // train qui change de tronçon…). On garde alors sa dernière position connue
  // pendant 2 minutes, au lieu de fermer la fiche et de quitter la vue 3D/cockpit.
  const dernierObjet = useRef<{ cle: string; objet: Avion | Bateau | Train; quand: number } | null>(null);
  const cleSelection = selection ? JSON.stringify(selection) : "";
  if (objetTrouve) dernierObjet.current = { cle: cleSelection, objet: objetTrouve, quand: Date.now() };
  const objet3d = objetTrouve
    ?? (dernierObjet.current?.cle === cleSelection && Date.now() - dernierObjet.current.quand < 120_000 ? dernierObjet.current.objet : undefined);
  // Carte en 3D (bouton 2D / 3D) : relief, bâtiments et forêts, carte inclinée.
  const [carte3d, setCarte3d] = useState(false);
  const carte3dRef = useRef(false);
  carte3dRef.current = carte3d;
  useEffect(() => setCarte3d(lire("vigie-3d", false)), []);
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte || vueDemarree.current) return; // une vue 3D/cockpit gère déjà tout
    montrerDecor3D(carte, carte3d);
    carte.easeTo({ pitch: carte3d ? 55 : 0, duration: 800 });
  }, [carte3d, carteChargee]);
  const vueDemarree = useRef<"3d" | "cockpit" | null>(null);
  // Le cap de l'objet suivi. S'il n'en annonce pas, on le déduit de son déplacement
  // (dernière position → nouvelle position), sinon on garde le dernier connu.
  const derniersCaps = useRef(new Map<string, { lon: number; lat: number; cap: number | null }>());
  const capObjet = useMemo((): CapConnu | null => {
    if (!objet3d) return null;
    const cle = "hex" in objet3d ? `a${objet3d.hex}` : "mmsi" in objet3d ? `b${objet3d.mmsi}` : `t${objet3d.id}`;
    const avant = derniersCaps.current.get(cle);
    const ici = { lon: objet3d.longitude, lat: objet3d.latitude };
    if (objet3d.cap != null) {
      derniersCaps.current.set(cle, { ...ici, cap: objet3d.cap });
      return { valeur: objet3d.cap, estime: false };
    }
    if (!avant) {
      derniersCaps.current.set(cle, { ...ici, cap: null });
      return { valeur: null, estime: false };
    }
    // Il a bougé d'au moins 20 m : sa direction est celle de son déplacement.
    if (distanceKm({ latitude: avant.lat, longitude: avant.lon }, objet3d) > 0.02) {
      const cap = capVers({ latitude: avant.lat, longitude: avant.lon }, objet3d);
      derniersCaps.current.set(cle, { ...ici, cap });
      return { valeur: cap, estime: true };
    }
    return { valeur: avant.cap, estime: avant.cap != null };
  }, [objet3d]);
  /** Cabine d'un train : position accrochée à la voie, cap et altitude de la caméra (null ailleurs). */
  const cabineTrain = useRef<{ longitude: number; latitude: number; cap: number; altitude: number | null } | null>(null);
  /** Ce que la caméra du cockpit suit, image par image (voir l'étape « 0 ter »). */
  const pilote = useRef<Pilote | null>(null);
  /** Caméra du cockpit lissée (position, altitude, cap), mise à jour à chaque image. */
  const cameraCockpit = useRef<Camera | null>(null);
  /** Fin de l'animation d'entrée dans la vue (on ne la coupe pas). */
  const finEntreeVue = useRef(0);
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const source = () => carte.getSource("objet3d") as GeoJSONSource | undefined;
    // Quitter la vue (ou changer de vue) : tout remettre comme avant.
    if (vueDemarree.current && vueDemarree.current !== vue) {
      vueDemarree.current = null;
      batimentsCabine(carte, null);
      fondCabine(carte, false);
      montrerRails(carte, false);
      cabineTrain.current = pilote.current = cameraCockpit.current = null;
      source()?.setData({ type: "FeatureCollection", features: [] });
      montrerPhotos(carte, false);
      // Le décor 3D reste si la carte est en mode 3D (bouton 2D / 3D).
      montrerDecor3D(carte, carte3dRef.current);
      carte.setMinPitch(0);
      carte.setMaxPitch(60);
      carte.setCenterClampedToGround(true);
      carte.setCenterElevation(0);
      if (!vue || !objet3d) carte.easeTo({ pitch: carte3dRef.current ? 55 : 0, bearing: carte3dRef.current ? carte.getBearing() : 0 });
    }
    if (!vue || !objet3d) {
      if (vue && !objet3d) setVue(null);
      return;
    }

    // Cockpit d'un bateau, d'un train ou d'un bus : SANS relief. Au niveau de la mer,
    // le relief (avec la profondeur des fonds marins) mettait la caméra sous la
    // surface ; et en ville, il n'apporte rien. La carte reste plate et nette.
    const cockpitAuSol = vue === "cockpit" && !("hex" in objet3d);
    // Cabine d'un engin sur rails (train, RER, tram) : rails dessinés et relief réel dessous.
    // Pas pour un bus, ni pour un métro (le plus souvent en tunnel, sous la rue).
    const urbain = "urbain" in objet3d && objet3d.urbain === true;
    const genreEngin = "genre" in objet3d && "depuis" in objet3d ? genreRoulant(objet3d) : null;
    const trainCabine = cockpitAuSol && genreEngin !== null && (!urbain || genreEngin === "tram");
    montrerDecor3D(carte, true, !cockpitAuSol || trainCabine);
    const ACCENT = ACCENT_RELIEF;

    // Un carré de `cote` mètres autour d'un point.
    const carre = (lon: number, lat: number, cote: number): GeoJSON.Polygon => {
      const dLat = cote / 2 / 111_320;
      const dLon = dLat / Math.cos((lat * Math.PI) / 180);
      return { type: "Polygon", coordinates: [[[lon - dLon, lat - dLat], [lon + dLon, lat - dLat], [lon + dLon, lat + dLat], [lon - dLon, lat + dLat], [lon - dLon, lat - dLat]]] };
    };
    const { longitude: lon, latitude: lat } = objet3d;
    // Cap inconnu : on garde la direction actuelle de la carte (pas le nord d'office).
    const cap = capObjet?.valeur ?? carte.getBearing();
    const estAvion = "hex" in objet3d;
    const estTrain = "genre" in objet3d && "depuis" in objet3d;
    // Hauteur du terrain affiché (accentuée) et hauteur réelle du terrain.
    const sol = carte.queryTerrainElevation([lon, lat]) ?? 0;
    const solReel = sol / ACCENT;
    const altitudeM = estAvion && typeof objet3d.altitude === "number" ? objet3d.altitude * 0.3048 : 0;
    // Hauteur au-dessus du terrain (l'altitude des avions est mesurée depuis le niveau de la mer).
    const h = estAvion ? Math.max(0, altitudeM - solReel) : 0;
    const premiereFois = vueDemarree.current !== vue;
    vueDemarree.current = vue;
    if (premiereFois) finEntreeVue.current = Date.now() + 1300;

    if (vue === "cockpit") {
      // À bord : on regarde devant soi, un peu vers le bas pour un avion.
      source()?.setData({ type: "FeatureCollection", features: [] });
      // Fond en vue satellite (EOxCloudless : images Sentinel-2 sans nuages, gratuit, usage non commercial).
      if (!carte.getSource("satellite")) {
        carte.addSource("satellite", {
          type: "raster", tileSize: 256, maxzoom: 15,
          tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/{z}/{y}/{x}.jpg"],
        });
      }
      if (!carte.getLayer("satellite")) {
        // Sous les rails (sinon l'image satellite les cacherait), sinon sous les noms.
        const premierTexte = carte.getLayer("rails-ballast") ? "rails-ballast" : carte.getStyle().layers.find((c) => c.type === "symbol")?.id;
        carte.addLayer({ id: "satellite", type: "raster", source: "satellite", paint: {
          "raster-fade-duration": 0,
          // Les images Sentinel-2 ont une mer presque noire : on éclaircit un peu.
          "raster-brightness-min": 0.22,
          "raster-saturation": 0.15,
          "raster-contrast": -0.1,
        } }, premierTexte);
      }
      // Photos aériennes de l'IGN (France, 20 cm par pixel), par-dessus Sentinel-2 : on voit
      // les champs, les routes et le ballast. Licence Ouverte (Etalab), sans clé ni limite d'usage.
      if (!carte.getSource("ortho-ign")) {
        carte.addSource("ortho-ign", {
          type: "raster", tileSize: 256, maxzoom: 19,
          // Métropole et Corse : ailleurs, aucune tuile n'est demandée.
          bounds: [-5.3, 41.3, 9.7, 51.2],
          attribution: '<a href="https://cartes.gouv.fr" target="_blank">Photos aériennes © IGN</a>',
          tiles: [ORTHO_IGN],
        });
      }
      if (!carte.getLayer("ortho-ign")) {
        carte.addLayer({ id: "ortho-ign", type: "raster", source: "ortho-ign", minzoom: 11, paint: { "raster-fade-duration": 0 } },
          carte.getLayer("rails-ballast") ? "rails-ballast" : carte.getStyle().layers.find((c) => c.type === "symbol")?.id);
      }
      montrerPhotos(carte, true);
      // Au sol, le fond de carte (routes, noms, voies en tunnel) ne doit pas recouvrir les photos.
      fondCabine(carte, cockpitAuSol);
      // En cockpit, les forêts en bloc sont remplacées par des arbres un par un ;
      // les bâtiments restent, avec leurs façades en mode détaillé (sauf ceux sur la voie, en cabine).
      if (carte.getLayer("arbres-3d")) carte.setLayoutProperty("arbres-3d", "visibility", "none");
      if (carte.getLayer("batiments-3d")) carte.setLayoutProperty("batiments-3d", "visibility", "visible");
      appliquerDetail3D(carte);
      montrerRails(carte, trainCabine);
      if (trainCabine) reglerRails(carte, lat);
      else cabineTrain.current = null;
      if (!cockpitAuSol) batimentsCabine(carte, null);
      // La caméra suit l'engin image par image (étape « 0 ter ») : ici, on lui dit quoi suivre.
      const maintenant = Date.now();
      const troncons = estTrain && !("gps" in objet3d && objet3d.gps)
        ? segmentsTrainsRef.current.filter((t) => t.id === objet3d.id).map(({ trace, depart, arrivee }) => ({ trace, depart, arrivee }))
        : [];
      const vitesseMs = estAvion || "mmsi" in objet3d
        ? (typeof objet3d.vitesse === "number" ? objet3d.vitesse * 0.514444 : null) // nœuds → m/s
        : ("vitesseKmh" in objet3d && typeof objet3d.vitesseKmh === "number" ? objet3d.vitesseKmh / 3.6 : null);
      pilote.current = {
        mode: trainCabine ? "train" : cockpitAuSol ? "sol" : "avion",
        ville: urbain,
        // Yeux du conducteur : 3 m dans un train ou un tram, 2,4 m dans un bus, 14 m sur une passerelle.
        hauteurYeuxM: trainCabine ? VOIE.hauteurYeuxM : genreEngin === "bus" ? 2.4 : estTrain ? 3 : 14,
        suivi: { longitude: lon, latitude: lat, cap: capObjet?.valeur ?? null, vitesseMs, quand: maintenant, troncons },
        altitudeAvionM: altitudeM,
        vitesseVerticaleMs: estAvion && typeof objet3d.vitesseVerticale === "number" ? objet3d.vitesseVerticale * 0.00508 : 0, // pieds/min → m/s
      };
      carte.setMaxPitch(85);
      carte.setMinPitch(0);
      // Le centre de la vue est placé par la caméra elle-même (pas collé au sol).
      carte.setCenterClampedToGround(false);
      if (!premiereFois) return;
      // Entrée dans la vue : un glissé d'une seconde jusqu'à la cabine (là où l'engin sera à la
      // fin du glissé), puis la boucle d'images prend le relais depuis ce point.
      const cible = cibleCockpit(carte, pilote.current, maintenant + 1200, null);
      if (!cible) return;
      placerCockpit(carte, cible.camera, cible.pitch, cible.sol, 1200);
      cameraCockpit.current = cible.camera;
      return;
    }

    // Vue 3D de l'extérieur. Plus l'avion est haut, plus on recule
    // (12 000 m → zoom 8 environ ; au sol → zoom 11,5).
    const zoom3d = estAvion ? Math.min(12, Math.max(7.5, 11.5 - Math.log2(Math.max(h / 1000, 1)))) : 13;
    // La maquette (avion de ligne, petit avion, hélico, train, cargo, voilier…),
    // agrandie quand on est loin pour rester bien visible.
    const genre = genreObjet(objet3d);
    const echelle = agrandissement(genre, premiereFois ? zoom3d : carte.getZoom(), lat);
    const couleur = estAvion ? "#f59e0b" : "mmsi" in objet3d ? "#0d9488" : couleurRoulant(objet3d, genre);
    const traits: GeoJSON.Feature[] = [
      // Pour un avion : un fil du sol jusqu'à lui, pour voir où il est.
      ...(estAvion && h > 0 ? [{ type: "Feature", properties: { bas: 0, haut: h, couleur: "#94a3b8" }, geometry: carre(lon, lat, 0.4 * echelle) } as GeoJSON.Feature] : []),
      ...maquette(genre, lon, lat, cap, h, echelle, couleur),
    ];
    source()?.setData({ type: "FeatureCollection", features: traits });

    // La caméra tourne autour de l'avion lui-même (à son altitude), pas du sol en dessous.
    const elevation = estAvion ? sol + h : undefined;
    if (premiereFois) {
      carte.setCenterClampedToGround(!estAvion);
      // Toujours incliné en 3D (même si on touche la carte pendant l'animation).
      carte.setMaxPitch(60);
      carte.setMinPitch(40);
      // (easeTo n'anime pas l'altitude du centre : on la pose d'abord.)
      if (elevation !== undefined) carte.setCenterElevation(elevation);
      // Vue de trois quarts arrière (on voit la maquette de côté).
      carte.easeTo({ center: [lon, lat], zoom: zoom3d, pitch: 60, bearing: cap - 30, duration: 1500 });
    } else {
      // Un geste sur la carte remet le centre au sol : on le replace à l'altitude de l'avion.
      if (elevation !== undefined && !carte.isMoving()) {
        carte.setCenterClampedToGround(false);
        carte.setCenterElevation(elevation);
      }
      // Suivre l'objet, sans couper une animation ni un geste en cours.
      if (!carte.isEasing() && !carte.isMoving()) carte.easeTo({ center: [lon, lat], duration: 800 });
    }
  }, [vue, objet3d, capObjet, carteChargee]);

  // 0 ter. Vue cockpit fluide : à chaque image (60 par seconde, 30 en économie de batterie), on
  // calcule où est l'engin à cet instant (le long de son tracé pour un train, en prolongeant son
  // mouvement sinon), et la caméra s'en rapproche en douceur. Avant, elle avançait par bonds,
  // à chaque mise à jour des données (toutes les 5 à 60 s).
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte || vue !== "cockpit") return;
    const fps = imagesCockpit(economie.active);
    let image = 0, derniere = 0;
    const pas = (t: number) => {
      image = requestAnimationFrame(pas);
      if (t - derniere < 1000 / fps - 2) return;
      const dt = derniere ? Math.min(0.25, (t - derniere) / 1000) : 0;
      derniere = t;
      const p = pilote.current;
      if (!p || Date.now() < finEntreeVue.current) return;
      const cible = cibleCockpit(carte, p, Date.now(), cabineTrain.current);
      if (!cible) return;
      if (p.mode === "train") cabineTrain.current = cible.voie;
      // Jamais sous le sol : la caméra monte tout de suite quand le relief monte (ou arrive).
      const altitudeMin = cible.camera.altitude - (p.mode === "avion" ? 20 : 0.5);
      const camera = rapprocher(cameraCockpit.current, cible.camera, dt, p.mode === "train" || p.suivi.troncons?.length ? DOUCEUR_TRAIN : DOUCEUR_RECUE, altitudeMin);
      cameraCockpit.current = camera;
      if (p.mode !== "avion") {
        const maintenant = Date.now();
        const troncon = p.suivi.troncons?.find((t) => maintenant >= t.depart && maintenant <= t.arrivee) ?? p.suivi.troncons?.[0];
        batimentsCabine(carte, camera, p.ville ? COULOIR_VILLE : COULOIR, p.ville ? troncon?.trace : null);
      }
      placerCockpit(carte, camera, cible.pitch, cible.sol + (camera.altitude - cible.camera.altitude), 0);
    };
    image = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(image);
  }, [vue, carteChargee, economie.active]);

  // 0 bis. Lien partagé (?avion=…, ?bateau=…, ?train=… avec lat et lon) : y aller et ouvrir la fiche.
  useEffect(() => {
    if (!carteChargee) return;
    const p = new URLSearchParams(window.location.search);
    const lat = Number(p.get("lat")), lon = Number(p.get("lon"));
    const avion = p.get("avion"), bateau = Number(p.get("bateau")), train = p.get("train");
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || (!avion && !bateau && !train)) return;
    carteRef.current?.jumpTo({ center: [lon, lat], zoom: 9 });
    if (avion && /^[0-9a-f]{6}$/i.test(avion)) setSelection({ genre: "avion", hex: avion.toLowerCase() });
    else if (bateau) setSelection({ genre: "bateau", mmsi: bateau });
    else if (train) setSelection({ genre: "train", id: train });
    setReplie(false);
    // On enlève les paramètres de l'adresse (un rechargement ne rouvrira pas la fiche).
    window.history.replaceState(null, "", window.location.pathname);
  }, [carteChargee]);

  // 0. Le téléphone passe en mode sombre (ou clair) : on recharge pour changer le fond de carte.
  useEffect(() => {
    const requete = window.matchMedia?.("(prefers-color-scheme: dark)");
    // Seulement en thème "Auto" : un thème choisi à la main ne bouge pas.
    const changer = () => { if (themeChoisi() === "auto") window.location.reload(); };
    requete?.addEventListener("change", changer);
    return () => requete?.removeEventListener("change", changer);
  }, []);

  // 1. Créer la carte une seule fois, au premier affichage.
  useEffect(() => {
    let annule = false;

    (async () => {
      // On charge MapLibre seulement dans le navigateur.
      const maplibregl = (await import("maplibre-gl")).default;
      if (annule || !conteneur.current) return;

      const carte = new maplibregl.Map({
        container: conteneur.current,
        style: modeSombre() ? STYLE_CARTE_SOMBRE : STYLE_CARTE,
        center: CENTRE_FRANCE,
        zoom: 5,
        attributionControl: false,
        // Bords lissés (anticrénelage) : bâtiments, arbres et rails sans « escaliers » en 3D.
        // Pas si l'économie de batterie est demandée (le réglage se choisit avant d'ouvrir la carte).
        canvasContextAttributes: { antialias: lire<string>(CLE_ECONOMIE, "auto") !== "oui" },
      });
      carteRef.current = carte;

      // Attributions (exigées par les licences des sources) : affichées au départ,
      // puis repliées en un petit bouton ⓘ (en bas à gauche) qu'on touche pour les revoir.
      // Celle d'OpenStreetMap et d'OpenFreeMap est ajoutée par le style.
      carte.addControl(
        new maplibregl.AttributionControl({
          compact: true,
          customAttribution: ['<a href="https://adsb.fi" target="_blank" rel="noreferrer">Avions : adsb.fi</a> et adsb.lol (ODbL 1.0)', '<a href="https://airplanes.live" target="_blank" rel="noreferrer">Avions (secours) : airplanes.live</a>', '<a href="https://opensky-network.org" target="_blank" rel="noreferrer">Avions (secours) : The OpenSky Network</a>', "Vols : adsbdb.com", "Bateaux : Open Waters AIS", '<a href="https://www.digitraffic.fi/en/" target="_blank" rel="noreferrer">Fintraffic / digitraffic.fi</a> (CC BY 4.0)', '<a href="https://globalfishingwatch.org" target="_blank" rel="noreferrer">Escales : Global Fishing Watch</a>', '<a href="https://www.planespotters.net" target="_blank" rel="noreferrer">Photos : Planespotters.net</a>', "Routes : adsb.lol", '<a href="https://aviationweather.gov" target="_blank" rel="noreferrer">METAR : aviationweather.gov</a>', "Trains : SNCF, licence ODbL", '<a href="https://transport.data.gouv.fr/datasets/offre-de-transport-tam-en-temps-reel-gtfs-rt-urbain-et-suburbain" target="_blank" rel="noreferrer">Bus et tram GPS : TaM Montpellier</a> (ODbL)', "Aéroports : OurAirports", "Ports : UN/LOCODE", '<a href="https://www.rainviewer.com" target="_blank" rel="noreferrer">Radar : RainViewer</a>', '<a href="https://open-meteo.com" target="_blank" rel="noreferrer">Vent : Open-Meteo</a>', "Relief : Terrain Tiles (AWS, Mapzen)", '<a href="https://cloudless.eox.at" target="_blank" rel="noreferrer">Satellite : EOxCloudless 2025</a> by EOX IT Services GmbH (contient des données Copernicus Sentinel modifiées 2025)', '<a href="https://www.windy.com/webcams" target="_blank" rel="noreferrer">Webcams : Windy.com</a>', '<a href="https://transitous.org/sources/" target="_blank" rel="noreferrer">Trains en mouvement : Transitous</a>'],
        }),
        "bottom-left",
      );
      // Repliées après 5 secondes (MapLibre les replie aussi dès qu'on bouge la carte),
      // comme le permettent les règles d'attribution d'OpenStreetMap.
      const replierSources = () => {
        const bloc = conteneur.current?.querySelector(".maplibregl-ctrl-attrib");
        bloc?.classList.remove("maplibregl-compact-show");
        bloc?.removeAttribute("open");
      };
      setTimeout(replierSources, 5000);
      carte.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }), "bottom-right");
      // Bouton 2D / 3D (un petit contrôle MapLibre fait maison).
      carte.addControl({
        onAdd: () => {
          const boite = document.createElement("div");
          boite.className = "maplibregl-ctrl maplibregl-ctrl-group";
          const bouton = document.createElement("button");
          bouton.type = "button";
          bouton.className = "bouton-3d";
          bouton.title = "Basculer entre carte 2D et 3D";
          bouton.textContent = lire("vigie-3d", false) ? "2D" : "3D";
          bouton.onclick = () => {
            const suivant = !carte3dRef.current;
            ecrire("vigie-3d", suivant);
            bouton.textContent = suivant ? "2D" : "3D";
            setCarte3d(suivant);
          };
          boite.appendChild(bouton);
          return boite;
        },
        onRemove: () => {},
      }, "bottom-right");
      // Bouton « me localiser » : recentre la carte sur ma position.
      carte.addControl(
        new maplibregl.GeolocateControl({
          positionOptions: POSITION_ECONOME, // position approximative : suffit pour recentrer et consomme moins de batterie
          fitBoundsOptions: { maxZoom: 10 },
          trackUserLocation: false,
          showAccuracyCircle: false,
        }),
        "bottom-right",
      );

      // Se centrer sur l'utilisateur s'il l'accepte.
      navigator.geolocation?.getCurrentPosition(
        (pos) => {
          carte.jumpTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 9 });
          setMaPosition({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        },
        () => {}, // Refus : on reste sur la France.
        POSITION_ECONOME,
      );

      let carteDejaChargee = false;
      // Si le fond de carte ne se charge pas, le dire au lieu d'afficher un écran vide.
      carte.on("error", (e) => {
        console.error("Erreur de la carte :", e.error);
        // (Seulement avant le premier affichage : ensuite, une tuile de relief ou
        // satellite qui échoue ne veut pas dire que le fond de carte manque.)
        if (!carte.loaded() && !carteDejaChargee) {
          setErreurs((x) => ({ ...x, carte: "Le fond de carte ne se charge pas. Vérifie ta connexion." }));
        }
      });

      carte.once("load", () => { carteDejaChargee = true; });
      carte.on("load", async () => {
        await ajouterIcone(carte, "avion", "/avion.svg");
        await Promise.all(FORMES_AVION.map((f) => ajouterIcone(carte, imageAvion(f), `/avions/${f}.svg`, 2)));
        await ajouterIcone(carte, "bateau", "/bateau.svg");
        await ajouterIcone(carte, "train", "/train.svg");
        await ajouterIcone(carte, "bus", "/bus.svg");
        await ajouterIcone(carte, "aeroport", "/aeroport.svg");
        await ajouterIcone(carte, "port", "/port.svg");
        await ajouterIcone(carte, "fleche-vent", "/fleche-vent.svg");

        // Le style commun du texte affiché sous chaque icône (à partir du zoom 8).
        const texte = (champ: string) => ({
          "text-field": ["step", ["zoom"], "", 8, ["get", champ]],
          "text-font": ["Noto Sans Regular"],
          "text-size": 11,
          "text-offset": [0, 1.4],
          "text-optional": true,
        });
        // Texte lisible sur le fond clair comme sur le fond sombre.
        const sombre = modeSombre();
        const peintureTexte = sombre
          ? { "text-color": "#f3f4f6", "text-halo-color": "#111827", "text-halo-width": 1.5 }
          : { "text-color": "#1f2937", "text-halo-color": "#ffffff", "text-halo-width": 1.5 };

        // Le cercle "autour de moi" et le point bleu de l'utilisateur, sous tout le reste.
        carte.addSource("autour", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        carte.addLayer({
          id: "autour-fond", type: "fill", source: "autour",
          filter: ["==", ["geometry-type"], "Polygon"],
          paint: { "fill-color": "#3b82f6", "fill-opacity": 0.08 },
        });
        carte.addLayer({
          id: "autour-bord", type: "line", source: "autour",
          filter: ["in", ["geometry-type"], ["literal", ["Polygon", "LineString"]]],
          paint: { "line-color": "#3b82f6", "line-width": 2, "line-dasharray": [2, 2] },
        });
        carte.addLayer({
          id: "moi", type: "circle", source: "autour",
          filter: ["all", ["==", ["geometry-type"], "Point"], ["!", ["has", "coin"]]],
          paint: { "circle-radius": 7, "circle-color": "#3b82f6", "circle-stroke-color": "#fff", "circle-stroke-width": 2 },
        });

        // Les coins de la zone en cours de dessin.
        carte.addLayer({
          id: "zone-coins", type: "circle", source: "autour",
          filter: ["has", "coin"],
          paint: { "circle-radius": 6, "circle-color": "#f59e0b", "circle-stroke-color": "#fff", "circle-stroke-width": 2 },
        });

        // Vent au sol (météo) : une flèche dans le sens où il souffle, avec sa vitesse.
        carte.addSource("vent", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        carte.addLayer({
          id: "vent", type: "symbol", source: "vent",
          layout: {
            "icon-image": "fleche-vent", "icon-size": 0.7, "icon-allow-overlap": true,
            "icon-rotate": ["get", "vers"], "icon-rotation-alignment": "map",
            "text-field": ["get", "texte"], "text-font": ["Noto Sans Regular"], "text-size": 11,
            "text-offset": [0, 1.5], "text-optional": true,
          } as never,
          paint: peintureTexte,
        });

        // Les gares : un point rouge, et leur nom à partir du zoom 10.
        carte.addSource("gares", { type: "geojson", data: garesVersGeoJSON([]) });
        carte.addLayer({
          id: "gares", type: "circle", source: "gares",
          paint: { "circle-radius": 5, "circle-color": "#dc2626", "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 },
        });
        carte.addLayer({
          id: "gares-noms", type: "symbol", source: "gares", minzoom: 10,
          layout: { "text-field": ["get", "nom"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-offset": [0, 1.2], "text-optional": true },
          paint: peintureTexte,
        });

        // Aéroports (grands dès le zoom 6, les autres dès le zoom 8) et ports (zoom 9),
        // sous les avions, bateaux et trains.
        const nomLieu = (champ: string, zoom: number) => ({
          "text-field": ["step", ["zoom"], "", zoom, ["get", champ]],
          "text-font": ["Noto Sans Regular"], "text-size": 11, "text-offset": [0, 1.3], "text-optional": true,
        });
        carte.addSource("aeroports", { type: "geojson", data: aeroportsVersGeoJSON([]) });
        carte.addLayer({
          id: "aeroports-grands", type: "symbol", source: "aeroports", minzoom: ZOOM_MIN_LIEUX,
          filter: ["==", ["get", "taille"], "G"],
          layout: { "icon-image": "aeroport", "icon-size": 0.6, "icon-allow-overlap": true, ...nomLieu("code", 7) } as never,
          paint: peintureTexte,
        });
        carte.addLayer({
          id: "aeroports", type: "symbol", source: "aeroports", minzoom: 8,
          filter: ["!=", ["get", "taille"], "G"],
          layout: { "icon-image": "aeroport", "icon-size": 0.5, ...nomLieu("code", 9) } as never,
          paint: peintureTexte,
        });
        carte.addSource("ports", { type: "geojson", data: portsVersGeoJSON([]) });
        carte.addLayer({
          id: "ports", type: "symbol", source: "ports", minzoom: 9,
          layout: { "icon-image": "port", "icon-size": 0.55, ...nomLieu("nom", 10) } as never,
          paint: peintureTexte,
        });

        // Les trains en mouvement (position estimée) : rond violet, nom au zoom 9.
        // Trains de proximité (S-Bahn, tram-trains) : cachés avant le zoom 10, puis plus petits,
        // nom au zoom 12. Autour de Karlsruhe, des dizaines de S1, S2, S5… couvraient la carte.
        carte.addSource("trains", { type: "geojson", data: trainsVersGeoJSON([]) });
        const local = ["get", "local"];
        carte.addLayer({
          id: "trains", type: "symbol", source: "trains",
          filter: ["any", ["!", ["to-boolean", local]], [">=", ["zoom"], ZOOM_MIN_TRAINS_LOCAUX]] as never,
          layout: {
            "icon-image": ["case", ["get", "urbain"], "bus", "train"],
            "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 9, 0.7, 12, ["case", local, 0.55, 0.7]],
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "text-field": ["step", ["zoom"], "", 9, ["case", local, "", ["get", "nom"]], ZOOM_NOM_TRAINS_LOCAUX, ["get", "nom"]],
            "text-font": ["Noto Sans Regular"],
            "text-size": 11,
            "text-offset": ["coalesce", ["get", "decalageTexte"], ["literal", [0, 1.3]]],
            "icon-offset": ["coalesce", ["get", "decalageIcone"], ["literal", [0, 0]]],
            "text-optional": true,
          } as never,
          paint: peintureTexte,
        });

        // Le trajet de l'avion choisi : fait en trait plein, à venir en pointillé.
        carte.addSource("trajet", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        carte.addLayer({
          id: "trajet-avenir", type: "line", source: "trajet",
          filter: ["==", ["get", "partie"], "avenir"],
          layout: { "line-cap": "round" },
          paint: { "line-color": ["coalesce", ["get", "couleur"], "#f59e0b"], "line-width": 2.5, "line-dasharray": [1.5, 2] },
        });
        // Début du vol, de l'aéroport de départ à la première position vue :
        // estimé (route directe), donc en trait clair.
        carte.addLayer({
          id: "trajet-debut", type: "line", source: "trajet",
          filter: ["==", ["get", "partie"], "debut"],
          layout: { "line-cap": "round" },
          paint: { "line-color": "#f59e0b", "line-width": 3, "line-opacity": 0.4 },
        });
        carte.addLayer({
          id: "trajet-fait", type: "line", source: "trajet",
          filter: ["==", ["get", "partie"], "fait"],
          layout: { "line-cap": "round", "line-join": "round" },
          // Orange pour un avion, vert d'eau pour un bateau.
          paint: { "line-color": ["coalesce", ["get", "couleur"], "#f59e0b"], "line-width": 3 },
        });
        // Un trajet passé (onglet Historique) : trait rose en pointillé.
        carte.addSource("trajet-passe", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        carte.addLayer({
          id: "trajet-passe", type: "line", source: "trajet-passe",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#db2777", "line-width": 4, "line-dasharray": [1.5, 1.5] },
        });
        // Les aéroports de départ et d'arrivée, avec leur code.
        carte.addLayer({
          id: "trajet-aeroports", type: "circle", source: "trajet",
          filter: ["==", ["get", "partie"], "aeroport"],
          paint: { "circle-radius": 5, "circle-color": "#fff", "circle-stroke-color": ["coalesce", ["get", "couleur"], "#f59e0b"], "circle-stroke-width": 2.5 },
        });
        carte.addLayer({
          id: "trajet-aeroports-noms", type: "symbol", source: "trajet",
          filter: ["==", ["get", "partie"], "aeroport"],
          layout: { "text-field": ["get", "code"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-offset": [0, 1.2] },
          paint: peintureTexte,
        });

        // Calque bateaux ensuite, pour que les avions passent au-dessus.
        carte.addSource("bateaux", { type: "geojson", data: bateauxVersGeoJSON([]) });
        carte.addLayer({
          id: "bateaux",
          type: "symbol",
          source: "bateaux",
          layout: {
            "icon-image": "bateau",
            "icon-size": tailleIcone("mmsi", -1, 0.25, 0.7),
            "icon-rotate": ["get", "cap"],
            "icon-rotation-alignment": "map",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            ...texte("nom"),
          } as never,
          paint: peintureTexte,
        });

        carte.addSource("avions", { type: "geojson", data: avionsVersGeoJSON([]) });
        carte.addLayer({
          id: "avions",
          type: "symbol",
          source: "avions",
          layout: {
            "icon-image": ["coalesce", ["get", "icone"], "avion"],
            "icon-size": tailleIcone("hex", "", 0.45, 0.8, "echelle"),
            "icon-rotate": ["get", "cap"], // Orienter l'avion selon son cap.
            "icon-rotation-alignment": "map",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            ...texte("indicatif"),
            // Le nom passe sous l'icône : plus bas pour un gros porteur, plus haut pour un petit avion.
            "text-offset": ["coalesce", ["get", "decalageTexte"], ["literal", [0, 1.4]]],
          } as never,
          paint: peintureTexte,
        });

        // Quand on fait glisser, zoome ou tourne la carte avec le doigt (ou la
        // souris), la fiche ouverte se réduit pour laisser voir la carte.
        // (e.originalEvent est absent quand c'est l'appli qui bouge la carte.)
        carte.on("movestart", (e) => {
          if ((e as { originalEvent?: Event }).originalEvent) setReplie(true);
        });

        // Clic sur un avion ou un bateau : ouvrir sa fiche (en grand).
        carte.on("click", "avions", (e) => {
          const hex = e.features?.[0]?.properties?.hex;
          if (typeof hex === "string") { setSelection({ genre: "avion", hex }); setReplie(false); }
        });
        carte.on("click", "bateaux", (e) => {
          // Si un avion est aussi sous le doigt, l'avion a la priorité.
          if (carte.queryRenderedFeatures(e.point, { layers: ["avions"] }).length) return;
          const mmsi = Number(e.features?.[0]?.properties?.mmsi);
          if (mmsi) { setSelection({ genre: "bateau", mmsi }); setReplie(false); }
        });
        carte.on("click", "trains", (e) => {
          if (carte.queryRenderedFeatures(e.point, { layers: ["avions", "bateaux"] }).length) return;
          const id = e.features?.[0]?.properties?.id;
          if (typeof id === "string") { setSelection({ genre: "train", id }); setReplie(false); }
        });
        carte.on("click", "gares", (e) => {
          // Avions et bateaux ont la priorité s'ils sont sous le doigt.
          if (carte.queryRenderedFeatures(e.point, { layers: ["avions", "bateaux", "trains"] }).length) return;
          const uic = e.features?.[0]?.properties?.uic;
          if (typeof uic === "string") { setSelection({ genre: "gare", uic }); setReplie(false); }
        });
        // Aéroports et ports : ce qui roule ou navigue dessus a la priorité.
        const surLieu = (genre: "aeroport" | "port") => (e: maplibregl.MapLayerMouseEvent) => {
          if (carte.queryRenderedFeatures(e.point, { layers: ["avions", "bateaux", "trains", "gares"] }).length) return;
          const id = e.features?.[0]?.properties?.id;
          if (typeof id === "string") { setSelection({ genre, id }); setReplie(false); }
        };
        carte.on("click", "aeroports-grands", surLieu("aeroport"));
        carte.on("click", "aeroports", surLieu("aeroport"));
        carte.on("click", "ports", surLieu("port"));
        for (const calque of ["avions", "bateaux", "gares", "trains", "aeroports-grands", "aeroports", "ports"]) {
          carte.on("mouseenter", calque, () => (carte.getCanvas().style.cursor = "pointer"));
          carte.on("mouseleave", calque, () => (carte.getCanvas().style.cursor = ""));
        }

        // Carnet Spotter (points orange) et replay (points violets).
        carte.addSource("spotter", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        carte.addLayer({
          id: "spotter", type: "circle", source: "spotter",
          paint: { "circle-radius": 7, "circle-color": "#f97316", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 },
        });
        carte.on("click", "spotter", () => setOutil("spotter"));
        // Survols notés près de chez moi (affichés quand le panneau "Survols et bruit" est ouvert).
        carte.addSource("survols", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        carte.addLayer({
          id: "survols", type: "circle", source: "survols",
          paint: { "circle-radius": 5, "circle-color": ["get", "couleur"], "circle-opacity": 0.75, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1 },
        });
        carte.addSource("replay", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        carte.addLayer({
          id: "replay", type: "circle", source: "replay",
          paint: {
            "circle-radius": ["match", ["get", "genre"], "avion", 6, 5],
            "circle-color": ["match", ["get", "genre"], "avion", "#a855f7", "bateau", "#7c3aed", "#c084fc"],
            "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5,
          },
        });
        carte.addLayer({
          id: "replay-noms", type: "symbol", source: "replay",
          layout: { "text-field": ["get", "nom"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-offset": [0, 1.2], "text-optional": true },
          paint: { "text-color": "#6b21a8", "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
        });

        setCarteChargee(true);
      });
    })();

    return () => {
      annule = true;
      carteRef.current?.remove();
      carteRef.current = null;
    };
  }, []);

  // 2. Recharger avions et bateaux de la zone visible, toutes les 5 secondes.
  const rafraichir = useCallback(async () => {
    const carte = carteRef.current;
    // On ne recharge pas quand l'onglet est caché, pour économiser les requêtes.
    if (!carte || document.hidden) return;
    const { lat, lng } = carte.getCenter();
    const actifs = calquesRef.current;

    const taches: Promise<void>[] = [];
    if (actifs.avions) {
      taches.push(
        chargerAvions(lat, lng, rayonVisibleNM(carte))
          .then((d) => {
            ajouterPositions(historiqueRef.current, d.avions, Date.now());
            setAvions(d.avions);
            setErreurs((x) => ({ ...x, avions: undefined }));
          })
          .catch((e) => setErreurs((x) => ({ ...x, avions: e.message }))),
      );
    }
    const zoneBateaux = zoneVisible(carte);
    if (actifs.bateaux && rechargerBateaux(chargementBateauxRef.current, zoneBateaux, Date.now(), economieRef.current, selectionRef.current?.genre === "bateau")) {
      chargementBateauxRef.current = { cle: zoneBateaux, date: Date.now() };
      taches.push(
        chargerJSON(`/api/vessels?${zoneBateaux}`)
          .then((d) => { setBateaux(d.bateaux); setErreurs((x) => ({ ...x, bateaux: undefined })); })
          .catch((e) => { chargementBateauxRef.current = null; setErreurs((x) => ({ ...x, bateaux: e.message })); }),
      );
    }
    // Les gares : seulement à partir d'un certain zoom, et seulement si la zone a changé.
    if (actifs.trains && carte.getZoom() >= ZOOM_MIN_GARES) {
      const zone = zoneVisible(carte);
      if (zone !== zoneGaresRef.current) {
        taches.push(
          chargerJSON(`/api/trains?${zone}`)
            .then((d) => { zoneGaresRef.current = zone; setGares(d.gares); setErreurs((x) => ({ ...x, trains: undefined })); })
            .catch((e) => setErreurs((x) => ({ ...x, trains: e.message }))),
        );
      }
    } else if (zoneGaresRef.current !== null) {
      zoneGaresRef.current = null;
      setGares([]);
    }
    // Les trains en mouvement : on recharge les tronçons au plus une fois par
    // minute (ou quand la zone change), et on recalcule leur position à chaque tour.
    if ((actifs.trains || actifs.urbains) && carte.getZoom() >= ZOOM_MIN_TRAINS) {
      const cle = `${zoneVisible(carte)}&zoom=${Math.floor(carte.getZoom())}`;
      const dernier = chargementTrainsRef.current;
      if (!dernier || dernier.cle !== cle || Date.now() - dernier.date > RECHARGER_TRAINS_MS) {
        chargementTrainsRef.current = { cle, date: Date.now() };
        taches.push(
          chargerJSON(`/api/trains-monde?${cle}`)
            .then((d) => { segmentsTrainsRef.current = d.segments; })
            .catch(() => { chargementTrainsRef.current = null; }),
        );
      }
    } else {
      segmentsTrainsRef.current = [];
      chargementTrainsRef.current = null;
    }
    // Trains et/ou transports urbains (bus, tram, métro : seulement de près, ils sont très nombreux).
    const urbainsVisibles = actifs.urbains && carte.getZoom() >= ZOOM_MIN_URBAINS;
    // Bus et trams avec un VRAI GPS (réseaux qui le publient, ex. TaM Montpellier) : à chaque tour.
    if (urbainsVisibles) {
      taches.push(
        chargerJSON(`/api/urbains-gps?${zoneVisible(carte)}`)
          .then((d: { vehicules: Train[] }) => { urbainsGpsRef.current = d.vehicules; })
          .catch(() => {}),
      );
    } else {
      urbainsGpsRef.current = [];
    }
    await Promise.all(taches);
    const segmentsChoisis = segmentsTrainsRef.current.filter((s) => (s.urbain ? urbainsVisibles : actifs.trains));
    setTrains([...trainsMaintenant(segmentsChoisis, Date.now()), ...(urbainsVisibles ? urbainsGpsRef.current : [])]);

    // Aéroports et ports : fichiers fixes, chargés une seule fois.
    if (!lieuxDemandesRef.current && carte.getZoom() >= ZOOM_MIN_LIEUX) {
      lieuxDemandesRef.current = true;
      chargerJSON("/donnees/aeroports.json").then((d) => setAeroports(convertirAeroports(d))).catch(() => { lieuxDemandesRef.current = false; });
      chargerJSON("/donnees/ports.json").then((d) => setPorts(convertirPorts(d))).catch(() => { lieuxDemandesRef.current = false; });
    }
  }, []);

  useEffect(() => {
    if (!carteChargee) return;
    let minuteur: ReturnType<typeof setTimeout>;
    let actif = true;
    let enCours = false;
    // Économie de batterie : rien n'est rechargé quand l'appli est en arrière-plan
    // (écran éteint, autre appli) ni quand la vue Espace cache la carte.
    const boucle = async () => {
      if (!actif || enCours) return;
      clearTimeout(minuteur);
      if (!pageVisible()) return; // on repartira au retour (visibilitychange)
      enCours = true;
      if (!espaceRef.current) await rafraichir().catch(() => {});
      enCours = false;
      // Plus on reste sans toucher, plus on espace (5 s → 10 s → 20 s), sauf si on suit un objet.
      if (actif) minuteur = setTimeout(boucle, intervalleCarte(economieRef.current, selectionRef.current ? 0 : Date.now() - derniereActiviteRef.current));
    };
    boucle();
    // De retour à l'écran : on recharge tout de suite.
    const auRetour = () => { if (pageVisible()) { derniereActiviteRef.current = Date.now(); boucle(); } };
    document.addEventListener("visibilitychange", auRetour);
    // Quand l'utilisateur a fini de déplacer la carte, on recharge tout de suite
    // la nouvelle zone sans attendre le prochain tour.
    // Sauf en vue 3D ou cockpit : là, c'est l'appli qui déplace la caméra pour suivre l'engin.
    // Recharger à chaque fin de mouvement relançait la caméra, qui finissait un nouveau
    // mouvement… : une boucle sans fin de chargements, et une caméra qui n'arrivait jamais
    // dans la cabine (elle descendait pendant 15 s). Le tour normal (5 s) suffit.
    const carte = carteRef.current;
    const finDeMouvement = () => { if (!vueRef.current) rafraichir(); };
    carte?.on("moveend", finDeMouvement);
    return () => {
      actif = false;
      clearTimeout(minuteur);
      document.removeEventListener("visibilitychange", auRetour);
      carte?.off("moveend", finDeMouvement);
    };
  }, [carteChargee, rafraichir]);

  // 2 ter. Les filtres détaillés : ce qu'on montre vraiment.
  const avionsVisibles = useMemo(() => filtrerAvions(avions, filtres), [avions, filtres]);
  const bateauxVisibles = useMemo(() => filtrerBateaux(bateaux, filtres), [bateaux, filtres]);
  const trainsVisibles = useMemo(() => filtrerTrains(trains, filtres), [trains, filtres]);
  /** Les lieux dans la partie visible de la carte. */
  const aeroportsDansVue = <T extends { latitude: number; longitude: number }>(liste: T[]): T[] => {
    const b = carteRef.current?.getBounds();
    if (!b) return liste;
    return liste.filter((x) => b.contains([x.longitude, x.latitude]));
  };
  /** L'objet choisi sur la carte, pour préremplir le carnet Spotter. */
  const objetCourant = useMemo((): ObjetCourant => {
    if (selection?.genre === "avion") {
      const a = avions.find((x) => x.hex === selection.hex);
      return a ? { genre: "avion", objet: a.hex, libelle: a.indicatif || a.immatriculation || a.hex, details: [a.type, a.immatriculation].filter(Boolean).join(" · ") } : null;
    }
    if (selection?.genre === "bateau") {
      const b = bateaux.find((x) => x.mmsi === selection.mmsi);
      return b ? { genre: "bateau", objet: String(b.mmsi), libelle: b.nom ?? String(b.mmsi), details: [b.type, b.destination && `vers ${b.destination}`].filter(Boolean).join(" · ") } : null;
    }
    if (selection?.genre === "train") {
      const t = trains.find((x) => x.id === selection.id);
      return t ? { genre: "train", objet: t.id, libelle: t.nom, details: "" } : null;
    }
    return null;
  }, [selection, avions, bateaux, trains]);

  // V bis. En vue 3D et cockpit : les maquettes des autres appareils autour
  // (les 40 plus proches), un peu plus petites que celle de l'appareil choisi.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const vide: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
    let source = carte.getSource("autres3d") as GeoJSONSource | undefined;
    if (!vue || !objet3d) { source?.setData(vide); return; }
    if (!source) {
      carte.addSource("autres3d", { type: "geojson", data: vide });
      carte.addLayer({
        id: "autres3d", type: "fill-extrusion", source: "autres3d",
        paint: {
          "fill-extrusion-color": ["get", "couleur"],
          "fill-extrusion-base": ["get", "bas"],
          "fill-extrusion-height": ["get", "haut"],
          "fill-extrusion-opacity": 0.9,
        },
      });
      source = carte.getSource("autres3d") as GeoJSONSource;
    }
    const zoom = carte.getZoom();
    // Rayon autour de l'appareil choisi : plus on est loin (dézoomé), plus il est grand.
    const rayonKm = Math.min(150, Math.max(3, 40_000 / 2 ** zoom));
    const choisi = (o: Avion | Bateau | Train) =>
      ("hex" in o && "hex" in objet3d && o.hex === objet3d.hex) ||
      ("mmsi" in o && "mmsi" in objet3d && o.mmsi === objet3d.mmsi) ||
      (!("hex" in o) && !("mmsi" in o) && !("hex" in objet3d) && !("mmsi" in objet3d) && o.id === objet3d.id);
    const proches = [...avionsVisibles, ...bateauxVisibles, ...trainsVisibles]
      .filter((o) => !choisi(o))
      .map((o) => ({ o, d: distanceKm(objet3d, o) }))
      .filter((x) => x.d <= rayonKm)
      // En cabine (train, bateau) : pas les engins collés à nous (ils boucheraient l'écran).
      .filter((x) => !(vue === "cockpit" && !("hex" in objet3d) && x.d < 0.15))
      .sort((a, b) => a.d - b.d)
      .slice(0, 40);
    let accroches = 0; // lire les voies coûte : seulement les 8 trains les plus proches
    const features = proches.flatMap(({ o }) => {
      const genre = genreObjet(o);
      const estAvion = "hex" in o;
      if (estAvion && o.altitude === "sol" && zoom < 12) return []; // avions au sol : seulement de près
      // Altitude au-dessus du relief affiché (accentué ×1,5) pour les avions.
      const sol = carte.queryTerrainElevation([o.longitude, o.latitude]) ?? 0;
      const base = estAvion && typeof o.altitude === "number" ? Math.max(0, o.altitude * 0.3048 - sol / ACCENT_RELIEF) : 0;
      const couleur = estAvion ? "#fbbf24" : "mmsi" in o ? "#2dd4bf" : couleurRoulant(o, genre);
      // Autre train vu de près : posé sur SA voie (celle de gauche dans son sens de marche),
      // comme notre cabine. Sinon, sur le tracé simplifié, il semblait rouler sur notre voie.
      let { longitude, latitude } = o;
      if (!estAvion && !("mmsi" in o) && !o.urbain && zoom >= 13 && o.cap !== null && accroches++ < 8 && distanceKm(objet3d, o) < 5) {
        const sur = accrocherALaVoie(o, o.cap, voiesProches(carte, o.longitude, o.latitude));
        if (sur) ({ longitude, latitude } = sur);
      }
      return maquette(genre, longitude, latitude, o.cap ?? 0, base, agrandissement(genre, zoom, o.latitude, PIXELS_MIN[genre] ?? 40), couleur);
    });
    source.setData({ type: "FeatureCollection", features });
  }, [vue, objet3d, avionsVisibles, bateauxVisibles, trainsVisibles, carteChargee]);
  /** Change les filtres détaillés et les retient sur l'appareil. */
  const changerFiltres = useCallback((f: FiltresDetail) => {
    setFiltres(f);
    ecrire("vigie-filtres", f);
  }, []);

  // 3. Mettre à jour les points sur la carte (sans la recréer : pas de clignotement).
  useEffect(() => {
    (carteRef.current?.getSource("avions") as GeoJSONSource | undefined)?.setData(avionsVersGeoJSON(avionsVisibles));
  }, [avionsVisibles, carteChargee]);
  useEffect(() => {
    (carteRef.current?.getSource("bateaux") as GeoJSONSource | undefined)?.setData(bateauxVersGeoJSON(bateauxVisibles));
  }, [bateauxVisibles, carteChargee]);
  useEffect(() => {
    (carteRef.current?.getSource("gares") as GeoJSONSource | undefined)?.setData(garesVersGeoJSON(gares));
  }, [gares, carteChargee]);

  useEffect(() => {
    (carteRef.current?.getSource("aeroports") as GeoJSONSource | undefined)?.setData(aeroportsVersGeoJSON(aeroports));
  }, [aeroports, carteChargee]);
  useEffect(() => {
    (carteRef.current?.getSource("ports") as GeoJSONSource | undefined)?.setData(portsVersGeoJSON(ports));
  }, [ports, carteChargee]);
  useEffect(() => {
    const carte = carteRef.current;
    const source = carte?.getSource("trains") as GeoJSONSource | undefined;
    if (!carte || !source) return;
    // Le décalage des trains dépend de la rotation de la carte : on le refait quand elle tourne.
    const remplir = () => source.setData(trainsVersGeoJSON(trainsVisibles, carte.getBearing()));
    remplir();
    carte.on("rotateend", remplir);
    return () => { carte.off("rotateend", remplir); };
  }, [trainsVisibles, carteChargee]);

  // 3 bis. Charger les détails du vol de l'avion choisi.
  const hexChoisi = selection?.genre === "avion" ? selection.hex : null;
  const indicatifChoisi = hexChoisi ? (avions.find((a) => a.hex === hexChoisi)?.indicatif ?? "") : "";
  // Dernière liste d'avions (lue sans relancer le chargement des détails à chaque tour).
  const avionsRef = useRef(avions);
  avionsRef.current = avions;
  useEffect(() => {
    setVol(null);
    if (!hexChoisi) return;
    let actif = true;
    const charger = () =>
      chargerJSON(`/api/vol?hex=${hexChoisi}&indicatif=${encodeURIComponent(indicatifChoisi)}${(() => {
        // La position aide à vérifier la route (base d'adsb.lol).
        const a = avionsRef.current.find((x) => x.hex === hexChoisi);
        return a ? `&lat=${a.latitude.toFixed(2)}&lon=${a.longitude.toFixed(2)}${a.cap !== null ? `&cap=${Math.round(a.cap)}` : ""}` : "";
      })()}`)
        .then((d: DetailsVol) => { if (actif) setVol(d); })
        // Pas de détails : la fiche garde les infos de base et dit que le trajet est inconnu.
        .catch(() => { if (actif) setVol({ infos: null }); });
    charger();
    return () => { actif = false; };
  }, [hexChoisi, indicatifChoisi]);

  // 3 bis (bateaux). Détails et trajet réel des dernières 24 h du bateau choisi.
  const mmsiChoisi = selection?.genre === "bateau" ? selection.mmsi : null;
  useEffect(() => {
    setNavire(null);
    if (!mmsiChoisi) return;
    let actif = true;
    chargerJSON(`/api/bateau?mmsi=${mmsiChoisi}`)
      .then((d: { infos: InfosNavire; trace: TraceNavire }) => { if (actif) setNavire(d); })
      .catch(() => {}); // Pas de détails : la fiche garde les infos de base.
    return () => { actif = false; };
  }, [mmsiChoisi]);

  // 3 bis (trains). Détails du train choisi : arrêts et tracé complet de la voie.
  const idTrainChoisi = selection?.genre === "train" ? selection.id : null;
  const [detailsTrain, setDetailsTrain] = useState<DetailsTrain | null>(null);
  useEffect(() => {
    setDetailsTrain(null);
    // Bus / tram GPS : pas de détails Transitous (il n'y est pas).
    if (!idTrainChoisi || idTrainChoisi.startsWith("gps-")) return;
    let actif = true;
    chargerJSON(`/api/train?id=${encodeURIComponent(idTrainChoisi)}`)
      .then((d: { details: DetailsTrain | null }) => { if (actif) setDetailsTrain(d.details); })
      .catch(() => {}); // Pas de détails : la fiche garde les infos de base.
    return () => { actif = false; };
  }, [idTrainChoisi]);

  // 3 ter. Dessiner le trajet : fait (jusqu'à la position actuelle) et à venir.
  const avionDuTrajet = hexChoisi ? avions.find((a) => a.hex === hexChoisi) : undefined;
  const bateauDuTrajet = mmsiChoisi ? bateaux.find((b) => b.mmsi === mmsiChoisi) : undefined;
  const trainDuTrajet = idTrainChoisi ? trains.find((t) => t.id === idTrainChoisi) : undefined;
  useEffect(() => {
    const source = carteRef.current?.getSource("trajet") as GeoJSONSource | undefined;
    if (!source) return;
    const traits: GeoJSON.Feature[] = [];
    if (avionDuTrajet) {
      const ici: [number, number] = [avionDuTrajet.longitude, avionDuTrajet.latitude];
      const deja = historiqueRef.current.get(avionDuTrajet.hex)?.points ?? [];
      if (deja.length > 0) {
        traits.push({ type: "Feature", properties: { partie: "fait" }, geometry: { type: "LineString", coordinates: [...deja, ici] } });
      }
      // Route annoncée qui ne colle pas avec la position et le cap : on ne la dessine pas.
      const routeOk = routeCoherente(avionDuTrajet, vol?.infos?.depart, vol?.infos?.arrivee, deja);
      for (const aeroport of routeOk ? [vol?.infos?.depart, vol?.infos?.arrivee] : []) {
        if (aeroport) {
          traits.push({
            type: "Feature", properties: { partie: "aeroport", code: aeroport.iata ?? aeroport.icao ?? "" },
            geometry: { type: "Point", coordinates: [aeroport.longitude, aeroport.latitude] },
          });
        }
      }
      // Du départ jusqu'à la première position vue (estimé : route directe).
      const depart = routeOk ? vol?.infos?.depart : null;
      if (depart) {
        const premier = deja.length > 0 ? { longitude: deja[0][0], latitude: deja[0][1] } : avionDuTrajet;
        traits.push({
          type: "Feature", properties: { partie: "debut" },
          geometry: { type: "LineString", coordinates: orthodromie(depart, premier) },
        });
      }
      const arrivee = routeOk ? vol?.infos?.arrivee : null;
      if (arrivee && avionDuTrajet.altitude !== "sol") {
        traits.push({
          type: "Feature", properties: { partie: "avenir" },
          geometry: { type: "LineString", coordinates: orthodromie(avionDuTrajet, arrivee) },
        });
      }
    }
    // Bateau : son vrai trajet des dernières heures, jusqu'à sa position actuelle.
    if (bateauDuTrajet && navire && navire.trace.length > 0) {
      traits.push({
        type: "Feature", properties: { partie: "fait", couleur: "#0d9488" },
        geometry: { type: "LineString", coordinates: [...navire.trace, [bateauDuTrajet.longitude, bateauDuTrajet.latitude]] },
      });
    }
    // Train : la vraie voie, parcourue en plein jusqu'au train, le reste en pointillé.
    if (trainDuTrajet && detailsTrain && detailsTrain.trace.length > 1) {
      const { fait, avenir } = couperTrace(detailsTrain.trace, trainDuTrajet);
      const couleur = "#7c3aed";
      traits.push(
        { type: "Feature", properties: { partie: "fait", couleur }, geometry: { type: "LineString", coordinates: fait } },
        { type: "Feature", properties: { partie: "avenir", couleur }, geometry: { type: "LineString", coordinates: avenir } },
      );
      // Les gares d'arrêt, avec leur nom.
      for (const a of detailsTrain.arrets) {
        if (a.longitude === null || a.latitude === null) continue;
        traits.push({
          type: "Feature", properties: { partie: "aeroport", code: a.nom, couleur },
          geometry: { type: "Point", coordinates: [a.longitude, a.latitude] },
        });
      }
    }
    source.setData({ type: "FeatureCollection", features: traits });
  }, [avionDuTrajet, vol, bateauDuTrajet, navire, trainDuTrajet, detailsTrain, carteChargee]);

  // 4. Agrandir l'élément sélectionné.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const hex = selection?.genre === "avion" ? selection.hex : "";
    const mmsi = selection?.genre === "bateau" ? selection.mmsi : -1;
    carte.setLayoutProperty("avions", "icon-size", tailleIcone("hex", hex, 0.45, 0.8, "echelle") as never);
    carte.setLayoutProperty("bateaux", "icon-size", tailleIcone("mmsi", mmsi, 0.25, 0.7) as never);
  }, [selection, carteChargee]);

  // 5. Afficher ou cacher chaque calque selon les filtres.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    carte.setLayoutProperty("avions", "visibility", calques.avions ? "visible" : "none");
    carte.setLayoutProperty("bateaux", "visibility", calques.bateaux ? "visible" : "none");
    carte.setLayoutProperty("gares", "visibility", calques.trains ? "visible" : "none");
    carte.setLayoutProperty("gares-noms", "visibility", calques.trains ? "visible" : "none");
    carte.setLayoutProperty("trains", "visibility", calques.trains || calques.urbains ? "visible" : "none");
    carte.setLayoutProperty("aeroports-grands", "visibility", calques.avions ? "visible" : "none");
    carte.setLayoutProperty("aeroports", "visibility", calques.avions ? "visible" : "none");
    carte.setLayoutProperty("ports", "visibility", calques.bateaux ? "visible" : "none");
    if (!calques.trains) zoneGaresRef.current = null;
    // On efface l'erreur et la fiche d'un calque qu'on vient de cacher.
    setErreurs((x) => ({
      ...x,
      avions: calques.avions ? x.avions : undefined,
      bateaux: calques.bateaux ? x.bateaux : undefined,
      trains: calques.trains ? x.trains : undefined,
    }));
    setSelection((s) => (s && !(calques[CALQUE_DU_GENRE[s.genre]] || (s.genre === "train" && calques.urbains)) ? null : s));
    // Recharger tout de suite le calque qu'on vient d'activer.
    rafraichir();
  }, [calques, carteChargee, rafraichir]);

  // 5 bis. Dans la cabine d'un train ou d'un bateau : on cache les icônes plates
  // (dont celle de l'engin lui-même, qui bouchait la vue) et les traits de trajet.
  // Les autres engins restent visibles en maquettes 3D.
  const cockpitSolActif = vue === "cockpit" && !!objet3d && !("hex" in objet3d);
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const montrer = (id: string, oui: boolean) => {
      if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", oui ? "visible" : "none");
    };
    montrer("avions", !cockpitSolActif && calques.avions);
    montrer("bateaux", !cockpitSolActif && calques.bateaux);
    montrer("trains", !cockpitSolActif && (calques.trains || calques.urbains));
    for (const id of ["trajet-avenir", "trajet-debut", "trajet-fait", "trajet-passe", "trajet-aeroports", "trajet-aeroports-noms"]) {
      montrer(id, !cockpitSolActif);
    }
    // Pas de forêts en bloc en cabine (des murs verts devant le pare-brise) : les arbres un par un les remplacent.
    if (cockpitSolActif) montrer("arbres-3d", false);
  }, [cockpitSolActif, calques, carteChargee]);

  // 5 ter. Niveau de détail selon l'économie de batterie (demande de Tim) :
  // détaillé = pleine résolution de l'écran, façades avec fenêtres, toits, jusqu'à 900 arbres ;
  // économe = résolution réduite, couleurs unies, 180 arbres au plus.
  const detaille = !economie.active;
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    detail3D = detaille;
    appliquerDetail3D(carte);
    // Rails de la cabine : les traverses seulement en mode détaillé. Photos IGN : idem.
    if (cabineTrain.current) montrerRails(carte, true);
    if (vueDemarree.current === "cockpit") montrerPhotos(carte, true);
    carte.setPixelRatio(detaille ? window.devicePixelRatio : Math.min(window.devicePixelRatio, 1.25));
  }, [detaille, carteChargee]);

  // 5 quater. Arbres un par un autour de la caméra, en vue 3D, en cockpit et sur la carte 3D.
  // Recalculés seulement quand la caméra s'est déplacée (150 m, au plus toutes les 3 s ;
  // en cabine, où l'engin avance vite : 400 m et 6 s). Le calcul a un temps limité, pour ne
  // jamais figer le téléphone (c'est ce qui bloquait le cockpit des trains).
  const arbresActifs = carteChargee && (vue !== null || carte3d);
  useEffect(() => {
    const carte = carteRef.current;
    if (!arbresActifs || !carte) return;
    let dernier: { lon: number; lat: number; detail: boolean } | null = null;
    let quand = 0;
    const planter = () => {
      if (!carte.getSource("arbres-vie")) return;
      const centre = carte.getCenter();
      if (carte.getZoom() < 13.5) {
        (carte.getSource("arbres-vie") as GeoJSONSource).setData({ type: "FeatureCollection", features: [] });
        dernier = null;
        return;
      }
      const enCabine = couloirCabine !== null;
      const bouge = !dernier || dernier.detail !== detaille
        || Math.hypot((centre.lng - dernier.lon) * 76_000, (centre.lat - dernier.lat) * 111_000) > (enCabine ? 400 : 150);
      if (!bouge || Date.now() - quand < (enCabine ? 6000 : 3000)) return;
      quand = Date.now();
      dernier = { lon: centre.lng, lat: centre.lat, detail: detaille };
      const tuiles = Object.entries(carte.getStyle().sources).find(([, src]) => src.type === "vector")?.[0];
      if (!tuiles) return;
      const detail = DETAIL_ARBRES[detaille ? "detaille" : "econome"];
      const ici = { latitude: centre.lat, longitude: centre.lng };
      // Lu dans les tuiles déjà chargées (rien à télécharger en plus), seulement les classes utiles
      // et seulement les tuiles proches : les formes des tuiles lointaines ne sont jamais décodées.
      const lire = (couche: string, classes: string[] | null) => garderTuilesProches(
        carte.querySourceFeatures(tuiles, {
          sourceLayer: couche,
          ...(classes ? { filter: ["in", ["get", "class"], ["literal", classes]] as FilterSpecification } : {}),
        }) as unknown as (MapGeoJSONFeature & { tile?: Tuile })[],
        ici, detail.rayonM,
      );
      // Forêts, prés, parcs…
      const vegetation: Vegetation[] = [];
      for (const [couche, classes] of [["landcover", CLASSES_VEGETATION], ["park", null]] as const) {
        for (const f of lire(couche, classes)) {
          const c = couche === "park" ? "park" : String(f.properties?.class ?? "");
          const g = f.geometry;
          if (g.type === "Polygon") vegetation.push({ classe: c, anneaux: g.coordinates as [number, number][][] });
          else if (g.type === "MultiPolygon") for (const poly of g.coordinates) vegetation.push({ classe: c, anneaux: poly as [number, number][][] });
        }
      }
      // … mais pas sur les rails ni sur les routes, ni sur le chemin de l'engin en cabine.
      const voies: [number, number][][] = couloirCabine ? [couloirCabine.ligne] : [];
      for (const f of lire("transportation", CLASSES_VOIES)) {
        const g = f.geometry;
        if (g.type === "LineString") voies.push(g.coordinates as [number, number][]);
        else if (g.type === "MultiLineString") voies.push(...(g.coordinates as [number, number][][]));
      }
      const arbres = planterArbres(vegetation, ici, detail, voies, detaille ? 25 : 12);
      (carte.getSource("arbres-vie") as GeoJSONSource).setData(arbresVersGeoJSON(arbres, detaille ? 8 : 5));
    };
    ajouterDecor3D(carte);
    if (carte.getLayer("arbres-vie")) carte.setLayoutProperty("arbres-vie", "visibility", "visible");
    planter();
    carte.on("moveend", planter);
    carte.on("idle", planter);
    const minuteur = setInterval(planter, 3000);
    return () => {
      carte.off("moveend", planter);
      carte.off("idle", planter);
      clearInterval(minuteur);
      if (carte.getLayer("arbres-vie")) carte.setLayoutProperty("arbres-vie", "visibility", "none");
    };
  }, [arbresActifs, detaille]);

  // 6. Mode "autour de moi" : dessiner le cercle et cadrer la carte dessus.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const source = carte.getSource("autour") as GeoJSONSource | undefined;
    // Dessin en cours : les coins posés et le tracé.
    if (dessinZone) {
      const ligne = dessinZone.length >= 3 ? [...dessinZone, dessinZone[0]] : dessinZone;
      source?.setData({
        type: "FeatureCollection",
        features: [
          ...(ligne.length >= 2 ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: ligne } }] : []),
          ...dessinZone.map((c, i) => ({ type: "Feature" as const, properties: { coin: i }, geometry: { type: "Point" as const, coordinates: c } })),
        ],
      });
      return;
    }
    if (!autourActif || !(maPosition || zoneAlerte)) {
      source?.setData({ type: "FeatureCollection", features: [] });
      return;
    }
    // Zone dessinée : on montre la zone (et ma position si connue).
    if (zoneAlerte) {
      source?.setData({
        type: "FeatureCollection",
        features: [
          { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...zoneAlerte, zoneAlerte[0]]] } },
          ...(maPosition ? [{ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: [maPosition.longitude, maPosition.latitude] } }] : []),
        ],
      });
      // Cadrer la carte sur la zone.
      const lonsZ = zoneAlerte.map((c) => c[0]), latsZ = zoneAlerte.map((c) => c[1]);
      carte.fitBounds([[Math.min(...lonsZ), Math.min(...latsZ)], [Math.max(...lonsZ), Math.max(...latsZ)]], {
        padding: window.innerWidth >= 700 ? { top: 40, bottom: 40, right: 40, left: 360 } : { top: 200, bottom: Math.round(window.innerHeight * 0.45), left: 30, right: 30 },
        maxZoom: 13,
      });
      return;
    }
    if (!maPosition) return;
    const disque = cercle(maPosition, rayonKm);
    source?.setData({
      type: "FeatureCollection",
      features: [
        disque,
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [maPosition.longitude, maPosition.latitude] } },
      ],
    });
    // Cadrer la carte sur le cercle : les données chargées couvrent alors tout le rayon.
    const lons = disque.geometry.coordinates[0].map((c) => c[0]);
    const lats = disque.geometry.coordinates[0].map((c) => c[1]);
    carte.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], {
      // Sur grand écran, on laisse la place au panneau à gauche.
      padding: window.innerWidth >= 700 ? { top: 40, bottom: 40, right: 40, left: 360 } : 40,
    });
  }, [autourActif, maPosition, rayonKm, carteChargee, zoneAlerte, dessinZone]);

  // Dessin de la zone d'alerte : chaque toucher sur la carte pose un coin.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carte || !dessinZone) return;
    const poser = (e: maplibregl.MapMouseEvent) => {
      setDessinZone((z) => (z && z.length < COINS_MAX ? [...z, [Number(e.lngLat.lng.toFixed(5)), Number(e.lngLat.lat.toFixed(5))]] : z));
    };
    carte.on("click", poser);
    carte.getCanvas().style.cursor = "crosshair";
    return () => { carte.off("click", poser); carte.getCanvas().style.cursor = ""; };
  }, [dessinZone !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Fin du dessin : on garde la zone si elle a au moins 3 coins. */
  const finirZone = (garder: boolean) => {
    if (garder && dessinZone && dessinZone.length >= COINS_MIN) {
      setZoneAlerte(dessinZone);
      ecrire("vigie-zone", dessinZone);
    }
    setDessinZone(null);
  };

  /** Active ou coupe le mode "autour de moi" (et demande la position si besoin). */
  const basculerAutour = useCallback(() => {
    if (autourActif) return setAutourActif(false);
    setAutourActif(true);
    setMessageAutour("Recherche de ta position…");
    if (!navigator.geolocation) return setMessageAutour("Ton appareil ne donne pas sa position.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMaPosition({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setMessageAutour(null);
      },
      () => setMessageAutour("Autorise la localisation dans ton navigateur pour utiliser ce mode."),
      POSITION_ECONOME, // approximative (Wi-Fi / antennes) : bien assez pour un rayon de plusieurs km
    );
  }, [autourActif]);

  /** Tout ce qui est dans le rayon, du plus proche au plus loin (calques visibles seulement). */
  const proches = useMemo<Proche[]>(() => {
    // Zone dessinée : on regarde dans la zone (distance comptée depuis son centre).
    const z = zoneAlerte;
    const centre = z ? cercleDeZone(z) : maPosition ? { ...maPosition, rayonKm } : null;
    if (!autourActif || !centre) return [];
    const dedans = <T extends { latitude: number; longitude: number }>(l: T[]) => (z ? l.filter((x) => dansZone(x.latitude, x.longitude, z)) : l);
    const liste: Proche[] = [
      ...(calques.avions ? autourDe(dedans(avionsVisibles), centre, centre.rayonKm) : []).map(
        (a) => ({ genre: "avion" as const, avion: a, distance: a.distance }),
      ),
      ...(calques.bateaux ? autourDe(dedans(bateauxVisibles), centre, centre.rayonKm) : []).map(
        (b) => ({ genre: "bateau" as const, bateau: b, distance: b.distance }),
      ),
      // Les bus, trams et métros ne comptent pas (ils inonderaient les alertes).
      ...(calques.trains ? autourDe(dedans(trainsVisibles.filter((t) => !t.urbain)), centre, centre.rayonKm) : []).map(
        (t) => ({ genre: "train" as const, train: t, distance: t.distance }),
      ),
    ];
    return liste.sort((x, y) => x.distance - y.distance);
  }, [autourActif, maPosition, rayonKm, avionsVisibles, bateauxVisibles, trainsVisibles, calques, zoneAlerte]);

  // 7. Réglages retenus sur l'appareil : les relire au démarrage…
  useEffect(() => {
    setFavoris(new Set(lire<string[]>("vigie-favoris", [])));
    setFiltres(lireFiltres(lire<unknown>("vigie-filtres", null)));
    setTheme(themeChoisi());
    setCalme(lire<HeureCalme | null>("vigie-calme", null));
    setZoneAlerte(lireZone(lire<unknown>("vigie-zone", null)));
    setSpeciauxSeulement(lire("vigie-speciaux-seulement", false));
    setFiltresAlertes(lireFiltres(lire<unknown>("vigie-filtres-alertes", null)));
    setChoixPassages(lireChoixPassages(lire<unknown>("vigie-passages-choix", null), lire<boolean>("vigie-passages", false)));
    setMeteo(lire("vigie-meteo", false));
    setFavorisSeulement(lire("vigie-favoris-seulement", false));
    setVeille(lire("vigie-veille", null));
    // Dans l'appli Android : reprendre la surveillance si elle était active.
    if (dansLAppli()) {
      setAppli(true);
      const enCours = surveillanceEnregistree();
      if (enCours) demarrerSurveillance(enCours, setNoteVeille).then((p) => p && setNoteVeille(p));
    }
    // Les alertes restent allumées d'une visite à l'autre.
    if (lire("vigie-alertes", false)) {
      setAlertes(true);
      // Si la permission est déjà accordée, cela réinstalle juste le service worker.
      if (!dansLAppli() && notificationsPossibles() && Notification.permission === "granted") preparerNotifications();
    }
  }, []);
  /** Ajoute ou retire un favori (et l'enregistre sur l'appareil). */
  const basculerFavori = useCallback((id: string) => {
    setFavoris((actuels) => {
      const suivants = new Set(actuels);
      if (suivants.has(id)) suivants.delete(id); else suivants.add(id);
      ecrire("vigie-favoris", [...suivants]);
      return suivants;
    });
  }, []);

  /** Allume ou éteint les alertes (et demande la permission des notifications). */
  const basculerAlertes = useCallback(async () => {
    if (alertes) {
      setAlertes(false);
      ecrire("vigie-alertes", false);
      setNoteAlertes(null);
      return;
    }
    setAlertes(true);
    ecrire("vigie-alertes", true);
    const autorise = await preparerNotifications();
    setNoteAlertes(
      autorise
        ? "Tu seras prévenu tant que Vigie reste ouvert."
        : notificationsPossibles()
          ? "Notifications refusées : les alertes s'afficheront seulement dans l'appli."
          : "Ton navigateur ne fait pas de notifications : alertes dans l'appli seulement.",
    );
  }, [alertes]);

  /** Les réglages envoyés au serveur pour la veille appli fermée. */
  const reglagesVeille = useCallback(
    (lieu: Point, rayon: number, listeFavoris: Set<string>, seulement: boolean) => ({
      latitude: Number(lieu.latitude.toFixed(4)), // Environ 10 m : inutile d'être plus précis.
      longitude: Number(lieu.longitude.toFixed(4)),
      rayonKm: rayon,
      avions: calques.avions,
      bateaux: calques.bateaux,
      trains: calques.trains,
      favorisSeulement: seulement,
      favoris: [...listeFavoris],
      calme,
      filtres,
      passages,
      choixPassages,
      zone: zoneAlerte,
      filtresAlertes: filtresActifs(filtresAlertes) ? filtresAlertes : null,
      speciauxSeulement,
    }),
    [calques.avions, calques.bateaux, calques.trains, calme, filtres, passages, choixPassages, zoneAlerte, filtresAlertes, speciauxSeulement],
  );

  /** Ferme les panneaux du bas (un seul à la fois : sinon ils se superposaient). */
  const fermerPanneaux = () => {
    setHistoriqueOuvert(false); setFiltresOuvert(false); setParametresOuvert(false); setStatsOuvert(false); setOutil(null);
  };

  /** Change les alertes de passage (depuis ⚙ Paramètres ou 🪐 Espace) et les retient. */
  const changerChoixPassages = useCallback((c: ChoixPassages) => {
    setChoixPassages(c);
    ecrire("vigie-passages-choix", c);
    if (c.objets.length > 0) preparerNotifications().catch(() => {});
  }, []);

  /** Allume la veille autour de ma position actuelle, ou l'arrête. */
  const basculerVeille = useCallback(async () => {
    // Appli Android : on suit la position du téléphone, où qu'il soit.
    if (dansLAppli()) {
      if (veille) {
        await arreterSurveillance();
        setVeille(null);
        ecrire("vigie-veille", null);
        setNoteVeille("Surveillance arrêtée.");
        return;
      }
      setNoteVeille("Activation…");
      const { latitude: _la, longitude: _lo, ...reglagesAppli } = reglagesVeille(maPosition ?? { latitude: 0, longitude: 0 }, rayonKm, favoris, favorisSeulement);
      const probleme = await demarrerSurveillance(reglagesAppli, setNoteVeille).catch(() => "Impossible de lancer la surveillance.");
      if (probleme) return setNoteVeille(probleme);
      const lieu = { latitude: maPosition?.latitude ?? 0, longitude: maPosition?.longitude ?? 0, rayonKm };
      setVeille(lieu);
      ecrire("vigie-veille", lieu);
      setNoteVeille("C'est parti : Vigie te prévient où que tu sois, même fermée. Une notification « Vigie surveille » reste affichée tant que c'est actif.");
      return;
    }
    if (veille) {
      await arreterVeille();
      setVeille(null);
      ecrire("vigie-veille", null);
      setNoteVeille("Veille arrêtée.");
      return;
    }
    // Avec une zone dessinée, pas besoin de ma position : le serveur regarde la zone.
    const lieuVeille = maPosition ?? (zoneAlerte ? cercleDeZone(zoneAlerte) : null);
    if (!lieuVeille) return setNoteVeille("Position inconnue : autorise la localisation.");
    setNoteVeille("Activation…");
    const reglages = reglagesVeille(lieuVeille, rayonKm, favoris, favorisSeulement);
    const probleme = await activerVeille(reglages, setNoteVeille).catch(() => "Impossible d'activer la veille pour l'instant.");
    if (probleme) return setNoteVeille(probleme);
    const lieu = { latitude: reglages.latitude, longitude: reglages.longitude, rayonKm };
    setVeille(lieu);
    ecrire("vigie-veille", lieu);
    setNoteVeille("C'est noté : ce lieu est vérifié toutes les 5 minutes, même appli fermée.");
  }, [veille, maPosition, rayonKm, favoris, favorisSeulement, reglagesVeille, zoneAlerte]);

  // Favoris modifiés pendant une veille : prévenir le serveur (même lieu, même rayon).
  const premiereSynchro = useRef(true);
  useEffect(() => {
    if (premiereSynchro.current) { premiereSynchro.current = false; return; }
    if (!veille) return;
    const reglages = reglagesVeille(veille, veille.rayonKm, favoris, favorisSeulement);
    if (dansLAppli()) {
      const { latitude: _la, longitude: _lo, ...reglagesAppli } = reglages;
      demarrerSurveillance(reglagesAppli).catch(() => {});
      return;
    }
    activerVeille(reglages).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favoris, favorisSeulement, calme, filtres, choixPassages, zoneAlerte, filtresAlertes, speciauxSeulement]);

  // Survols sur la carte, seulement quand le panneau est ouvert.
  useEffect(() => {
    if (!carteChargee) return;
    const journal = outil === "survols" ? (survolsRef.current ?? lireJournal(lire<unknown>(CLE_SURVOLS, []))) : [];
    (carteRef.current?.getSource("survols") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: journal.map((s) => ({
        type: "Feature", geometry: { type: "Point", coordinates: [s[6], s[5]] }, properties: { db: s[4], couleur: couleurBruit(s[4]) },
      })),
    });
  }, [outil, carteChargee]);

  // Carnet Spotter sur la carte.
  useEffect(() => {
    if (!carteChargee) return;
    (carteRef.current?.getSource("spotter") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: observations.filter((o) => o.latitude !== null && o.longitude !== null).map((o) => ({
        type: "Feature", geometry: { type: "Point", coordinates: [o.longitude!, o.latitude!] }, properties: { id: o.id, nom: o.libelle },
      })),
    });
  }, [observations, carteChargee]);
  // Le carnet est lu au démarrage (pour les points), sans ouvrir le panneau.
  useEffect(() => {
    import("@/lib/spotter.ts").then((m) => m.lireObservations()).then(setObservations).catch(() => {});
  }, []);

  // Replay : la photo choisie, dessinée en violet.
  useEffect(() => {
    if (!carteChargee) return;
    const p = photoReplay;
    const point = (genre: string, nom: string, lat: number, lon: number) => ({
      type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [lon, lat] }, properties: { genre, nom },
    });
    (carteRef.current?.getSource("replay") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: p ? [
        ...p.a.map(([, lat, lon, , nom]) => point("avion", nom, lat, lon)),
        ...p.b.map(([, lat, lon, , nom]) => point("bateau", nom, lat, lon)),
        ...p.tr.map(([, lat, lon, , nom]) => point("train", nom, lat, lon)),
      ] : [],
    });
  }, [photoReplay, carteChargee]);

  // Voyant de panne : l'état des sources, toutes les 2 minutes.
  // Au démarrage, si le serveur met plus de 3 s à répondre, c'est qu'il se réveille : on le dit.
  const [reveil, setReveil] = useState(false);
  useEffect(() => {
    const lireEtat = () => fetch("/api/etat", { cache: "no-store" }).then((r) => r.json())
      .then((d: { sources?: { etat: string }[] }) => setPannes((d.sources ?? []).filter((x) => x.etat === "panne").length))
      .catch(() => {});
    const lent = setTimeout(() => setReveil(true), 3000);
    lireEtat().finally(() => { clearTimeout(lent); setReveil(false); });
    const minuteur = setInterval(() => { if (pageVisible()) lireEtat(); }, 120_000);
    // De retour dans l'appli : le voyant est relu tout de suite (sinon il pouvait rester sur un vieil état).
    const auRetour = () => { if (pageVisible()) lireEtat(); };
    document.addEventListener("visibilitychange", auRetour);
    return () => { clearTimeout(lent); clearInterval(minuteur); document.removeEventListener("visibilitychange", auRetour); };
  }, []);

  // Passages de l'ISS, appli ouverte (sans veille : sinon le serveur prévient déjà).
  useEffect(() => {
    if (!passages || !maPosition || veille) return;
    let actif = true;
    let sats: import("@/lib/espace.ts").Satellite[] = [];
    let chargeLe = 0;
    const verifier = async () => {
      const [{ lireSatellites }, { messagePassage, passageAPrevenir, passages: calculer, SATELLITES_PASSAGES }] = await Promise.all([import("@/lib/espace.ts"), import("@/lib/passages.ts")]);
      if (Date.now() - chargeLe > 6 * 3_600_000) {
        const d = await fetch("/api/satellites?groupe=stations").then((r) => r.json()).catch(() => null);
        sats = lireSatellites(d?.elements, "stations").filter((x) => SATELLITES_PASSAGES.has(x.id));
        chargeLe = Date.now();
      }
      if (!actif || dansHeureCalme(calme, new Date())) return;
      const deja = lire<Record<string, number>>("vigie-passages-vus", {});
      for (const p of calculer(sats, maPosition.latitude, maPosition.longitude, Date.now(), 11, 10, 20)) {
        const cle = `${p.id}-${Math.round(p.debut / 600_000)}`;
        if (!passageAPrevenir(p, choixPassages) || deja[cle]) continue;
        deja[cle] = Date.now();
        const m = messagePassage(p, Date.now());
        notifier(m.titre, m.corps, `vigie-passage-${p.id}`);
      }
      // On ne garde que les dernières 24 h.
      ecrire("vigie-passages-vus", Object.fromEntries(Object.entries(deja).filter(([, t]) => Date.now() - t < 86_400_000)));
    };
    verifier().catch(() => {});
    const minuteur = setInterval(() => verifier().catch(() => {}), 60_000);
    return () => { actif = false; clearInterval(minuteur); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choixPassages, veille, maPosition?.latitude, maPosition?.longitude, calme]);

  // 8. Repérer ce qui entre dans le rayon et prévenir.
  useEffect(() => {
    // Alertes coupées ou position inconnue : on repart de zéro la prochaine fois.
    if (!alertes || !autourActif || !(maPosition || zoneAlerte)) {
      dejaSignalesRef.current = null;
      return;
    }
    // Filtres propres aux alertes (compagnie, type d'appareil…), en plus de ceux de la carte.
    const fa = filtresActifs(filtresAlertes) ? filtresAlertes : null;
    const retenus = fa ? proches.filter((p) =>
      p.genre === "avion" ? filtrerAvions([p.avion], fa).length > 0
        : p.genre === "bateau" ? filtrerBateaux([p.bateau], fa).length > 0
          : filtrerTrains([p.train], fa).length > 0) : proches;
    const liste: Proximite[] = retenus.map((p) =>
      p.genre === "avion"
        ? { id: idAvion(p.avion.hex), genre: "avion", libelle: p.avion.indicatif || p.avion.immatriculation || p.avion.hex, distance: p.distance,
          ...(volSpecial(p.avion) ? { special: `${volSpecial(p.avion)!.emoji} ${volSpecial(p.avion)!.nom}` } : {}) }
        : p.genre === "bateau"
          ? { id: idBateau(p.bateau.mmsi), genre: "bateau", libelle: p.bateau.nom ?? String(p.bateau.mmsi), distance: p.distance }
          : { id: idTrain(p.train.id), genre: "train", libelle: p.train.nom, distance: p.distance },
    );
    // Premier passage : on note ce qui est déjà là, sans prévenir
    // (sinon on recevrait une alerte pour chaque avion déjà présent).
    if (dejaSignalesRef.current === null) {
      dejaSignalesRef.current = new Set(liste.map((p) => p.id));
      return;
    }
    const nouveaux = nouveauxArrivants(liste, dejaSignalesRef.current);
    const messages = messagesAlerte(nouveaux, favoris, favorisSeulement, speciauxSeulement);
    // Heure calme : on note les nouveaux arrivants, sans prévenir.
    if (messages.length === 0 || dansHeureCalme(calme)) return;

    for (const m of messages) notifier(m.titre, m.corps, m.favori ? m.titre : "vigie-rayon");
    ajouterHistorique(messages);
    navigator.vibrate?.(messages.some((m) => m.favori) ? [200, 100, 200] : 150);
    const nouveauxBandeaux = messages.map((m) => ({ ...m, cle: Math.random() }));
    setBandeaux((b) => [...b, ...nouveauxBandeaux].slice(-3));
    setTimeout(() => {
      setBandeaux((b) => b.filter((x) => !nouveauxBandeaux.includes(x)));
    }, DUREE_BANDEAU_MS);
  }, [proches, alertes, autourActif, maPosition, favoris, favorisSeulement, calme]);

  // Changer de rayon ne doit pas déclencher d'alertes pour tout ce qui y était déjà.
  useEffect(() => {
    dejaSignalesRef.current = null;
  }, [rayonKm]);

  /** Sélectionner un avion ou un bateau trouvé (recherche ou liste) et le montrer. */
  const montrer = useCallback((r: Resultat, zoomer: boolean) => {
    const point = r.genre === "avion" ? r.avion : r.bateau;
    setReplie(false);
    if (r.genre === "avion") {
      setCalques((c) => ({ ...c, avions: true }));
      setAvions((liste) => [...liste.filter((a) => a.hex !== r.avion.hex), r.avion]);
      setSelection({ genre: "avion", hex: r.avion.hex });
    } else {
      setCalques((c) => ({ ...c, bateaux: true }));
      setBateaux((liste) => [...liste.filter((b) => b.mmsi !== r.bateau.mmsi), r.bateau]);
      setSelection({ genre: "bateau", mmsi: r.bateau.mmsi });
    }
    const centre: [number, number] = [point.longitude, point.latitude];
    if (zoomer) carteRef.current?.flyTo({ center: centre, zoom: 9 });
    else carteRef.current?.easeTo({ center: centre });
  }, []);

  // (objet3d = l'appareil choisi, ou sa dernière position connue s'il manque un instant.)
  const avionChoisi = selection?.genre === "avion" && objet3d && "hex" in objet3d ? objet3d : undefined;
  const bateauChoisi = selection?.genre === "bateau" && objet3d && "mmsi" in objet3d ? objet3d : undefined;
  const gareChoisie = selection?.genre === "gare" ? gares.find((g) => g.uic === selection.uic) : undefined;
  const trainChoisi = selection?.genre === "train" && objet3d && !("hex" in objet3d) && !("mmsi" in objet3d) ? objet3d : undefined;
  const aeroportChoisi = selection?.genre === "aeroport" ? aeroports.find((a) => a.id === selection.id) : undefined;
  const portChoisi = selection?.genre === "port" ? ports.find((p) => p.id === selection.id) : undefined;
  const messages = [erreurs.carte, erreurs.avions, erreurs.bateaux, erreurs.trains].filter(Boolean);

  return (
    <div className={`carte-page${vue === "cockpit" && objet3d ? " en-cockpit" : ""}`}>
      <div ref={conteneur} className="carte" />
      {vue === "cockpit" && objet3d && (
        <Cockpit
          style={styleCockpit(genreObjet(objet3d), "hex" in objet3d ? objet3d.type : null)}
          titre={"hex" in objet3d ? `${objet3d.type ?? "Avion"} ${objet3d.indicatif || ""}`.trim() : "mmsi" in objet3d ? (objet3d.nom ?? "Bateau") : objet3d.nom}
          infos={infosCockpit(objet3d, capObjet)}
          surQuitter={() => setVue(null)}
        />
      )}
      <div className="barre-haut">
        <Recherche surChoix={(r) => montrer(r, true)} />
        <Filtres
          calques={calques}
          surChangement={setCalques}
          autourActif={autourActif}
          surAutour={() => { if (!autourActif) fermerPanneaux(); basculerAutour(); }}
          surFiltresPlus={() => { const o = filtresOuvert; fermerPanneaux(); setFiltresOuvert(!o); }}
          surCiel={() => {
            setCiel(true);
            // Charger les avions autour de moi (dans tous les sens) avant de lever le téléphone.
            if (maPosition) carteRef.current?.jumpTo({ center: [maPosition.longitude, maPosition.latitude], zoom: 8 });
          }}
          surEspace={() => setEspace(true)}
          surOutils={() => { const o = outil; fermerPanneaux(); setOutil(o === "menu" ? null : "menu"); }}
          pannes={pannes}
          meteo={meteo}
          surMeteo={() => setMeteo((m) => { ecrire("vigie-meteo", !m); return !m; })}
          surParametres={() => { const o = parametresOuvert; fermerPanneaux(); setParametresOuvert(!o); }}
          filtresPlusActifs={filtresActifs(filtres)}
        />
        {/* Sous les boutons, dans la même colonne : ces messages ne les cachent jamais. */}
        {reveil && (
          <div className="bandeau-reveil" role="status">⏳ Le serveur gratuit se réveille (jusqu&apos;à 30 secondes)… La carte arrive tout de suite après.</div>
        )}
        {messages.length > 0 && !reveil && (
          <div className="bandeau-erreur" role="alert">
            {messages.map((m) => <p key={m}>{m}</p>)}
          </div>
        )}
      </div>
      {dessinZone && (
        <div className="bandeau-dessin" role="status">
          <span>✏️ Touche la carte pour poser les coins de la zone ({dessinZone.length}/{COINS_MAX})</span>
          <button type="button" className="filtre actif" disabled={dessinZone.length < COINS_MIN} onClick={() => finirZone(true)}>✓ Terminer</button>
          {dessinZone.length > 0 && <button type="button" className="filtre" onClick={() => setDessinZone(dessinZone.slice(0, -1))}>↶ Annuler le dernier</button>}
          <button type="button" className="filtre" onClick={() => finirZone(false)}>✕</button>
        </div>
      )}
      {autourActif && !dessinZone && !selection && !filtresOuvert && !parametresOuvert && !outil && !historiqueOuvert && !statsOuvert && (
        <AutourDeMoi
          zone={zoneAlerte}
          surDessinerZone={() => setDessinZone([])}
          surEffacerZone={() => { setZoneAlerte(null); ecrire("vigie-zone", null); }}
          filtresAlertes={filtresAlertes}
          speciauxSeulement={speciauxSeulement}
          surSpeciauxSeulement={(oui) => { setSpeciauxSeulement(oui); ecrire("vigie-speciaux-seulement", oui); }}
          surFiltresAlertes={(f) => { setFiltresAlertes(f); ecrire("vigie-filtres-alertes", f); }}
          rayonKm={rayonKm}
          surRayon={setRayonKm}
          proches={proches}
          message={zoneAlerte ? null : messageAutour}
          surChoix={(p) => {
            if (p.genre !== "train") return montrer(p, false);
            // Un train de la liste : on l'ouvre et on centre la carte dessus.
            setReplie(false);
            setSelection({ genre: "train", id: p.train.id });
            carteRef.current?.easeTo({ center: [p.train.longitude, p.train.latitude] });
          }}
          surFermer={() => setAutourActif(false)}
          surHistorique={() => { setFiltresOuvert(false); setHistoriqueOuvert(true); }}
          surStats={() => { setFiltresOuvert(false); setHistoriqueOuvert(false); setStatsOuvert(true); }}
          alertes={alertes}
          surAlertes={basculerAlertes}
          favorisSeulement={favorisSeulement}
          surFavorisSeulement={(oui) => { setFavorisSeulement(oui); ecrire("vigie-favoris-seulement", oui); }}
          noteAlertes={noteAlertes}
          veille={veille}
          appli={appli}
          surVeille={basculerVeille}
          noteVeille={noteVeille}
        />
      )}
      {bandeaux.length > 0 && (
        <div className="toasts" role="status" aria-live="polite">
          {bandeaux.map((b) => (
            <button
              key={b.cle}
              type="button"
              className={`toast ${b.favori ? "favori" : ""}`}
              onClick={() => setBandeaux((liste) => liste.filter((x) => x.cle !== b.cle))}
            >
              <strong>{b.titre}</strong>
              <span>{b.corps}</span>
            </button>
          ))}
        </div>
      )}
      {avionChoisi && (
        <FicheAvion
          avion={avionChoisi}
          vol={vol}
          trace={historiqueRef.current.get(avionChoisi.hex)?.points}
          distanceRestanteKm={vol?.infos?.arrivee ? distanceKm(avionChoisi, vol.infos.arrivee) : null}
          surFermer={() => setSelection(null)}
          favori={favoris.has(idAvion(avionChoisi.hex))}
          surFavori={() => basculerFavori(idAvion(avionChoisi.hex))}
          replie={replie}
          surReduire={() => setReplie(true)}
          surDeplier={() => setReplie(false)}
          vue={vue}
          surVue={(v) => { setVue((actuelle) => (actuelle === v ? null : v)); if (vue !== v) setReplie(true); }}
          historique={<HistoriqueTrajets key={avionChoisi.hex} genre="avion" idCarnet={idAvion(avionChoisi.hex)} ports={ports} surVoir={voirTrajetPasse} />}
        />
      )}
      {filtresOuvert && (
        <FiltresPlus
          filtres={filtres}
          surChangement={changerFiltres}
          genres={compterGenres(avions)}
          compagnies={optionsCompletes(Object.keys(NOMS_COMPAGNIES), avions.map((x) => codeCompagnie(x.indicatif)))}
          typesAvions={optionsCompletes(Object.keys(NOMS_TYPES_AVION), avions.map((x) => x.type), debutDe)}
          typesBateaux={optionsCompletes(TYPES_BATEAU, bateaux.map((b) => b.type ?? "Autre"))}
          typesTrains={optionsCompletes(TYPES_TRAIN, trains.filter((t) => !t.urbain).map((t) => t.genre))}
          typesUrbains={optionsCompletes(TYPES_URBAIN, trains.filter((t) => t.urbain).map((t) => t.genre))}
          surFermer={() => setFiltresOuvert(false)}
        />
      )}
      {parametresOuvert && (
        <Parametres
          theme={theme}
          surTheme={(t) => {
            setTheme(t);
            ecrire(CLE_THEME, t);
            // Recharger pour changer aussi le fond de carte.
            window.location.reload();
          }}
          calme={calme}
          surCalme={(c) => { setCalme(c); ecrire("vigie-calme", c); }}
          choixPassages={choixPassages}
          surChoixPassages={changerChoixPassages}
          economie={economie.reglage}
          economieActive={economie.active}
          surEconomie={economie.changer}
          surSources={(l) => setPannes(l.filter((x) => x.etat === "panne").length)}
          surFermer={() => setParametresOuvert(false)}
        />
      )}
      {ciel && (
        <ModeCiel
          moi={maPosition}
          avions={avionsVisibles}
          surChoix={(hex) => { setCiel(false); setSelection({ genre: "avion", hex }); setReplie(false); }}
          surFermer={() => setCiel(false)}
        />
      )}
      {espace && <Espace surFermer={() => setEspace(false)} moi={maPosition} economie={economie.active} choixPassages={choixPassages} surChoixPassages={changerChoixPassages} />}
      {outil === "menu" && (
        <section className="filtres-plus outils" aria-label="Outils">
          <div className="autour-entete">
            <h2>🧰 Outils</h2>
            <button className="fiche-fermer" onClick={() => setOutil(null)} aria-label="Fermer">×</button>
          </div>
          <button type="button" className="outil" onClick={() => setOutil("spotter")}>📒 <span><strong>Carnet Spotter</strong><small>Noter ce que tu as vu, avec photo et lieu</small></span></button>
          <button type="button" className="outil" onClick={() => setOutil("replay")}>⏪ <span><strong>Replay 24 h</strong><small>Rejouer la journée autour d&apos;un lieu choisi</small></span></button>
          <button type="button" className="outil" onClick={() => {
            setOutil("classement");
            // Aéroports et ports : chargés à la demande s'ils ne le sont pas encore.
            if (!lieuxDemandesRef.current) {
              lieuxDemandesRef.current = true;
              chargerJSON("/donnees/aeroports.json").then((d) => setAeroports(convertirAeroports(d))).catch(() => { lieuxDemandesRef.current = false; });
              chargerJSON("/donnees/ports.json").then((d) => setPorts(convertirPorts(d))).catch(() => { lieuxDemandesRef.current = false; });
            }
          }}>🏆 <span><strong>Les plus chargés</strong><small>Aéroports et ports les plus actifs dans la zone</small></span></button>
          <button type="button" className="outil" onClick={() => setOutil("survols")}>🔊 <span><strong>Survols et bruit</strong><small>Avions passés bas près de chez toi, heures les plus chargées</small></span></button>
        </section>
      )}
      {outil === "spotter" && (
        <Spotter
          courant={objetCourant}
          moi={maPosition}
          surChangement={setObservations}
          surVoir={(o) => { setOutil(null); carteRef.current?.flyTo({ center: [o.longitude!, o.latitude!], zoom: 13 }); }}
          surFermer={() => setOutil(null)}
        />
      )}
      {outil === "replay" && (
        <Replay
          lieuVeille={veille && !dansLAppli() ? veille : null}
          centreCarte={() => { const c = carteRef.current?.getCenter(); return c ? { latitude: c.lat, longitude: c.lng } : null; }}
          surInstantane={(p) => {
            setPhotoReplay(p);
            // Première photo : centrer la carte sur le lieu de veille.
            if (p && !photoReplay && (p.a[0] || p.b[0])) {
              const [, lat, lon] = p.a[0] ?? p.b[0];
              carteRef.current?.jumpTo({ center: [lon, lat], zoom: Math.max(carteRef.current.getZoom(), 9) });
            }
          }}
          surFermer={() => setOutil(null)}
        />
      )}
      {outil === "classement" && (
        <Classement
          aeroports={aeroportsDansVue(aeroports)}
          ports={aeroportsDansVue(ports)}
          avions={avionsVisibles}
          bateaux={bateauxVisibles}
          surAeroport={(a) => { setOutil(null); setSelection({ genre: "aeroport", id: a.id }); setReplie(false); carteRef.current?.flyTo({ center: [a.longitude, a.latitude], zoom: 11 }); }}
          surPort={(p) => { setOutil(null); setSelection({ genre: "port", id: p.id }); setReplie(false); carteRef.current?.flyTo({ center: [p.longitude, p.latitude], zoom: 12 }); }}
          surFermer={() => setOutil(null)}
        />
      )}
      {outil === "survols" && (
        <Survols
          positionConnue={maPosition !== null}
          surVoir={(lat, lon) => carteRef.current?.flyTo({ center: [lon, lat], zoom: 12 })}
          surFermer={() => setOutil(null)}
        />
      )}
      {statsOuvert && <Statistiques surFermer={() => setStatsOuvert(false)} position={maPosition} />}
      {historiqueOuvert && <HistoriqueAlertes surFermer={() => setHistoriqueOuvert(false)} />}
      {bateauChoisi && (
        <FicheBateau
          bateau={bateauChoisi}
          infos={navire?.infos ?? null}
          surFermer={() => setSelection(null)}
          favori={favoris.has(idBateau(bateauChoisi.mmsi))}
          surFavori={() => basculerFavori(idBateau(bateauChoisi.mmsi))}
          replie={replie}
          surReduire={() => setReplie(true)}
          surDeplier={() => setReplie(false)}
          vue={vue}
          surVue={(v) => { setVue((actuelle) => (actuelle === v ? null : v)); if (vue !== v) setReplie(true); }}
          historique={<HistoriqueTrajets key={bateauChoisi.mmsi} genre="bateau" idCarnet={idBateau(bateauChoisi.mmsi)} mmsi={bateauChoisi.mmsi} ports={ports} surVoir={voirTrajetPasse} />}
        />
      )}
      {trainChoisi && (
        <FicheTrain
          train={trainChoisi}
          details={detailsTrain}
          surFermer={() => setSelection(null)}
          replie={replie}
          surReduire={() => setReplie(true)}
          surDeplier={() => setReplie(false)}
          vue={vue}
          surVue={(v) => { setVue((actuelle) => (actuelle === v ? null : v)); if (vue !== v) setReplie(true); }}
          historique={<HistoriqueTrajets key={trainChoisi.id} genre="train" idCarnet={idTrain(trainChoisi.id)} ports={ports} surVoir={voirTrajetPasse} />}
        />
      )}
      {aeroportChoisi && (
        <FicheAeroport
          aeroport={aeroportChoisi}
          avions={avions}
          aeroports={aeroports}
          surAeroport={(a) => { setSelection({ genre: "aeroport", id: a.id }); setReplie(false); carteRef.current?.flyTo({ center: [a.longitude, a.latitude], zoom: 11 }); }}
          surAvion={(hex) => { setSelection({ genre: "avion", hex }); setReplie(false); }}
          surFermer={() => setSelection(null)}
          replie={replie}
          surReduire={() => setReplie(true)}
          surDeplier={() => setReplie(false)}
        />
      )}
      {portChoisi && (
        <FichePort
          port={portChoisi}
          bateaux={bateaux}
          surBateau={(mmsi) => { setSelection({ genre: "bateau", mmsi }); setReplie(false); }}
          surFermer={() => setSelection(null)}
          replie={replie}
          surReduire={() => setReplie(true)}
          surDeplier={() => setReplie(false)}
        />
      )}
      {gareChoisie && (
        <FicheGare
          gare={gareChoisie}
          surFermer={() => setSelection(null)}
          replie={replie}
          surReduire={() => setReplie(true)}
          surDeplier={() => setReplie(false)}
        />
      )}
    </div>
  );
}
