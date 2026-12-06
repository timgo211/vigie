// Le dessin des satellites dans la vue Espace.
//
// - Pour la masse (jusqu'à 12 000 satellites avec Starlink), un seul nuage de
//   points très léger, mais chaque point est dessiné comme un petit satellite
//   (un corps et deux panneaux solaires) au lieu d'un carré.
// - Pour les objets célèbres (ISS, Hubble, Tiangong), de vraies petites maquettes
//   en 3D, éclairées par le Soleil, qui gardent la même taille à l'écran.
import * as THREE from "three";

/**
 * L'image d'un petit satellite (corps + 2 panneaux), en gris clair : la couleur
 * du groupe la teinte (PointsMaterial multiplie l'image par la couleur du point).
 */
export function imageSatellite(): THREE.Texture {
  const t = 64;
  const c = document.createElement("canvas");
  c.width = c.height = t;
  const g = c.getContext("2d");
  if (g) {
    // Les bras qui tiennent les panneaux.
    g.fillStyle = "#cbd5e1";
    g.fillRect(10, 30, 44, 4);
    // Les deux panneaux solaires, avec leur quadrillage.
    for (const x of [2, 42]) {
      g.fillStyle = "#e2e8f0";
      g.fillRect(x, 20, 20, 24);
      g.strokeStyle = "#64748b";
      g.lineWidth = 1.5;
      for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(x + (20 * i) / 3, 20); g.lineTo(x + (20 * i) / 3, 44); g.stroke(); }
      g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 20, 32); g.stroke();
    }
    // Le corps, plus clair.
    g.fillStyle = "#ffffff";
    g.fillRect(25, 22, 14, 20);
    g.strokeStyle = "#94a3b8";
    g.strokeRect(25, 22, 14, 20);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Taille des points (en pixels) selon le recul de la caméra et le nombre affiché. */
export function taillePoints(distanceCamera: number, nombre: number): number {
  const base = nombre > 3000 ? 9 : 14; // Starlink : plus petits pour ne pas tout couvrir
  return Math.min(base * 2.2, Math.max(base, (base * 6) / Math.max(1, distanceCamera)));
}

const matPanneau = () => new THREE.MeshPhongMaterial({ color: "#1e3a8a", emissive: "#0b1a44", specular: "#93c5fd", shininess: 60, side: THREE.DoubleSide });
const matOr = () => new THREE.MeshPhongMaterial({ color: "#d4a73a", emissive: "#3a2a08", shininess: 80 });
const matArgent = () => new THREE.MeshPhongMaterial({ color: "#e5e7eb", emissive: "#1f2937", shininess: 90 });
const matBlanc = () => new THREE.MeshPhongMaterial({ color: "#f8fafc", emissive: "#1e293b", shininess: 30 });

const boite = (l: number, h: number, p: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), m);
  b.position.set(x, y, z);
  return b;
};
/** Un cylindre couché le long de l'axe choisi. */
const tube = (r: number, l: number, m: THREE.Material, axe: "x" | "z", x = 0, y = 0, z = 0) => {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 16), m);
  if (axe === "x") c.rotation.z = Math.PI / 2; else c.rotation.x = Math.PI / 2;
  c.position.set(x, y, z);
  return c;
};

/**
 * La Station spatiale internationale : la grande poutre, ses 8 ailes de panneaux
 * solaires dorés et bleus, les radiateurs blancs et les modules habités au centre.
 * Dimensions relatives (la poutre fait 1 de long).
 */
function maquetteIss(): THREE.Group {
  const g = new THREE.Group();
  const panneau = matPanneau(), or = matOr(), argent = matArgent(), blanc = matBlanc();
  g.add(boite(1, 0.03, 0.03, argent)); // la poutre
  // 4 paires d'ailes : à gauche et à droite, chacune avec 2 panneaux de part et d'autre de la poutre.
  for (const x of [-0.46, -0.36, 0.36, 0.46]) {
    for (const z of [-0.22, 0.22]) {
      g.add(boite(0.075, 0.004, 0.36, panneau, x, 0, z));
      g.add(boite(0.075, 0.006, 0.01, or, x, 0, z + (z > 0 ? -0.18 : 0.18))); // la base dorée
    }
  }
  // Les radiateurs blancs, près du centre.
  for (const x of [-0.18, 0.18]) g.add(boite(0.05, 0.004, 0.2, blanc, x, -0.04, 0.12));
  // Les modules habités, perpendiculaires à la poutre.
  g.add(tube(0.035, 0.42, argent, "z", 0, -0.05, 0.02));
  g.add(tube(0.03, 0.16, blanc, "x", 0, -0.05, -0.12));
  g.add(tube(0.03, 0.16, blanc, "x", 0, -0.05, 0.14));
  // Les panneaux russes, plus petits, au bout des modules.
  for (const x of [-0.12, 0.12]) g.add(boite(0.16, 0.004, 0.05, panneau, x, -0.05, 0.22));
  return g;
}

/** Le télescope Hubble : un tube argenté, son ouverture sombre et ses 2 panneaux. */
function maquetteHubble(): THREE.Group {
  const g = new THREE.Group();
  const argent = matArgent();
  g.add(tube(0.12, 0.62, argent, "z"));
  g.add(tube(0.13, 0.14, matOr(), "z", 0, 0, -0.32)); // l'arrière (instruments)
  const ouverture = new THREE.Mesh(new THREE.CircleGeometry(0.11, 24), new THREE.MeshBasicMaterial({ color: "#0f172a" }));
  ouverture.position.z = 0.311;
  g.add(ouverture);
  for (const x of [-0.36, 0.36]) {
    g.add(boite(0.48, 0.006, 0.17, matPanneau(), x, 0, -0.02));
    g.add(boite(0.12, 0.012, 0.012, argent, x > 0 ? 0.14 : -0.14, 0, -0.02)); // les bras
  }
  return g;
}

/** La station chinoise Tiangong : 3 modules en T et de grandes ailes. */
function maquetteTiangong(): THREE.Group {
  const g = new THREE.Group();
  const blanc = matBlanc(), panneau = matPanneau();
  g.add(tube(0.07, 0.5, blanc, "z"));            // le module central Tianhe
  g.add(tube(0.065, 0.55, blanc, "x", 0, 0, 0.3)); // les deux laboratoires, en travers
  g.add(boite(0.04, 0.04, 0.04, matArgent(), 0, 0, 0.3));
  for (const x of [-0.55, 0.55]) g.add(boite(0.5, 0.005, 0.12, panneau, x, 0, 0.3));
  for (const x of [-0.24, 0.24]) g.add(boite(0.36, 0.005, 0.09, panneau, x, 0, -0.12));
  return g;
}

/** Les maquettes détaillées, par numéro NORAD. */
export const MAQUETTES: Record<number, { nom: string; creer: () => THREE.Group; echelle: number }> = {
  25544: { nom: "ISS", creer: maquetteIss, echelle: 1 },
  20580: { nom: "Hubble", creer: maquetteHubble, echelle: 0.6 },
  48274: { nom: "Tiangong", creer: maquetteTiangong, echelle: 0.75 },
};

/**
 * Place une maquette : le dessus regarde vers l'espace (dos à la Terre) et sa
 * taille suit le recul de la caméra, pour rester visible sans masquer la Terre.
 */
export function placerMaquette(m: THREE.Object3D, position: [number, number, number], camera: THREE.Camera, echelle: number) {
  m.position.set(...position);
  const haut = m.position.clone().normalize();
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), haut);
  const d = m.position.distanceTo(camera.position);
  m.scale.setScalar(Math.max(0.004, d * 0.065 * echelle));
}
