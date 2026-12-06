"use client";
// La carte principale : fond OpenFreeMap + un calque avions + un calque bateaux.
// "use client" signifie que ce composant s'exécute dans le navigateur
// (la carte a besoin de la fenêtre, de la géolocalisation, etc.).

import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as CarteMapLibre, GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Avion } from "@/lib/avions.ts";
import type { Bateau } from "@/lib/bateaux.ts";
import FicheAvion from "./FicheAvion";
import FicheBateau from "./FicheBateau";
import Filtres, { type Calques } from "./Filtres";
import RechercheVol from "./RechercheVol";

/** Toutes les combien de millisecondes on recharge les données. */
const INTERVALLE_MS = 5_000;
/** Centre de la France, utilisé si la géolocalisation est refusée. */
const CENTRE_FRANCE: [number, number] = [2.5, 46.6];
const STYLE_CARTE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "https://tiles.openfreemap.org/styles/liberty";

/** Ce que l'utilisateur a sélectionné en cliquant. */
type Selection = { genre: "avion"; hex: string } | { genre: "bateau"; mmsi: number } | null;

/** Liste d'avions → GeoJSON (le format qu'attend MapLibre). */
function avionsVersGeoJSON(avions: Avion[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: avions.map((a) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [a.longitude, a.latitude] },
      properties: { hex: a.hex, indicatif: a.indicatif, cap: a.cap ?? 0 },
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
async function chargerJSON(adresse: string) {
  const reponse = await fetch(adresse);
  const donnees = await reponse.json();
  if (!reponse.ok) throw new Error(donnees.erreur || "Erreur de chargement.");
  return donnees;
}

/** Charge une image (SVG) et l'ajoute à la carte sous un nom donné. */
async function ajouterIcone(carte: CarteMapLibre, nom: string, adresse: string) {
  const image = new Image(32, 32);
  image.src = adresse;
  await image.decode();
  if (!carte.hasImage(nom)) carte.addImage(nom, image);
}

export default function Carte() {
  const conteneur = useRef<HTMLDivElement>(null);
  const carteRef = useRef<CarteMapLibre | null>(null);
  const [avions, setAvions] = useState<Avion[]>([]);
  const [bateaux, setBateaux] = useState<Bateau[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [calques, setCalques] = useState<Calques>({ avions: true, bateaux: true });
  const [erreurs, setErreurs] = useState<{ carte?: string; avions?: string; bateaux?: string }>({});
  const [carteChargee, setCarteChargee] = useState(false);
  // Copie des calques lisible depuis la boucle de rafraîchissement.
  const calquesRef = useRef(calques);
  calquesRef.current = calques;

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

      // Attributions toujours visibles (exigées par les licences des sources).
      // Celle d'OpenStreetMap et d'OpenFreeMap est ajoutée par le style.
      carte.addControl(
        new maplibregl.AttributionControl({
          compact: false,
          customAttribution: ["Avions : adsb.lol, licence ODbL 1.0", "Bateaux : AISStream"],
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
        if (!carte.isStyleLoaded()) {
          setErreurs((x) => ({ ...x, carte: "Le fond de carte ne se charge pas. Vérifie ta connexion." }));
        }
      });

      carte.on("load", async () => {
        await ajouterIcone(carte, "avion", "/avion.svg");
        await ajouterIcone(carte, "bateau", "/bateau.svg");

        // Le style commun du texte affiché sous chaque icône (à partir du zoom 8).
        const texte = (champ: string) => ({
          "text-field": ["step", ["zoom"], "", 8, ["get", champ]],
          "text-font": ["Noto Sans Regular"],
          "text-size": 11,
          "text-offset": [0, 1.4],
          "text-optional": true,
        });
        const peintureTexte = { "text-color": "#1f2937", "text-halo-color": "#ffffff", "text-halo-width": 1.5 };

        // Calque bateaux en premier, pour que les avions passent au-dessus.
        carte.addSource("bateaux", { type: "geojson", data: bateauxVersGeoJSON([]) });
        carte.addLayer({
          id: "bateaux",
          type: "symbol",
          source: "bateaux",
          layout: {
            "icon-image": "bateau",
            "icon-size": 0.7,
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
            "icon-image": "avion",
            "icon-size": 0.8,
            "icon-rotate": ["get", "cap"], // Orienter l'avion selon son cap.
            "icon-rotation-alignment": "map",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            ...texte("indicatif"),
          } as never,
          paint: peintureTexte,
        });

        // Clic sur un avion ou un bateau : ouvrir sa fiche.
        carte.on("click", "avions", (e) => {
          const hex = e.features?.[0]?.properties?.hex;
          if (typeof hex === "string") setSelection({ genre: "avion", hex });
        });
        carte.on("click", "bateaux", (e) => {
          // Si un avion est aussi sous le doigt, l'avion a la priorité.
          if (carte.queryRenderedFeatures(e.point, { layers: ["avions"] }).length) return;
          const mmsi = Number(e.features?.[0]?.properties?.mmsi);
          if (mmsi) setSelection({ genre: "bateau", mmsi });
        });
        for (const calque of ["avions", "bateaux"]) {
          carte.on("mouseenter", calque, () => (carte.getCanvas().style.cursor = "pointer"));
          carte.on("mouseleave", calque, () => (carte.getCanvas().style.cursor = ""));
        }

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
        chargerJSON(`/api/aircraft?lat=${lat}&lon=${lng}&dist=${rayonVisibleNM(carte)}`)
          .then((d) => { setAvions(d.avions); setErreurs((x) => ({ ...x, avions: undefined })); })
          .catch((e) => setErreurs((x) => ({ ...x, avions: e.message }))),
      );
    }
    if (actifs.bateaux) {
      taches.push(
        chargerJSON(`/api/vessels?${zoneVisible(carte)}`)
          .then((d) => { setBateaux(d.bateaux); setErreurs((x) => ({ ...x, bateaux: undefined })); })
          .catch((e) => setErreurs((x) => ({ ...x, bateaux: e.message }))),
      );
    }
    await Promise.all(taches);
  }, []);

  useEffect(() => {
    if (!carteChargee) return;
    let minuteur: ReturnType<typeof setTimeout>;
    let actif = true;
    const boucle = async () => {
      await rafraichir();
      if (actif) minuteur = setTimeout(boucle, INTERVALLE_MS);
    };
    boucle();
    return () => {
      actif = false;
      clearTimeout(minuteur);
    };
  }, [carteChargee, rafraichir]);

  // 3. Mettre à jour les points sur la carte (sans la recréer : pas de clignotement).
  useEffect(() => {
    (carteRef.current?.getSource("avions") as GeoJSONSource | undefined)?.setData(avionsVersGeoJSON(avions));
  }, [avions, carteChargee]);
  useEffect(() => {
    (carteRef.current?.getSource("bateaux") as GeoJSONSource | undefined)?.setData(bateauxVersGeoJSON(bateaux));
  }, [bateaux, carteChargee]);

  // 4. Agrandir l'élément sélectionné.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    const hex = selection?.genre === "avion" ? selection.hex : "";
    const mmsi = selection?.genre === "bateau" ? selection.mmsi : -1;
    carte.setLayoutProperty("avions", "icon-size", ["case", ["==", ["get", "hex"], hex], 1.2, 0.8]);
    carte.setLayoutProperty("bateaux", "icon-size", ["case", ["==", ["get", "mmsi"], mmsi], 1.1, 0.7]);
  }, [selection, carteChargee]);

  // 5. Afficher ou cacher chaque calque selon les filtres.
  useEffect(() => {
    const carte = carteRef.current;
    if (!carteChargee || !carte) return;
    carte.setLayoutProperty("avions", "visibility", calques.avions ? "visible" : "none");
    carte.setLayoutProperty("bateaux", "visibility", calques.bateaux ? "visible" : "none");
    // On efface l'erreur et la fiche d'un calque qu'on vient de cacher.
    setErreurs((x) => ({
      ...x,
      avions: calques.avions ? x.avions : undefined,
      bateaux: calques.bateaux ? x.bateaux : undefined,
    }));
    setSelection((s) => (s && !calques[s.genre === "avion" ? "avions" : "bateaux"] ? null : s));
    // Recharger tout de suite le calque qu'on vient d'activer.
    rafraichir();
  }, [calques, carteChargee, rafraichir]);

  // Quand la recherche trouve un avion : l'ajouter, le sélectionner et y aller.
  const surAvionTrouve = useCallback((avion: Avion) => {
    setCalques((c) => ({ ...c, avions: true }));
    setAvions((liste) => [...liste.filter((a) => a.hex !== avion.hex), avion]);
    setSelection({ genre: "avion", hex: avion.hex });
    carteRef.current?.flyTo({ center: [avion.longitude, avion.latitude], zoom: 9 });
  }, []);

  const avionChoisi = selection?.genre === "avion" ? avions.find((a) => a.hex === selection.hex) : undefined;
  const bateauChoisi = selection?.genre === "bateau" ? bateaux.find((b) => b.mmsi === selection.mmsi) : undefined;
  const messages = [erreurs.carte, erreurs.avions, erreurs.bateaux].filter(Boolean);

  return (
    <div className="carte-page">
      <div ref={conteneur} className="carte" />
      <div className="barre-haut">
        <RechercheVol surAvionTrouve={surAvionTrouve} />
        <Filtres calques={calques} surChangement={setCalques} />
      </div>
      {messages.length > 0 && (
        <div className="bandeau-erreur" role="alert">
          {messages.map((m) => <p key={m}>{m}</p>)}
        </div>
      )}
      {avionChoisi && <FicheAvion avion={avionChoisi} surFermer={() => setSelection(null)} />}
      {bateauChoisi && <FicheBateau bateau={bateauChoisi} surFermer={() => setSelection(null)} />}
    </div>
  );
}
