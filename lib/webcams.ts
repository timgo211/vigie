// Webcams publiques en direct près d'un lieu (aéroport, port, gare).
// Source : Windy Webcams (https://api.windy.com/webcams), clé gratuite.
// Offre gratuite : les adresses des images expirent au bout de 10 minutes,
// et chaque webcam affichée doit renvoyer vers sa page sur Windy.
// Ce fichier ne contient que la logique (testable sans réseau).

export type Webcam = {
  id: string;
  titre: string;
  ville: string | null;
  latitude: number;
  longitude: number;
  /** Image actuelle (aperçu). */
  image: string;
  /** Page Windy de la webcam (lien obligatoire), avec le direct ou le timelapse. */
  page: string;
};

/** Windy écrit "unknown" quand il n'a pas l'information. */
function texte(v: unknown): string | null {
  return typeof v === "string" && v.trim() && v.trim().toLowerCase() !== "unknown" ? v.trim() : null;
}

/** L'adresse de recherche des webcams autour d'un point (rayon en km, 250 au plus). */
export function adresseWebcams(lat: number, lon: number, rayonKm: number, combien = 6): string {
  return `https://api.windy.com/webcams/api/v3/webcams?nearby=${lat.toFixed(3)},${lon.toFixed(3)},${Math.min(250, rayonKm)}&limit=${combien}&include=images,location,urls`;
}

/** Lit la réponse de Windy (les webcams sans image ou sans position sont ignorées). */
export function convertirWebcams(reponse: unknown): Webcam[] {
  const liste = (reponse as { webcams?: unknown[] } | null)?.webcams;
  if (!Array.isArray(liste)) return [];
  const webcams: Webcam[] = [];
  for (const w of liste as {
    webcamId?: number | string; title?: string; status?: string;
    images?: { current?: { preview?: string } };
    location?: { city?: string; latitude?: number; longitude?: number };
    urls?: { detail?: string };
  }[]) {
    const image = w.images?.current?.preview;
    const lat = Number(w.location?.latitude), lon = Number(w.location?.longitude);
    if (w.webcamId === undefined || !image || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (w.status && w.status !== "active") continue;
    webcams.push({
      id: String(w.webcamId),
      titre: texte(w.title) ?? "Webcam",
      ville: texte(w.location?.city),
      latitude: lat,
      longitude: lon,
      image,
      page: texte(w.urls?.detail) ?? `https://www.windy.com/webcams/${w.webcamId}`,
    });
  }
  return webcams;
}
