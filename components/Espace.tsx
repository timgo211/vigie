"use client";
// La vue « Espace » : la Terre entière en 3D, éclairée par le Soleil à sa vraie
// place (jour et nuit réels), la Lune et les planètes dans leur vraie direction,
// les satellites en direct (ISS, stations, les plus brillants, GPS/Galileo) et les
// prochains lancements de fusées.
//
// Les distances sont raccourcies pour tout voir d'un coup (la Lune est en réalité
// à 60 rayons terrestres, les planètes bien plus loin) : les DIRECTIONS sont vraies.
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  astres, compteARebours, lireSatellites, orbite, phaseLune, pointTerre, positionSatellite, rotationTerre,
  type Lancement, type PositionSatellite, type Satellite,
  LISTE_CONSTELLATIONS, LISTE_PAYS_SAT, LISTE_TYPES_OBJET, FAMILLES_FUSEES, AGENCES_LANCEMENT, LISTE_PAYS_LANCEMENT, LISTE_MISSIONS,
} from "@/lib/espace.ts";
import { debutDe, optionsCompletes } from "@/lib/filtres.ts";
import { passages as calculerPassages, SATELLITES_PASSAGES, type Passage } from "@/lib/passages.ts";
import { HAUTEUR_PROCHE, OBJETS_PASSAGES, type ChoixPassages } from "@/lib/choix-passages.ts";
import { imagesParSeconde, pageVisible } from "@/lib/economie.ts";
import { aRecharger, geometrieMorceau, morceauPour, sousLaCamera, textureMorceau, type Morceau } from "@/lib/terre-hd.ts";
import { imageSatellite, MAQUETTES, placerMaquette, taillePoints } from "@/lib/maquettes-espace.ts";
import { activite, auroreIci, latitudeAurore, type MeteoEspace } from "@/lib/meteo-espace.ts";

type Props = {
  surFermer: () => void;
  /** Ma position (pour les passages et les aurores chez moi). */
  moi?: { latitude: number; longitude: number } | null;
  /** Alertes de passage (ISS, Hubble, Tiangong), partagées avec ⚙ Paramètres. */
  choixPassages?: ChoixPassages;
  surChoixPassages?: (c: ChoixPassages) => void;
  /** Mode économie de batterie : moins d'images par seconde, image moins fine. */
  economie?: boolean;
};

/** Distance d'affichage de la Lune et des planètes (en rayons terrestres). */
const DISTANCE_LUNE = 22;
const DISTANCE_PLANETES = 160;

const GROUPES = [
  { id: "stations", nom: "Stations", couleur: "#f472b6" },
  { id: "visual", nom: "Les plus visibles", couleur: "#facc15" },
  { id: "gnss", nom: "GPS, Galileo…", couleur: "#38bdf8" },
  { id: "weather", nom: "Météo", couleur: "#34d399" },
  { id: "resource", nom: "Observation de la Terre", couleur: "#fb923c" },
  { id: "science", nom: "Science", couleur: "#a78bfa" },
  { id: "geo", nom: "Géostationnaires", couleur: "#94a3b8" },
  { id: "starlink", nom: "Starlink (9 000)", couleur: "#e5e7eb" },
  { id: "oneweb", nom: "OneWeb", couleur: "#f87171" },
] as const;

/** Filtres choisis (vide = tous). */
type FiltresSat = { pays: string; type: string; constellation: string };
type FiltresLancement = { fusee: string; agence: string; pays: string; mission: string };

/** Les valeurs distinctes d'un champ, triées, avec leur nombre. */
/** Toutes les options d'un menu (liste fixe + ce qui est chargé), avec le nombre de chacune (0 compris). */
function valeurs<T>(liste: T[], champ: (x: T) => string | null | undefined, fixes: readonly string[] = [], regrouper = false): [string, number][] {
  return optionsCompletes(fixes, liste.map(champ), regrouper ? debutDe : undefined);
}

/** Une liste déroulante « Tous / valeur (nombre) ». */
function Choix({ libelle, valeur, options, surChoix }: { libelle: string; valeur: string; options: [string, number][]; surChoix: (v: string) => void }) {
  const total = options.reduce((s, [, n]) => s + n, 0);
  return (
    <label className="espace-choix">
      <span>{libelle}</span>
      <select value={valeur} onChange={(e) => surChoix(e.target.value)}>
        <option value="">Tous ({total})</option>
        {(valeur && !options.some(([v]) => v === valeur) ? [[valeur, 0] as [string, number], ...options] : options).map(([v, n]) => <option key={v} value={v}>{v} ({n})</option>)}
      </select>
    </label>
  );
}

/**
 * L'image de la Terre : les tuiles satellite EOxCloudless (zoom 2, 4 × 4 tuiles),
 * remises en projection « latitude-longitude » pour envelopper la sphère.
 */
async function textureTerre(): Promise<THREE.Texture | null> {
  const z = 2, n = 4, taille = 256;
  const merc = document.createElement("canvas");
  merc.width = merc.height = n * taille;
  const ctx = merc.getContext("2d");
  if (!ctx) return null;
  const tuiles: Promise<void>[] = [];
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    tuiles.push(new Promise((ok, ko) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => { ctx.drawImage(img, x * taille, y * taille); ok(); };
      img.onerror = () => ko(new Error("tuile"));
      img.src = `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/${z}/${y}/${x}.jpg`;
    }));
  }
  try { await Promise.all(tuiles); } catch { return null; }
  // Mercator → équirectangulaire, ligne par ligne.
  const sortie = document.createElement("canvas");
  sortie.width = n * taille;
  sortie.height = (n * taille) / 2;
  const s = sortie.getContext("2d")!;
  s.fillStyle = "#e5e7eb"; // pôles (au-delà de 85°) : banquise
  s.fillRect(0, 0, sortie.width, sortie.height);
  for (let ligne = 0; ligne < sortie.height; ligne++) {
    const lat = 90 - ((ligne + 0.5) / sortie.height) * 180;
    if (Math.abs(lat) > 85) continue;
    const phi = (lat * Math.PI) / 180;
    const yMerc = (0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI)) * merc.height;
    s.drawImage(merc, 0, Math.floor(yMerc), merc.width, 1, 0, ligne, sortie.width, 1);
  }
  const t = new THREE.CanvasTexture(sortie);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Le satellite passe-t-il les filtres (groupe coché, pays, type) ? */
function garderSatellite(s: Satellite, groupes: Record<string, boolean>, f: FiltresSat): boolean {
  return !!groupes[s.groupe] && (!f.pays || s.pays === f.pays) && (!f.type || s.typeObjet === f.type)
    && (!f.constellation || s.constellation === f.constellation);
}

/** Une étiquette HTML qui suit un point 3D. */
type Etiquette = { el: HTMLDivElement; objet: THREE.Object3D; decalage?: THREE.Vector3 };

export default function Espace({ surFermer, moi = null, choixPassages, surChoixPassages, economie = false }: Props) {
  const economieRef = useRef(economie);
  economieRef.current = economie;
  const conteneur = useRef<HTMLDivElement>(null);
  const calqueEtiquettes = useRef<HTMLDivElement>(null);
  const [groupes, setGroupes] = useState<Record<string, boolean>>({ stations: true, visual: true, gnss: false });
  const groupesRef = useRef(groupes);
  groupesRef.current = groupes;
  const [satellites, setSatellites] = useState<Satellite[]>([]);
  const satellitesRef = useRef<Satellite[]>([]);
  satellitesRef.current = satellites;
  const [choisi, setChoisi] = useState<{ sat: Satellite; pos: PositionSatellite } | null>(null);
  const choisiRef = useRef<Satellite | null>(null);
  const [lancements, setLancements] = useState<Lancement[] | null>(null);
  const [panneau, setPanneau] = useState<"lancements" | "infos" | "filtres" | "meteo" | "passages" | null>(null);
  const [meteo, setMeteo] = useState<MeteoEspace | null>(null);
  const [stations, setStations] = useState<Satellite[]>([]);
  const [filtresSat, setFiltresSat] = useState<FiltresSat>({ pays: "", type: "", constellation: "" });
  const filtresSatRef = useRef(filtresSat);
  filtresSatRef.current = filtresSat;
  const [filtresLanc, setFiltresLanc] = useState<FiltresLancement>({ fusee: "", agence: "", pays: "", mission: "" });
  const [lune, setLune] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);

  // Charger les satellites des groupes cochés.
  useEffect(() => {
    let actif = true;
    Promise.all(
      GROUPES.filter((g) => groupes[g.id]).map((g) =>
        fetch(`/api/satellites?groupe=${g.id}`)
          .then((r) => r.json())
          .then((d: { elements?: unknown }) => lireSatellites(d.elements, g.id))
          .catch(() => [] as Satellite[]),
      ),
    ).then((listes) => {
      if (!actif) return;
      // Un même satellite peut être dans deux groupes : on le garde une fois.
      const vus = new Set<number>();
      setSatellites(listes.flat().filter((s) => (vus.has(s.id) ? false : (vus.add(s.id), true))));
      if (listes.every((l) => l.length === 0) && Object.values(groupes).some(Boolean)) setErreur("Satellites indisponibles pour l'instant.");
      else setErreur(null);
    });
    return () => { actif = false; };
  }, [groupes]);

  // Les prochains lancements (rechargés toutes les 10 minutes).
  useEffect(() => {
    let actif = true;
    const charger = () => fetch("/api/lancements").then((r) => r.json())
      .then((d: { lancements?: Lancement[] }) => { if (actif) setLancements(d.lancements ?? []); })
      .catch(() => { if (actif) setLancements([]); });
    charger();
    const minuteur = setInterval(() => { if (pageVisible()) charger(); }, 10 * 60_000);
    return () => { actif = false; clearInterval(minuteur); };
  }, []);

  // Météo de l'espace (Kp, aurores), rechargée toutes les 10 minutes.
  useEffect(() => {
    let actif = true;
    const charger = () => fetch("/api/meteo-espace").then((r) => r.json())
      .then((d: MeteoEspace & { erreur?: string }) => { if (actif && !d.erreur) setMeteo(d); })
      .catch(() => {});
    charger();
    const minuteur = setInterval(() => { if (pageVisible()) charger(); }, 10 * 60_000);
    return () => { actif = false; clearInterval(minuteur); };
  }, []);

  // Les stations (ISS, Tiangong, Hubble) pour les passages, même si leur groupe est décoché.
  useEffect(() => {
    fetch("/api/satellites?groupe=stations").then((r) => r.json())
      .then((d: { elements?: unknown }) => setStations(lireSatellites(d.elements, "stations").filter((x) => SATELLITES_PASSAGES.has(x.id))))
      .catch(() => {});
  }, []);

  // La scène 3D.
  useEffect(() => {
    const boite = conteneur.current, calque = calqueEtiquettes.current;
    if (!boite || !calque) return;
    const rendu = new THREE.WebGLRenderer({ antialias: true });
    // Finesse de l'image : 2 au plus (1 en économie de batterie, 4 fois moins de pixels à calculer).
    const finesse = () => Math.min(window.devicePixelRatio, economieRef.current ? 1 : 2);
    rendu.setPixelRatio(finesse());
    rendu.setSize(boite.clientWidth, boite.clientHeight);
    boite.appendChild(rendu.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#02030a");
    const camera = new THREE.PerspectiveCamera(45, boite.clientWidth / boite.clientHeight, 0.01, 2000);
    // Recul de départ : la Terre occupe environ la moitié de la largeur de l'écran (téléphone en portrait compris).
    const tanDemiLargeur = Math.tan(THREE.MathUtils.degToRad(22.5)) * Math.min(1, camera.aspect);
    const recul = Math.max(4.2, 1 / (0.5 * tanDemiLargeur));
    camera.position.set(0, recul * 0.28, recul);
    const controles = new OrbitControls(camera, rendu.domElement);
    controles.enableDamping = true;
    controles.minDistance = 1.25;
    controles.maxDistance = 220;
    controles.enablePan = false;
    // Économie de batterie : on ne redessine que si quelque chose a changé
    // (doigt sur l'écran, satellites ou astres déplacés), au lieu de 60 fois par seconde.
    let aRedessiner = true;
    controles.addEventListener("change", () => { aRedessiner = true; });

    // Étoiles (décor).
    const etoiles = new THREE.BufferGeometry();
    const pts: number[] = [];
    for (let i = 0; i < 2500; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 900;
      pts.push(r * Math.sqrt(1 - u * u) * Math.cos(a), r * u, r * Math.sqrt(1 - u * u) * Math.sin(a));
    }
    etoiles.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(etoiles, new THREE.PointsMaterial({ color: "#cbd5e1", size: 1.2, sizeAttenuation: false })));

    // Lumière : le Soleil (direction réelle) et un peu de lumière ambiante pour la nuit.
    const soleil = new THREE.DirectionalLight("#ffffff", 2.6);
    scene.add(soleil, new THREE.AmbientLight("#475569", 0.55));

    // La Terre : elle tourne sur elle-même (temps sidéral) dans le repère des étoiles.
    const terre = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 64),
      new THREE.MeshPhongMaterial({ color: "#1d4ed8", shininess: 12 }),
    );
    scene.add(terre);
    textureTerre().then((t) => {
      if (!t) return;
      const m = terre.material as THREE.MeshPhongMaterial;
      m.map = t; m.color.set("#ffffff"); m.needsUpdate = true;
      aRedessiner = true;
    });
    // Terre nette de près : un morceau d'image plus fine sous la caméra (voir lib/terre-hd.ts).
    let morceau: Morceau | null = null;
    let chargementMorceau: AbortController | null = null;
    const maillageMorceau = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhongMaterial({ shininess: 12, transparent: true, opacity: 0 }));
    maillageMorceau.visible = false;
    terre.add(maillageMorceau);
    const verifierMorceau = () => {
      const d = camera.position.length();
      const { lat, lon } = sousLaCamera(terre, camera);
      const voulu = morceauPour(lat, lon, d);
      if (!voulu) { maillageMorceau.visible = false; return; }
      maillageMorceau.visible = !!morceau && morceau.zoom === voulu.zoom;
      if (!aRecharger(morceau, voulu)) { maillageMorceau.visible = true; return; }
      chargementMorceau?.abort();
      const controle = new AbortController();
      chargementMorceau = controle;
      morceau = voulu;
      textureMorceau(voulu, controle.signal).then((t) => {
        if (!t || controle.signal.aborted) return;
        const m = maillageMorceau.material as THREE.MeshPhongMaterial;
        m.map?.dispose();
        m.map = t; m.opacity = 1; m.transparent = false; m.needsUpdate = true;
        maillageMorceau.geometry.dispose();
        maillageMorceau.geometry = geometrieMorceau(voulu);
        maillageMorceau.visible = true;
        aRedessiner = true;
      }).catch(() => {});
    };
    controles.addEventListener("end", verifierMorceau);

    // L'atmosphère : un halo bleu.
    scene.add(new THREE.Mesh(
      new THREE.SphereGeometry(1.025, 64, 48),
      new THREE.MeshBasicMaterial({ color: "#60a5fa", transparent: true, opacity: 0.12, side: THREE.BackSide }),
    ));

    const etiquettes: Etiquette[] = [];
    const etiquette = (texte: string, objet: THREE.Object3D, classe = "") => {
      const el = document.createElement("div");
      el.className = `espace-etiquette ${classe}`;
      el.textContent = texte;
      calque.appendChild(el);
      const e = { el, objet };
      etiquettes.push(e);
      return e;
    };

    // La Lune et les planètes (directions réelles, distances raccourcies), avec
    // leurs vraies images (Solar System Scope, CC BY 4.0). Chacune est éclairée
    // depuis l'endroit où se trouve le Soleil par rapport à elle : on voit donc
    // les phases (croissant de Lune, Vénus en croissant, etc.).
    const chargeur = new THREE.TextureLoader();
    const materiauAstre = (image: string, teinte = "#ffffff") => {
      const carte = chargeur.load(`/textures/${image}.jpg`);
      carte.colorSpace = THREE.SRGBColorSpace;
      carte.anisotropy = 4;
      return new THREE.ShaderMaterial({
        uniforms: { carte: { value: carte }, versSoleil: { value: new THREE.Vector3(1, 0, 0) }, teinte: { value: new THREE.Color(teinte) } },
        vertexShader: `
          varying vec2 vUv; varying vec3 vNormale;
          void main() {
            vUv = uv;
            vNormale = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform sampler2D carte; uniform vec3 versSoleil; uniform vec3 teinte;
          varying vec2 vUv; varying vec3 vNormale;
          void main() {
            vec3 couleur = texture2D(carte, vUv).rgb * teinte;
            float jour = smoothstep(-0.04, 0.25, dot(normalize(vNormale), normalize(versSoleil)));
            gl_FragColor = vec4(couleur * (0.06 + 1.12 * jour), 1.0);
            #include <colorspace_fragment>
          }`,
      });
    };
    const geoLune = new THREE.SphereGeometry(0.55, 64, 48);
    geoLune.rotateY(-Math.PI / 2); // la face visible de la Lune (centre de l'image) regarde la Terre
    const lune = new THREE.Mesh(geoLune, materiauAstre("lune"));
    scene.add(lune);
    const etiquetteLune = etiquette("Lune", lune);
    const IMAGES: Record<string, { image: string; teinte?: string }> = {
      Mercure: { image: "mercure" }, "Vénus": { image: "venus", teinte: "#fff1d0" }, Mars: { image: "mars" },
      Jupiter: { image: "jupiter" }, Saturne: { image: "saturne" }, Uranus: { image: "uranus" }, Neptune: { image: "neptune" },
    };
    const planetes = astres(new Date()).planetes.map((p) => {
      // Taille : plus grosse pour les géantes, mais lisible pour les petites.
      const r = 1 + 2.2 * Math.sqrt(p.rayonKm / 69_911);
      const infos = IMAGES[p.nom];
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), infos ? materiauAstre(infos.image, infos.teinte) : new THREE.MeshBasicMaterial({ color: p.couleur }));
      if (p.nom === "Saturne") {
        // Les anneaux : un disque transparent, incliné comme l'équateur de Saturne (≈ 27°).
        const anneaux = new THREE.Mesh(
          new THREE.RingGeometry(r * 1.24, r * 2.27, 96, 1),
          new THREE.MeshBasicMaterial({ color: "#d9c79c", transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
        );
        anneaux.rotation.x = Math.PI / 2 - 0.47;
        m.add(anneaux);
      }
      scene.add(m);
      etiquette(p.nom, m, "planete");
      return { nom: p.nom, m };
    });
    // Le Soleil au loin : son image, et un halo lumineux.
    const imageSoleil = chargeur.load("/textures/soleil.jpg");
    imageSoleil.colorSpace = THREE.SRGBColorSpace;
    const disqueSoleil = new THREE.Mesh(new THREE.SphereGeometry(7, 48, 32), new THREE.MeshBasicMaterial({ map: imageSoleil, color: "#fff7d6" }));
    disqueSoleil.add(new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 24),
      new THREE.MeshBasicMaterial({ color: "#fde68a", transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }),
    ));
    scene.add(disqueSoleil);
    etiquette("Soleil", disqueSoleil, "planete");

    // Les satellites : un nuage de points (léger, même avec 12 000 Starlink),
    // chaque point dessiné comme un petit satellite avec ses panneaux solaires.
    const geoSats = new THREE.BufferGeometry();
    const imageSat = imageSatellite();
    const matSats = new THREE.PointsMaterial({ size: 12, sizeAttenuation: false, vertexColors: true, map: imageSat, alphaTest: 0.35 });
    const nuage = new THREE.Points(geoSats, matSats);
    scene.add(nuage);
    let listeAffichee: Satellite[] = [];
    let positions: (PositionSatellite | null)[] = [];
    // ISS, Hubble, Tiangong : de vraies petites maquettes en 3D, avec leur nom.
    const maquettes = new Map<number, { objet: THREE.Group; etiquette: Etiquette; echelle: number; pos: [number, number, number] | null }>();
    for (const [id, m] of Object.entries(MAQUETTES)) {
      const objet = m.creer();
      objet.visible = false;
      objet.userData.norad = Number(id);
      scene.add(objet);
      maquettes.set(Number(id), { objet, etiquette: etiquette(m.nom, objet, "iss"), echelle: m.echelle, pos: null });
    }
    const orbiteChoisie = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#f472b6", transparent: true, opacity: 0.8 }));
    scene.add(orbiteChoisie);
    const repereChoisi = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    scene.add(repereChoisi);
    let orbiteDe: number | null = null;

    // Les pas de tir des prochains lancements (attachés à la Terre, qui tourne).
    const pasDeTir = new THREE.Group();
    terre.add(pasDeTir);

    // Les aurores (NOAA Ovation) : des points verts autour des pôles, plus vifs si probables.
    const geoAurores = new THREE.BufferGeometry();
    const aurores = new THREE.Points(geoAurores, new THREE.PointsMaterial({
      size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    terre.add(aurores);
    (boite as HTMLDivElement & { majAurores?: (p: [number, number, number][]) => void }).majAurores = (points) => {
      const xyz: number[] = [], rgb: number[] = [];
      for (const [lon, lat, proba] of points) {
        xyz.push(...pointTerre(lat, lon, 1.015));
        const f = Math.min(1, proba / 60);
        rgb.push(0.1 * f, 0.9 * f + 0.1, 0.4 * f);
      }
      geoAurores.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
      geoAurores.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
      geoAurores.computeBoundingSphere();
      aRedessiner = true;
    };

    const couleurGroupe = Object.fromEntries(GROUPES.map((g) => [g.id, new THREE.Color(g.couleur)]));
    const mettreAJourSatellites = () => {
      const maintenant = new Date();
      listeAffichee = satellitesRef.current.filter((s) => garderSatellite(s, groupesRef.current, filtresSatRef.current));
      positions = listeAffichee.map((s) => positionSatellite(s, maintenant));
      const xyz: number[] = [], rgb: number[] = [];
      positions.forEach((p, i) => {
        // Pas de point pour les objets qui ont une maquette (ni pour ceux sans position) :
        // on les range au centre de la Terre, caché, et on les ignore au toucher.
        if (!p || maquettes.has(listeAffichee[i].id)) { xyz.push(0, 0, 0); rgb.push(0, 0, 0); return; }
        xyz.push(...p.scene);
        const c = couleurGroupe[listeAffichee[i].groupe];
        rgb.push(c.r, c.g, c.b);
      });
      geoSats.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
      geoSats.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
      geoSats.computeBoundingSphere();
      // Les maquettes (ISS, Hubble, Tiangong), si elles passent les filtres.
      for (const [id, m] of maquettes) {
        const i = listeAffichee.findIndex((s) => s.id === id);
        m.pos = i >= 0 ? positions[i]?.scene ?? null : null;
        m.objet.visible = !!m.pos;
        m.etiquette.el.style.display = m.pos ? "" : "none";
        if (m.pos) placerMaquette(m.objet, m.pos, camera, m.echelle);
      }
      // Le satellite choisi : sa position, son orbite, ses infos.
      const sat = choisiRef.current;
      if (sat) {
        const p = positionSatellite(sat, maintenant);
        if (p) {
          // Pas de boule blanche sur une maquette (ISS, Hubble, Tiangong) : elle la cachait.
          repereChoisi.visible = !maquettes.has(sat.id);
          repereChoisi.position.set(...p.scene);
          setChoisi({ sat, pos: p });
        }
        if (orbiteDe !== sat.id) {
          orbiteDe = sat.id;
          orbiteChoisie.geometry.dispose();
          orbiteChoisie.geometry = new THREE.BufferGeometry().setFromPoints(orbite(sat, maintenant).map((q) => new THREE.Vector3(...q)));
          orbiteChoisie.visible = true;
        }
      } else {
        repereChoisi.visible = false;
        orbiteChoisie.visible = false;
        orbiteDe = null;
      }
    };

    const mettreAJourAstres = () => {
      const maintenant = new Date();
      terre.rotation.y = rotationTerre(maintenant);
      const a = astres(maintenant);
      soleil.position.set(...a.soleil.dir).multiplyScalar(50);
      disqueSoleil.position.set(...a.soleil.dir).multiplyScalar(DISTANCE_PLANETES * 1.3);
      lune.position.set(...a.lune.dir).multiplyScalar(DISTANCE_LUNE);
      lune.lookAt(0, 0, 0);
      // Où est le Soleil vu de chaque astre (vraies distances en km) : donne la phase.
      const posReelle = (x: { dir: [number, number, number]; distanceKm: number }) => new THREE.Vector3(...x.dir).multiplyScalar(x.distanceKm);
      const soleilReel = posReelle(a.soleil);
      const eclairer = (m: THREE.Mesh, astre: { dir: [number, number, number]; distanceKm: number }) => {
        const mat = m.material as THREE.ShaderMaterial;
        if (mat.uniforms?.versSoleil) mat.uniforms.versSoleil.value.copy(soleilReel.clone().sub(posReelle(astre)));
      };
      eclairer(lune, a.lune);
      a.planetes.forEach((p, i) => eclairer(planetes[i].m, p));
      etiquetteLune.el.textContent = `Lune · ${Math.round(a.lune.distanceKm / 1000).toLocaleString("fr-FR")} 000 km`;
      a.planetes.forEach((p, i) => planetes[i].m.position.set(...p.dir).multiplyScalar(DISTANCE_PLANETES));
      setLune(phaseLune(maintenant));
    };

    mettreAJourAstres();
    mettreAJourSatellites();
    // Beaucoup de satellites (Starlink) : on recalcule toutes les 3 s pour ménager le téléphone.
    let tour = 0;
    const tictac = setInterval(() => {
      if (!pageVisible()) return; // appli en arrière-plan : on ne calcule rien
      aRedessiner = true;
      tour++;
      if (tour % 10 === 0) verifierMorceau(); // la Terre tourne : le morceau net suit
      if (satellitesRef.current.length < 2000 || tour % 3 === 0) mettreAJourSatellites();
      mettreAJourAstres();
    }, 1000);

    // Toucher un satellite pour le choisir.
    const rayon = new THREE.Raycaster();
    rayon.params.Points = { threshold: 0.04 };
    let depart: { x: number; y: number } | null = null;
    const appui = (e: PointerEvent) => { depart = { x: e.clientX, y: e.clientY }; };
    const relache = (e: PointerEvent) => {
      if (!depart || Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > 8) return; // c'était un glissé
      const r = rendu.domElement.getBoundingClientRect();
      rayon.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      // Le seuil suit la distance : de loin, on touche plus facilement.
      rayon.params.Points = { threshold: Math.max(0.03, camera.position.length() * 0.012) };
      // D'abord les maquettes, puis le nuage (en sautant les points rangés au centre).
      const surMaquette = rayon.intersectObjects([...maquettes.values()].filter((m) => m.objet.visible).map((m) => m.objet), true)[0];
      let idMaquette: number | undefined;
      surMaquette?.object.traverseAncestors((o) => { if (o.userData.norad) idMaquette = o.userData.norad; });
      const touche = rayon.intersectObject(nuage).find((t) => t.index !== undefined && !maquettes.has(listeAffichee[t.index]?.id));
      const sat = idMaquette !== undefined ? listeAffichee.find((s) => s.id === idMaquette)
        : touche?.index !== undefined ? listeAffichee[touche.index] : undefined;
      choisiRef.current = sat ?? null;
      if (!sat) setChoisi(null);
      else { setPanneau("infos"); mettreAJourSatellites(); }
      aRedessiner = true;
    };
    rendu.domElement.addEventListener("pointerdown", appui);
    rendu.domElement.addEventListener("pointerup", relache);

    const redimensionner = () => {
      camera.aspect = boite.clientWidth / boite.clientHeight;
      camera.updateProjectionMatrix();
      rendu.setSize(boite.clientWidth, boite.clientHeight);
      aRedessiner = true;
    };
    window.addEventListener("resize", redimensionner);

    // Boucle d'affichage (+ placement des étiquettes).
    const v = new THREE.Vector3();
    let image = 0;
    let derniereImage = 0;
    const boucle = (t: number) => {
      image = requestAnimationFrame(boucle);
      controles.update(); // fait glisser doucement après un geste (et signale « change »)
      if (!aRedessiner || t - derniereImage < 1000 / imagesParSeconde(economieRef.current) - 2) return;
      aRedessiner = false;
      derniereImage = t;
      if (rendu.getPixelRatio() !== finesse()) { rendu.setPixelRatio(finesse()); rendu.setSize(boite.clientWidth, boite.clientHeight); }
      // Taille des satellites et des maquettes selon le recul de la caméra.
      matSats.size = taillePoints(camera.position.length(), listeAffichee.length);
      for (const m of maquettes.values()) if (m.pos) placerMaquette(m.objet, m.pos, camera, m.echelle);
      // Le repère du satellite choisi garde la même petite taille à l'écran.
      if (repereChoisi.visible) repereChoisi.scale.setScalar(Math.max(0.05, repereChoisi.position.distanceTo(camera.position) * 0.35));
      rendu.render(scene, camera);
      for (const e of etiquettes) {
        e.objet.getWorldPosition(v);
        // Caché si derrière la caméra ou derrière la Terre.
        const versObjet = v.clone().sub(camera.position);
        const cache = (() => {
          const d = versObjet.length();
          const dir = versObjet.clone().normalize();
          const t = -camera.position.dot(dir);
          if (t < 0 || t > d) return false;
          const plusProche = camera.position.clone().add(dir.multiplyScalar(t));
          return plusProche.length() < 1;
        })();
        v.project(camera);
        const visible = v.z < 1 && !cache;
        e.el.style.opacity = visible ? "1" : "0";
        e.el.style.transform = `translate(${((v.x + 1) / 2) * boite.clientWidth}px, ${((1 - v.y) / 2) * boite.clientHeight}px)`;
      }
    };
    image = requestAnimationFrame(boucle);

    // Les pas de tir, dès que les lancements sont là.
    (boite as HTMLDivElement & { majPas?: (l: Lancement[]) => void }).majPas = (liste) => {
      pasDeTir.clear();
      for (const l of liste.slice(0, 6)) {
        if (l.latitude === null || l.longitude === null) continue;
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 8), new THREE.MeshBasicMaterial({ color: l.enVol ? "#ef4444" : "#f97316" }));
        const p = new THREE.Vector3(...pointTerre(l.latitude, l.longitude, 1.02));
        m.position.copy(p);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
        pasDeTir.add(m);
      }
      aRedessiner = true;
    };

    return () => {
      cancelAnimationFrame(image);
      clearInterval(tictac);
      window.removeEventListener("resize", redimensionner);
      controles.dispose();
      // Libérer la mémoire de la carte graphique tout de suite (textures des planètes, Terre) :
      // sans ça, chaque ouverture de l'Espace gardait son contexte 3D jusqu'au ramasse-miettes.
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
          mat.dispose();
        }
      });
      rendu.dispose();
      rendu.forceContextLoss();
      for (const e of etiquettes) e.el.remove();
      boite.removeChild(rendu.domElement);
    };
  }, []);

  const lancementsFiltres = useMemo(() => (lancements ?? []).filter((l) =>
    (!filtresLanc.fusee || debutDe(l.fusee ?? "", filtresLanc.fusee)) && (!filtresLanc.agence || debutDe(l.operateur ?? "", filtresLanc.agence))
    && (!filtresLanc.pays || l.pays === filtresLanc.pays) && (!filtresLanc.mission || l.typeMission === filtresLanc.mission)), [lancements, filtresLanc]);

  // Les aurores sur la Terre.
  useEffect(() => {
    const boite = conteneur.current as (HTMLDivElement & { majAurores?: (p: [number, number, number][]) => void }) | null;
    if (meteo && boite?.majAurores) boite.majAurores(meteo.aurores);
  }, [meteo]);

  // Prochains passages au-dessus de moi (48 h), recalculés toutes les 5 minutes.
  const [listePassages, setListePassages] = useState<Passage[] | null>(null);
  // Position arrondie (~1 km) : inutile de tout recalculer à chaque petit déplacement.
  const latMoi = moi ? Math.round(moi.latitude * 100) / 100 : null;
  const lonMoi = moi ? Math.round(moi.longitude * 100) / 100 : null;
  useEffect(() => {
    if (latMoi === null || lonMoi === null || stations.length === 0) return;
    const calcul = () => setListePassages(calculerPassages(stations, latMoi, lonMoi, Date.now() - 10 * 60_000, 48 * 60, 10, 30).filter((p) => p.fin > Date.now()));
    calcul();
    const minuteur = setInterval(calcul, 5 * 60_000);
    return () => clearInterval(minuteur);
  }, [latMoi, lonMoi, stations]);

  // Les pas de tir sur la Terre suivent les filtres des lancements.
  useEffect(() => {
    const boite = conteneur.current as (HTMLDivElement & { majPas?: (l: Lancement[]) => void }) | null;
    if (lancements && boite?.majPas) boite.majPas(lancementsFiltres);
  }, [lancements, lancementsFiltres]);

  const enVol = lancements?.find((l) => l.enVol);
  const choisirSat = (sat: Satellite) => { choisiRef.current = sat; setPanneau("infos"); };
  const dansGroupes = satellites.filter((s) => groupes[s.groupe]);
  const affiches = satellites.filter((s) => garderSatellite(s, groupes, filtresSat));
  const nbFiltresSat = [filtresSat.pays, filtresSat.type, filtresSat.constellation].filter(Boolean).length;
  const nbFiltresLanc = [filtresLanc.fusee, filtresLanc.agence, filtresLanc.pays, filtresLanc.mission].filter(Boolean).length;
  const iss = satellites.find((s) => s.id === 25544);
  /** La cloche « Me prévenir de ses passages » pour l'ISS, Hubble, Tiangong. */
  const cloche = (id: number) => {
    if (!choixPassages || !surChoixPassages || !SATELLITES_PASSAGES.has(id)) return null;
    const actif = choixPassages.objets.includes(id);
    return (
      <button
        type="button"
        className={`filtre ${actif ? "actif" : ""}`}
        onClick={() => surChoixPassages({ ...choixPassages, objets: actif ? choixPassages.objets.filter((x) => x !== id) : [...choixPassages.objets, id] })}
      >
        {actif ? "🔔 Alerte de passage activée" : "🔕 Me prévenir quand il passe près de moi"}
      </button>
    );
  };

  return (
    <div className="espace">
      <div ref={conteneur} className="espace-scene" />
      <div ref={calqueEtiquettes} className="espace-etiquettes" />
      <div className="espace-haut">
        <button type="button" className="filtre" onClick={surFermer}>← Carte</button>
        <button type="button" className={`filtre ${panneau === "lancements" ? "actif" : ""}`} onClick={() => setPanneau((p) => (p === "lancements" ? null : "lancements"))}>
          🚀 Lancements{enVol ? " (en vol)" : ""}{nbFiltresLanc ? ` · filtrés (${nbFiltresLanc})` : ""}
        </button>
        <button type="button" className={`filtre ${panneau === "filtres" ? "actif" : ""}`} onClick={() => setPanneau((p) => (p === "filtres" ? null : "filtres"))}>
          🛰 Satellites{nbFiltresSat ? ` · filtrés (${nbFiltresSat})` : ""}
        </button>
        <button type="button" className={`filtre ${panneau === "passages" ? "actif" : ""}`} onClick={() => setPanneau((p) => (p === "passages" ? null : "passages"))}>🔭 Passages</button>
        <button type="button" className={`filtre ${panneau === "meteo" ? "actif" : ""}`} onClick={() => setPanneau((p) => (p === "meteo" ? null : "meteo"))}>
          ☀ Météo spatiale{meteo?.kp != null && meteo.kp >= 5 ? " ⚠" : ""}
        </button>
        {iss && <button type="button" className="filtre" onClick={() => choisirSat(iss)}>🛰 Suivre l&apos;ISS</button>}
      </div>
      <p className="espace-note">
        {affiches.length} satellites en direct · {lune}
        {erreur ? ` · ${erreur}` : ""}
        <br />Glisse pour tourner, pince pour zoomer, touche un point pour voir le satellite. Distances raccourcies, directions réelles.
      </p>

      {panneau === "infos" && choisi && (
        <aside className="espace-panneau">
          <button className="fiche-fermer" onClick={() => { choisiRef.current = null; setChoisi(null); setPanneau(null); }} aria-label="Fermer">×</button>
          <h2>{choisi.sat.nom}</h2>
          <dl>
            {choisi.sat.pays && <><dt>Pays / propriétaire</dt><dd>{choisi.sat.pays}</dd></>}
            {choisi.sat.typeObjet && <><dt>Type</dt><dd>{choisi.sat.typeObjet}</dd></>}
            {choisi.sat.annee && <><dt>Lancé en</dt><dd>{choisi.sat.annee}{choisi.sat.base ? ` · ${choisi.sat.base}` : ""}</dd></>}
            <dt>Altitude</dt><dd>{Math.round(choisi.pos.altitudeKm).toLocaleString("fr-FR")} km</dd>
            <dt>Vitesse</dt><dd>{choisi.pos.vitesseKms.toFixed(2).replace(".", ",")} km/s ({Math.round(choisi.pos.vitesseKms * 3600).toLocaleString("fr-FR")} km/h)</dd>
            <dt>Au-dessus de</dt><dd>{choisi.pos.latitude.toFixed(1)}°, {choisi.pos.longitude.toFixed(1)}°</dd>
            <dt>Un tour</dt><dd>{Math.round((2 * Math.PI) / choisi.sat.satrec.no)} min</dd>
            <dt>N° NORAD</dt><dd>{choisi.sat.id}</dd>
          </dl>
          {cloche(choisi.sat.id)}
          <p className="fiche-note fiche-petit">Position calculée à partir des éléments orbitaux de CelesTrak (mis à jour toutes les 6 heures).</p>
        </aside>
      )}

      {panneau === "filtres" && (
        <aside className="espace-panneau">
          <button className="fiche-fermer" onClick={() => setPanneau(null)} aria-label="Fermer">×</button>
          <h2>Satellites</h2>
          <p className="fiche-note">{affiches.length.toLocaleString("fr-FR")} affichés sur {dansGroupes.length.toLocaleString("fr-FR")}</p>
          <h3 className="espace-titre">Familles</h3>
          <div className="espace-groupes">
            {GROUPES.map((g) => (
              <button key={g.id} type="button" className={`filtre ${groupes[g.id] ? "actif" : ""}`} aria-pressed={groupes[g.id]}
                onClick={() => setGroupes((x) => ({ ...x, [g.id]: !x[g.id] }))}>
                <span style={{ color: g.couleur }}>●</span> {g.nom}
              </button>
            ))}
          </div>
          <Choix libelle="Opérateur / constellation" valeur={filtresSat.constellation} options={valeurs(dansGroupes, (s) => s.constellation, LISTE_CONSTELLATIONS)} surChoix={(v) => setFiltresSat((f) => ({ ...f, constellation: v }))} />
          <Choix libelle="Pays / propriétaire" valeur={filtresSat.pays} options={valeurs(dansGroupes, (s) => s.pays, LISTE_PAYS_SAT)} surChoix={(v) => setFiltresSat((f) => ({ ...f, pays: v }))} />
          <Choix libelle="Type d'objet" valeur={filtresSat.type} options={valeurs(dansGroupes, (s) => s.typeObjet, LISTE_TYPES_OBJET)} surChoix={(v) => setFiltresSat((f) => ({ ...f, type: v }))} />
          {nbFiltresSat > 0 && (
            <button type="button" className="filtre" onClick={() => setFiltresSat({ pays: "", type: "", constellation: "" })}>Tout effacer</button>
          )}
          <p className="fiche-note fiche-petit">Ces filtres changent les points sur la Terre. Les filtres des fusées sont dans « 🚀 Lancements ». Le constructeur des satellites n&apos;existe dans aucune source ouverte : l&apos;opérateur est déduit du nom, le pays vient du catalogue SATCAT.</p>
        </aside>
      )}

      {panneau === "meteo" && (
        <aside className="espace-panneau">
          <button className="fiche-fermer" onClick={() => setPanneau(null)} aria-label="Fermer">×</button>
          <h2>Météo de l&apos;espace</h2>
          {!meteo && <p className="fiche-note">Chargement…</p>}
          {meteo && (
            <dl>
              <dt>Activité magnétique</dt><dd>Kp {meteo.kp?.toLocaleString("fr-FR") ?? "?"} · {activite(meteo.kp)}</dd>
              <dt>Prochaines 24 h</dt><dd>{meteo.kpMax24h != null ? `jusqu'à Kp ${meteo.kpMax24h.toLocaleString("fr-FR")} · ${activite(meteo.kpMax24h)}` : "—"}</dd>
              <dt>Aurores visibles</dt><dd>vers {latitudeAurore(Math.max(meteo.kp ?? 0, meteo.kpMax24h ?? 0))}° de latitude et au-delà</dd>
              {moi && <><dt>Chez toi</dt><dd>{auroreIci(meteo.aurores, moi.latitude, moi.longitude)} % de chance d&apos;aurore maintenant</dd></>}
            </dl>
          )}
          <p className="fiche-note fiche-petit">
            Les zones vertes sur la Terre montrent où une aurore est probable en ce moment (plus c&apos;est vif, plus c&apos;est probable).
            Kp va de 0 (calme) à 9 (tempête extrême) ; en France, il faut en général Kp 7 ou plus.
            Source : <a href="https://www.swpc.noaa.gov" target="_blank" rel="noreferrer">NOAA Space Weather Prediction Center</a>.
          </p>
        </aside>
      )}

      {panneau === "passages" && (
        <aside className="espace-panneau">
          <button className="fiche-fermer" onClick={() => setPanneau(null)} aria-label="Fermer">×</button>
          <h2>Passages au-dessus de chez toi</h2>
          {choixPassages && surChoixPassages && (
            <div className="espace-alertes-passage">
              <p className="fiche-note">🔔 Me prévenir 5 à 10 min avant :</p>
              {OBJETS_PASSAGES.map((o) => (
                <label key={o.id} className="ligne-case">
                  <input
                    type="checkbox"
                    checked={choixPassages.objets.includes(o.id)}
                    onChange={(e) => surChoixPassages({ ...choixPassages, objets: e.target.checked ? [...choixPassages.objets, o.id] : choixPassages.objets.filter((x) => x !== o.id) })}
                  />
                  {o.nom}
                </label>
              ))}
              <label className="ligne-case">
                <input type="checkbox" checked={choixPassages.tous} onChange={(e) => surChoixPassages({ ...choixPassages, tous: e.target.checked })} />
                Même de jour (invisible à l&apos;œil nu), s&apos;il monte à plus de {HAUTEUR_PROCHE}°
              </label>
            </div>
          )}
          {!moi && <p className="fiche-note">Position inconnue : autorise la localisation sur la carte.</p>}
          {moi && listePassages === null && <p className="fiche-note">Calcul…</p>}
          {listePassages?.length === 0 && <p className="fiche-note">Aucun passage dans les 48 h.</p>}
          <ul className="liste-lancements">
            {listePassages?.slice(0, 12).map((p) => (
              <li key={`${p.id}-${p.debut}`} className={p.visible ? "visible" : "invisible"}>
                <strong>{p.visible ? "👁 " : ""}{p.nom.replace(/ \(.*\)$/, "")}</strong>
                <span>
                  {new Date(p.debut).toLocaleString("fr-FR", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  {" "}({compteARebours(p.debut)}) · {Math.max(1, Math.round((p.fin - p.debut) / 60_000))} min
                </span>
                <span>Du {p.depuis} vers le {p.vers}, jusqu&apos;à {p.hauteurMax}° de hauteur · {p.visible ? "visible à l'œil nu" : "pas visible (jour, ou satellite dans l'ombre)"}</span>
              </li>
            ))}
          </ul>
        </aside>
      )}

      {panneau === "lancements" && (
        <aside className="espace-panneau">
          <button className="fiche-fermer" onClick={() => setPanneau(null)} aria-label="Fermer">×</button>
          <h2>Prochains lancements{lancementsFiltres.length !== (lancements?.length ?? 0) ? ` (${lancementsFiltres.length} filtrés)` : ""}</h2>
          <details className="espace-filtres-lancements" open={nbFiltresLanc > 0}>
            <summary>Filtrer les lancements{nbFiltresLanc ? ` (${nbFiltresLanc})` : ""}</summary>
            <Choix libelle="Lanceur (fusée)" valeur={filtresLanc.fusee} options={valeurs(lancements ?? [], (l) => l.fusee, FAMILLES_FUSEES, true)} surChoix={(v) => setFiltresLanc((f) => ({ ...f, fusee: v }))} />
            <Choix libelle="Agence / entreprise" valeur={filtresLanc.agence} options={valeurs(lancements ?? [], (l) => l.operateur, AGENCES_LANCEMENT, true)} surChoix={(v) => setFiltresLanc((f) => ({ ...f, agence: v }))} />
            <Choix libelle="Pays du pas de tir" valeur={filtresLanc.pays} options={valeurs(lancements ?? [], (l) => l.pays, LISTE_PAYS_LANCEMENT)} surChoix={(v) => setFiltresLanc((f) => ({ ...f, pays: v }))} />
            <Choix libelle="Type de mission" valeur={filtresLanc.mission} options={valeurs(lancements ?? [], (l) => l.typeMission, LISTE_MISSIONS)} surChoix={(v) => setFiltresLanc((f) => ({ ...f, mission: v }))} />
            {nbFiltresLanc > 0 && (
              <button type="button" className="filtre" onClick={() => setFiltresLanc({ fusee: "", agence: "", pays: "", mission: "" })}>Tout effacer</button>
            )}
            <p className="fiche-note fiche-petit">Ces filtres changent la liste et les pas de tir sur la Terre, pas les satellites.</p>
          </details>
          {lancements === null && <p className="fiche-note">Chargement…</p>}
          {lancements?.length === 0 && <p className="fiche-note">Lancements indisponibles pour l&apos;instant.</p>}
          <ul className="liste-lancements">
            {lancementsFiltres.slice(0, 15).map((l) => (
              <li key={l.id} className={l.enVol ? "en-vol" : ""}>
                <strong>{l.nom}</strong>
                <span>{l.enVol ? "🔴 En vol" : l.statut} · {compteARebours(l.date)} ({new Date(l.date).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})</span>
                <span>{[l.operateur, l.lieu].filter(Boolean).join(" · ")}{l.orbite ? ` · orbite ${l.orbite}` : ""}</span>
                {l.typeMission && <span>Mission : {l.typeMission}</span>}
              </li>
            ))}
          </ul>
          <p className="fiche-note fiche-petit">
            Pas de position GPS des fusées en vol (aucune source ouverte) : les cônes orange sur la Terre montrent les pas de tir, en rouge si la fusée vole.
            Source : <a href="https://thespacedevs.com/llapi" target="_blank" rel="noreferrer">Launch Library 2 (The Space Devs)</a>.
          </p>
        </aside>
      )}
      <p className="espace-sources">
        Image : EOxCloudless 2025 (EOX, Copernicus Sentinel) · Planètes : <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">Solar System Scope</a> (CC BY 4.0) · Satellites : CelesTrak · Astres : astronomy-engine · Lancements : The Space Devs · Météo spatiale : NOAA SWPC
      </p>
    </div>
  );
}
