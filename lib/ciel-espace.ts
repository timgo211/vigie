// Réalité augmentée : où sont le Soleil, la Lune, les planètes et les stations spatiales
// dans le ciel, vus depuis chez toi. Ce fichier ne contient que les calculs.
import * as Astronomy from "astronomy-engine";
import { ecartAzimut } from "./ciel.ts";

/** Un objet repéré dans le ciel (azimut : 0 = nord ; élévation : 0 = horizon). */
export type ObjetCiel = { id: string; nom: string; emoji: string; azimut: number; elevation: number; detail: string };

const ASTRES: [Astronomy.Body, string, string][] = [
  [Astronomy.Body.Sun, "Soleil", "☀️"],
  [Astronomy.Body.Moon, "Lune", "🌙"],
  [Astronomy.Body.Mercury, "Mercure", "🪐"],
  [Astronomy.Body.Venus, "Vénus", "🪐"],
  [Astronomy.Body.Mars, "Mars", "🪐"],
  [Astronomy.Body.Jupiter, "Jupiter", "🪐"],
  [Astronomy.Body.Saturn, "Saturne", "🪐"],
];

/** Le Soleil, la Lune et les planètes visibles à l'œil nu, vus depuis le lieu. */
export function astresDansLeCiel(latitude: number, longitude: number, date: Date): ObjetCiel[] {
  const observateur = new Astronomy.Observer(latitude, longitude, 0);
  return ASTRES.map(([corps, nom, emoji]) => {
    const eq = Astronomy.Equator(corps, date, observateur, true, true);
    const hor = Astronomy.Horizon(date, observateur, eq.ra, eq.dec, "normal");
    const distance = eq.dist * 149_597_870.7; // unités astronomiques → km
    const detail = corps === Astronomy.Body.Moon
      ? `${Math.round(distance).toLocaleString("fr-FR")} km`
      : `${(eq.dist).toFixed(2).replace(".", ",")} fois la distance Terre-Soleil`;
    return { id: `astre-${nom}`, nom, emoji, azimut: hor.azimuth, elevation: hor.altitude, detail };
  });
}

export type ObjetVu = ObjetCiel & { dx: number; dy: number; ecart: number };

/** Les objets dans le champ de l'appareil photo, avec leur décalage par rapport au centre (degrés). */
export function objetsDansLeChamp(objets: ObjetCiel[], regard: { azimut: number; elevation: number }, champ = 60): ObjetVu[] {
  const vus: ObjetVu[] = [];
  for (const o of objets) {
    if (o.elevation < -5) continue;
    const dx = ecartAzimut(o.azimut, regard.azimut);
    const dy = o.elevation - regard.elevation;
    if (Math.abs(dx) > champ / 2 || Math.abs(dy) > champ / 2) continue;
    vus.push({ ...o, dx, dy, ecart: Math.hypot(dx, dy) });
  }
  return vus.sort((a, b) => a.ecart - b.ecart);
}
