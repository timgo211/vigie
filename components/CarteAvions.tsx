"use client";
// La carte principale : fond OpenFreeMap + un point par avion.
// "use client" signifie que ce composant s'exécute dans le navigateur
// (la carte a besoin de la fenêtre, de la géolocalisation, etc.).

import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as CarteMapLibre, GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Avion } from "@/lib/avions.ts";
import FicheAvion from "./FicheAvion";
import RechercheVol from "./RechercheVol";

/** Toutes les combien de millisecondes on recharge les avions. */
const INTERVALLE_MS = 5_000;
/** Centre de la France, utilisé si la géolocalisation est refusée. */
const CENTRE_FRANCE: [number, number] = [2.5, 46.6];
const STYLE_CARTE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";

/** Transforme la liste d'avions au format GeoJSON attendu par MapLibre. */
function versGeoJSON(avions: Avion[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: avions.map((a) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [a.longitude, a.latitude] },
      properties: { hex: a.hex, indicatif: a.indicatif, cap: a.cap ?? 0 },
    })),
  };
}

/** Distance en milles nautiques entre le centre de la carte et son coin. */
function rayonVisibleNM(carte: CarteMapLibre): number {
  const centre = carte.getCenter();
  const coin = carte.getBounds().getNorthEast();
  const metres = centre.distanceTo(coin);
  return Math.max(10, Math.min(250, Math.ceil(metres / 1852)));
}

export default function CarteAvions() {
  const conteneur = useRef<HTMLDivElement>(null);
  const carteRef = useRef<CarteMapLibre | null>(null);
  const [avions, setAvions] = useState<Avion[]>([]);
  const [selection, setSelection] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [carteChargee, setCarteChargee] = useState(false);

  // 1. Créer la carte une seule fois, au premier affichage.
  useEffect(() => {
    let annule = false;

    (async () => {
      // On charge MapLibre seulement dans le navigateur.
      const maplibregl = (await import("maplibre-gl")).default;
      if (annule || !conteneur.current) return;

      const carte = new maplibregl.Map({
        container: conteneur.current,
        style: STYLE_CARTE,
        center: CENTRE_FRANCE,
        zoom: 5,
        attributionControl: false,
      });
      carteRef.current = carte;

      // Attribution toujours visible (exigée par la licence ODbL d'adsb.lol).
      // Celle d'OpenStreetMap et d'OpenFreeMap est ajoutée par le style.
      carte.addControl(
        new maplibregl.AttributionControl({
          compact: false,
          customAttribution: "Source : adsb.lol, licence ODbL 1.0",
        }),
      );
      carte.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");

      // Se centrer sur l'utilisateur s'il l'accepte.
      navigator.geolocation?.getCurrentPosition(
        (pos) => carte.jumpTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 9 }),
        () => {}, // Refus : on reste sur la France.
        { timeout: 10_000 },
      );

      // Si le fond de carte ne se charge pas, le dire au lieu d'afficher un écran vide.
      carte.on("error", (e) => {
        console.error("Erreur de la carte :", e.error);
        if (!carte.isStyleLoaded()) setErreur("Le fond de carte ne se charge pas. Vérifie ta connexion.");
      });

      carte.on("load", async () => {
        // Charger l'icône d'avion.
        const image = new Image(32, 32);
        image.src = "/avion.svg";
        await image.decode();
        if (!carte.hasImage("avion")) carte.addImage("avion", image);

        // Source de données vide pour l'instant ; on la remplit à chaque rafraîchissement.
        carte.addSource("avions", { type: "geojson", data: versGeoJSON([]) });
        carte.addLayer({
          id: "avions",
          type: "symbol",
          source: "avions",
          layout: {
            "icon-image": "avion",
            "icon-size": 0.8,
            "icon-rotate": ["get", "cap"], // Orienter l'avion selon son cap.
            "icon-rotation-alignment": "map",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "text-field": ["step", ["zoom"], "", 8, ["get", "indicatif"]],
            "text-font": ["Noto Sans Regular"],
            "text-size": 11,
            "text-offset": [0, 1.4],
            "text-optional": true,
          },
          paint: { "text-color": "#1f2937", "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
        });

        // Clic sur un avion : ouvrir sa fiche.
        carte.on("click", "avions", (e) => {
          const hex = e.features?.[0]?.properties?.hex;
          if (typeof hex === "string") setSelection(hex);
        });
        carte.on("mouseenter", "avions", () => (carte.getCanvas().style.cursor = "pointer"));
        carte.on("mouseleave", "avions", () => (carte.getCanvas().style.cursor = ""));

        setCarteChargee(true);
      });
    })();

    return () => {
      annule = true;
      carteRef.current?.remove();
      carteRef.current = null;
    };
  }, []);

  // 2. Recharger les avions autour du centre de la carte, toutes les 5 secondes.
  useEffect(() => {
    if (!carteChargee) return;
    let minuteur: ReturnType<typeof setTimeout>;
    let actif = true;

    async function rafraichir() {
      const carte = carteRef.current;
      // On ne recharge pas quand l'onglet est caché, pour économiser les requêtes.
      if (carte && !document.hidden) {
        const { lat, lng } = carte.getCenter();
        const dist = rayonVisibleNM(carte);
        try {
          const reponse = await fetch(`/api/aircraft?lat=${lat}&lon=${lng}&dist=${dist}`);
          const donnees = await reponse.json();
          if (!reponse.ok) throw new Error(donnees.erreur);
          if (!actif) return;
          setAvions(donnees.avions);
          setErreur(null);
        } catch (e) {
          if (actif) {
            setErreur(e instanceof Error && e.message ? e.message : "Impossible de charger les avions.");
          }
        }
      }
      if (actif) minuteur = setTimeout(rafraichir, INTERVALLE_MS);
    }

    rafraichir();
    return () => {
      actif = false;
      clearTimeout(minuteur);
    };
  }, [carteChargee]);

  // 3. Mettre à jour les points sur la carte (sans la recréer : pas de clignotement).
  useEffect(() => {
    const source = carteRef.current?.getSource("avions") as GeoJSONSource | undefined;
    source?.setData(versGeoJSON(avions));
  }, [avions]);

  // 4. Agrandir l'avion sélectionné.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    carte.setLayoutProperty("avions", "icon-size", [
      "case", ["==", ["get", "hex"], selection ?? ""], 1.2, 0.8,
    ]);
  }, [selection, carteChargee]);

  // Quand la recherche trouve un avion : l'ajouter, le sélectionner et y aller.
  const surAvionTrouve = useCallback((avion: Avion) => {
    setAvions((liste) => [...liste.filter((a) => a.hex !== avion.hex), avion]);
    setSelection(avion.hex);
    carteRef.current?.flyTo({ center: [avion.longitude, avion.latitude], zoom: 9 });
  }, []);

  const avionSelectionne = avions.find((a) => a.hex === selection) ?? null;

  return (
    <div className="carte-page">
      <div ref={conteneur} className="carte" />
      <RechercheVol surAvionTrouve={surAvionTrouve} />
      {erreur && <div className="bandeau-erreur" role="alert">{erreur}</div>}
      {avionSelectionne && (
        <FicheAvion avion={avionSelectionne} surFermer={() => setSelection(null)} />
      )}
    </div>
  );
}
