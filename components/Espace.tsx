"use client";
// La vue « Espace » : la Terre entière en 3D, éclairée par le Soleil à sa vraie
// place (jour et nuit réels), la Lune et les planètes dans leur vraie direction,
// les satellites en direct (ISS, stations, les plus brillants, GPS/Galileo) et les
// prochains lancements de fusées.
//
// Les distances sont raccourcies pour tout voir d'un coup (la Lune est en réalité
// à 60 rayons terrestres, les planètes bien plus loin) : les DIRECTIONS sont vraies.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  astres, compteARebours, lireSatellites, orbite, phaseLune, pointTerre, positionSatellite, rotationTerre,
  type Lancement, type PositionSatellite, type Satellite,
} from "@/lib/espace.ts";

type Props = { surFermer: () => void };

/** Distance d'affichage de la Lune et des planètes (en rayons terrestres). */
const DISTANCE_LUNE = 22;
const DISTANCE_PLANETES = 160;

const GROUPES = [
  { id: "stations", nom: "Stations", couleur: "#f472b6" },
  { id: "visual", nom: "Les plus visibles", couleur: "#facc15" },
  { id: "gnss", nom: "GPS, Galileo…", couleur: "#38bdf8" },
] as const;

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

/** Une étiquette HTML qui suit un point 3D. */
type Etiquette = { el: HTMLDivElement; objet: THREE.Object3D; decalage?: THREE.Vector3 };

export default function Espace({ surFermer }: Props) {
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
  const [panneau, setPanneau] = useState<"lancements" | "infos" | null>(null);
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
    const minuteur = setInterval(charger, 10 * 60_000);
    return () => { actif = false; clearInterval(minuteur); };
  }, []);

  // La scène 3D.
  useEffect(() => {
    const boite = conteneur.current, calque = calqueEtiquettes.current;
    if (!boite || !calque) return;
    const rendu = new THREE.WebGLRenderer({ antialias: true });
    rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
    scene.add(soleil, new THREE.AmbientLight("#334155", 0.35));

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
    });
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

    // La Lune et les planètes (directions réelles, distances raccourcies).
    const lune = new THREE.Mesh(new THREE.SphereGeometry(0.55, 48, 32), new THREE.MeshPhongMaterial({ color: "#d4d4d8" }));
    scene.add(lune);
    const etiquetteLune = etiquette("Lune", lune);
    const planetes = astres(new Date()).planetes.map((p) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(1.2, Math.log10(p.rayonKm) * 1.1), 24, 16),
        new THREE.MeshBasicMaterial({ color: p.couleur }),
      );
      scene.add(m);
      etiquette(p.nom, m, "planete");
      return { nom: p.nom, m };
    });
    // Le Soleil au loin (une boule brillante dans sa direction).
    const disqueSoleil = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: "#fde047" }));
    scene.add(disqueSoleil);
    etiquette("Soleil", disqueSoleil, "planete");

    // Les satellites : un nuage de points, recalculé chaque seconde.
    const geoSats = new THREE.BufferGeometry();
    const matSats = new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true });
    const nuage = new THREE.Points(geoSats, matSats);
    scene.add(nuage);
    let listeAffichee: Satellite[] = [];
    let positions: (PositionSatellite | null)[] = [];
    const repereIss = new THREE.Object3D();
    scene.add(repereIss);
    const etiquetteIss = etiquette("ISS", repereIss, "iss");
    const orbiteChoisie = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#f472b6", transparent: true, opacity: 0.8 }));
    scene.add(orbiteChoisie);
    const repereChoisi = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    scene.add(repereChoisi);
    let orbiteDe: number | null = null;

    // Les pas de tir des prochains lancements (attachés à la Terre, qui tourne).
    const pasDeTir = new THREE.Group();
    terre.add(pasDeTir);

    const couleurGroupe = Object.fromEntries(GROUPES.map((g) => [g.id, new THREE.Color(g.couleur)]));
    const mettreAJourSatellites = () => {
      const maintenant = new Date();
      listeAffichee = satellitesRef.current.filter((s) => groupesRef.current[s.groupe]);
      positions = listeAffichee.map((s) => positionSatellite(s, maintenant));
      const xyz: number[] = [], rgb: number[] = [];
      positions.forEach((p, i) => {
        if (!p) { xyz.push(0, 0, 0); rgb.push(0, 0, 0); return; }
        xyz.push(...p.scene);
        const c = couleurGroupe[listeAffichee[i].groupe];
        rgb.push(c.r, c.g, c.b);
      });
      geoSats.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
      geoSats.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
      geoSats.computeBoundingSphere();
      // L'ISS, toujours signalée.
      const i = listeAffichee.findIndex((s) => s.id === 25544);
      const pIss = i >= 0 ? positions[i] : null;
      etiquetteIss.el.style.display = pIss ? "" : "none";
      if (pIss) repereIss.position.set(...pIss.scene);
      // Le satellite choisi : sa position, son orbite, ses infos.
      const sat = choisiRef.current;
      if (sat) {
        const p = positionSatellite(sat, maintenant);
        if (p) {
          repereChoisi.visible = true;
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
      etiquetteLune.el.textContent = `Lune · ${Math.round(a.lune.distanceKm / 1000).toLocaleString("fr-FR")} 000 km`;
      a.planetes.forEach((p, i) => planetes[i].m.position.set(...p.dir).multiplyScalar(DISTANCE_PLANETES));
      setLune(phaseLune(maintenant));
    };

    mettreAJourAstres();
    mettreAJourSatellites();
    const tictac = setInterval(() => { mettreAJourSatellites(); mettreAJourAstres(); }, 1000);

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
      const touche = rayon.intersectObject(nuage)[0];
      const sat = touche?.index !== undefined ? listeAffichee[touche.index] : undefined;
      choisiRef.current = sat ?? null;
      if (!sat) setChoisi(null);
      else { setPanneau("infos"); mettreAJourSatellites(); }
    };
    rendu.domElement.addEventListener("pointerdown", appui);
    rendu.domElement.addEventListener("pointerup", relache);

    const redimensionner = () => {
      camera.aspect = boite.clientWidth / boite.clientHeight;
      camera.updateProjectionMatrix();
      rendu.setSize(boite.clientWidth, boite.clientHeight);
    };
    window.addEventListener("resize", redimensionner);

    // Boucle d'affichage (+ placement des étiquettes).
    const v = new THREE.Vector3();
    let image = 0;
    const boucle = () => {
      image = requestAnimationFrame(boucle);
      controles.update();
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
    boucle();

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
    };

    return () => {
      cancelAnimationFrame(image);
      clearInterval(tictac);
      window.removeEventListener("resize", redimensionner);
      controles.dispose();
      rendu.dispose();
      for (const e of etiquettes) e.el.remove();
      boite.removeChild(rendu.domElement);
    };
  }, []);

  useEffect(() => {
    const boite = conteneur.current as (HTMLDivElement & { majPas?: (l: Lancement[]) => void }) | null;
    if (lancements && boite?.majPas) boite.majPas(lancements);
  }, [lancements]);

  const enVol = lancements?.find((l) => l.enVol);
  const choisirSat = (sat: Satellite) => { choisiRef.current = sat; setPanneau("infos"); };

  return (
    <div className="espace">
      <div ref={conteneur} className="espace-scene" />
      <div ref={calqueEtiquettes} className="espace-etiquettes" />
      <div className="espace-haut">
        <button type="button" className="filtre" onClick={surFermer}>← Carte</button>
        <button type="button" className={`filtre ${panneau === "lancements" ? "actif" : ""}`} onClick={() => setPanneau((p) => (p === "lancements" ? null : "lancements"))}>
          🚀 Lancements{enVol ? " (en vol)" : ""}
        </button>
        {GROUPES.map((g) => (
          <button key={g.id} type="button" className={`filtre ${groupes[g.id] ? "actif" : ""}`} aria-pressed={groupes[g.id]}
            onClick={() => setGroupes((x) => ({ ...x, [g.id]: !x[g.id] }))}>
            <span style={{ color: g.couleur }}>●</span> {g.nom}
          </button>
        ))}
        {satellites.some((s) => s.id === 25544) && (
          <button type="button" className="filtre" onClick={() => choisirSat(satellites.find((s) => s.id === 25544)!)}>🛰 Suivre l&apos;ISS</button>
        )}
      </div>
      <p className="espace-note">
        {satellites.filter((s) => groupes[s.groupe]).length} satellites en direct · {lune}
        {erreur ? ` · ${erreur}` : ""}
        <br />Glisse pour tourner, pince pour zoomer, touche un point pour voir le satellite. Distances raccourcies, directions réelles.
      </p>

      {panneau === "infos" && choisi && (
        <aside className="espace-panneau">
          <button className="fiche-fermer" onClick={() => { choisiRef.current = null; setChoisi(null); setPanneau(null); }} aria-label="Fermer">×</button>
          <h2>{choisi.sat.nom}</h2>
          <dl>
            <dt>Altitude</dt><dd>{Math.round(choisi.pos.altitudeKm).toLocaleString("fr-FR")} km</dd>
            <dt>Vitesse</dt><dd>{choisi.pos.vitesseKms.toFixed(2).replace(".", ",")} km/s ({Math.round(choisi.pos.vitesseKms * 3600).toLocaleString("fr-FR")} km/h)</dd>
            <dt>Au-dessus de</dt><dd>{choisi.pos.latitude.toFixed(1)}°, {choisi.pos.longitude.toFixed(1)}°</dd>
            <dt>Un tour</dt><dd>{Math.round((2 * Math.PI) / choisi.sat.satrec.no)} min</dd>
            <dt>N° NORAD</dt><dd>{choisi.sat.id}</dd>
          </dl>
          <p className="fiche-note fiche-petit">Position calculée à partir des éléments orbitaux de CelesTrak (mis à jour plusieurs fois par jour).</p>
        </aside>
      )}

      {panneau === "lancements" && (
        <aside className="espace-panneau">
          <button className="fiche-fermer" onClick={() => setPanneau(null)} aria-label="Fermer">×</button>
          <h2>Prochains lancements</h2>
          {lancements === null && <p className="fiche-note">Chargement…</p>}
          {lancements?.length === 0 && <p className="fiche-note">Lancements indisponibles pour l&apos;instant.</p>}
          <ul className="liste-lancements">
            {lancements?.slice(0, 8).map((l) => (
              <li key={l.id} className={l.enVol ? "en-vol" : ""}>
                <strong>{l.nom}</strong>
                <span>{l.enVol ? "🔴 En vol" : l.statut} · {compteARebours(l.date)} ({new Date(l.date).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})</span>
                <span>{[l.operateur, l.lieu].filter(Boolean).join(" · ")}{l.orbite ? ` · orbite ${l.orbite}` : ""}</span>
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
        Image : EOxCloudless 2025 (EOX, Copernicus Sentinel) · Satellites : CelesTrak · Astres : astronomy-engine · Lancements : The Space Devs
      </p>
    </div>
  );
}
