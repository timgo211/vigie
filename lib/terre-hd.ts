// Terre plus nette quand on zoome dans la vue Espace.
//
// L'image de base de la Terre est petite (1 024 × 512, légère à charger). Quand
// on s'approche, on télécharge seulement le morceau regardé, en tuiles
// satellite plus fines (EOxCloudless, niveau 4 à 8), qu'on pose sur un bout de
// sphère juste au-dessus de la Terre. On ne recharge que si on s'est déplacé.
import * as THREE from "three";

export type Morceau = { latMin: number; latMax: number; lonMin: number; lonMax: number; zoom: number };

const TUILE = 256;
const TUILES_MAX = 48;

/** Le morceau à charger pour une caméra à `distance` (rayons terrestres) au-dessus de (lat, lon). */
export function morceauPour(lat: number, lon: number, distance: number): Morceau | null {
  if (distance > 3) return null; // de loin, l'image de base suffit
  // Demi-largeur vue (degrés) : plus on est près, plus elle est petite.
  const demi = Math.min(40, Math.max(2.5, (distance - 1) * 22));
  // Niveau de tuiles : environ 5 tuiles sur la largeur du morceau.
  let zoom = Math.round(Math.log2((5 * 360) / (2 * demi)));
  zoom = Math.min(8, Math.max(4, zoom));
  const latMin = Math.max(-84, lat - demi), latMax = Math.min(84, lat + demi);
  const lonMin = lon - demi * 1.4, lonMax = lon + demi * 1.4;
  // Pas plus de 48 tuiles : sinon un niveau de moins.
  while (zoom > 4 && compterTuiles({ latMin, latMax, lonMin, lonMax, zoom }) > TUILES_MAX) zoom--;
  return { latMin, latMax, lonMin, lonMax, zoom };
}

const yMerc = (lat: number, z: number) => (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * 2 ** z;

function compterTuiles(m: Morceau): number {
  const nx = Math.ceil(((m.lonMax - m.lonMin) / 360) * 2 ** m.zoom) + 1;
  const ny = Math.floor(yMerc(m.latMin, m.zoom)) - Math.floor(yMerc(m.latMax, m.zoom)) + 1;
  return nx * ny;
}

/** Le nouveau morceau est-il assez différent de l'ancien pour être rechargé ? */
export function aRecharger(ancien: Morceau | null, nouveau: Morceau | null): boolean {
  if (!nouveau) return false;
  if (!ancien || ancien.zoom !== nouveau.zoom) return true;
  const demi = (ancien.latMax - ancien.latMin) / 2;
  const dLat = Math.abs((ancien.latMin + ancien.latMax) / 2 - (nouveau.latMin + nouveau.latMax) / 2);
  const dLon = Math.abs((ancien.lonMin + ancien.lonMax) / 2 - (nouveau.lonMin + nouveau.lonMax) / 2);
  return dLat > demi / 3 || dLon > demi / 2;
}

/** Télécharge les tuiles du morceau et les remet en projection lat/lon (comme la sphère). */
export async function textureMorceau(m: Morceau, signal?: AbortSignal): Promise<THREE.Texture | null> {
  const z = m.zoom, n = 2 ** z;
  const yHaut = Math.floor(yMerc(m.latMax, z)), yBas = Math.floor(yMerc(m.latMin, z));
  const pxParDegre = (n * TUILE) / 360;
  const largeur = Math.min(4096, Math.round((m.lonMax - m.lonMin) * pxParDegre));
  const hauteur = Math.min(4096, Math.round((m.latMax - m.latMin) * pxParDegre));
  // Les tuiles, dans une image Mercator intermédiaire.
  const colonnes = Math.ceil(((m.lonMax - m.lonMin) / 360) * n) + 1;
  const x0 = Math.floor(((m.lonMin + 180) / 360) * n);
  const merc = document.createElement("canvas");
  merc.width = colonnes * TUILE;
  merc.height = (yBas - yHaut + 1) * TUILE;
  const g = merc.getContext("2d");
  if (!g) return null;
  const charges: Promise<void>[] = [];
  for (let i = 0; i < colonnes; i++) for (let y = yHaut; y <= yBas; y++) {
    const x = (((x0 + i) % n) + n) % n;
    charges.push(new Promise((ok) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => { g.drawImage(img, i * TUILE, (y - yHaut) * TUILE); ok(); };
      img.onerror = () => ok(); // une tuile manquante n'empêche pas le reste
      img.src = `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/${z}/${y}/${x}.jpg`;
    }));
  }
  await Promise.all(charges);
  if (signal?.aborted) return null;
  // Mercator → lat/lon, ligne par ligne.
  const sortie = document.createElement("canvas");
  sortie.width = largeur;
  sortie.height = hauteur;
  const s = sortie.getContext("2d")!;
  const decalageX = ((m.lonMin + 180) / 360) * n * TUILE - x0 * TUILE;
  const largeurSource = ((m.lonMax - m.lonMin) / 360) * n * TUILE;
  for (let ligne = 0; ligne < hauteur; ligne++) {
    const lat = m.latMax - ((ligne + 0.5) / hauteur) * (m.latMax - m.latMin);
    const ySource = (yMerc(lat, z) - yHaut) * TUILE;
    s.drawImage(merc, decalageX, Math.floor(ySource), largeurSource, 1, 0, ligne, largeur, 1);
  }
  const t = new THREE.CanvasTexture(sortie);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Le bout de sphère qui porte le morceau (mêmes coordonnées que la sphère de la Terre de three.js). */
export function geometrieMorceau(m: Morceau, rayon = 1.0006): THREE.SphereGeometry {
  const phiStart = ((m.lonMin + 180) / 360) * Math.PI * 2;
  const phiLength = ((m.lonMax - m.lonMin) / 360) * Math.PI * 2;
  const thetaStart = ((90 - m.latMax) / 180) * Math.PI;
  const thetaLength = ((m.latMax - m.latMin) / 180) * Math.PI;
  return new THREE.SphereGeometry(rayon, 48, 48, phiStart, phiLength, thetaStart, thetaLength);
}

/** Latitude et longitude sous la caméra, dans le repère de la Terre (qui tourne). */
export function sousLaCamera(terre: THREE.Object3D, camera: THREE.Camera): { lat: number; lon: number } {
  const p = terre.worldToLocal(camera.position.clone()).normalize();
  const lat = (Math.asin(Math.max(-1, Math.min(1, p.y))) * 180) / Math.PI;
  const phi = Math.atan2(p.z, -p.x); // sphère de three.js : x = -cos(phi)·sin(theta), z = sin(phi)·sin(theta)
  let lon = (phi / (Math.PI * 2)) * 360 - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return { lat, lon };
}
