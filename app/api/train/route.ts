// Route serveur : /api/train?id=<identifiant Transitous du voyage>
// Renvoie les détails d'un train : opérateur, tous ses arrêts avec heures,
// retards et voies, alertes, et le tracé complet de la voie (source : Transitous).
import { NextResponse } from "next/server";
import { convertirDetailsTrain, type DetailsTrain } from "@/lib/trains-monde.ts";
import { AGENT } from "@/lib/sources-trains-monde.ts";

export const dynamic = "force-dynamic";

const API = process.env.TRANSITOUS_API_URL ?? "https://api.transitous.org";
const MODE_DEMO = process.env.TRAINS_DEMO === "1";
const CACHE_MS = 60_000;
const cache = new Map<string, { date: number; details: DetailsTrain | null }>();

export async function GET(requete: Request) {
  const id = new URL(requete.url).searchParams.get("id") ?? "";
  if (!id || id.length > 300) return NextResponse.json({ erreur: "Identifiant invalide." }, { status: 400 });
  if (MODE_DEMO) {
    const maintenant = Date.now();
    return NextResponse.json({
      details: {
        operateur: "SNCF Voyageurs", ligne: "Paris - Rouen - Le Havre", direction: "Rouen Rive Droite",
        origine: "Paris Saint-Lazare", terminus: "Rouen Rive Droite", supprime: false, velos: true, alertes: [],
        arrets: [
          { nom: "Paris Saint-Lazare", heure: maintenant - 20 * 60_000, retardMin: 4, voie: "21", supprime: false, longitude: 2.325, latitude: 48.876 },
          { nom: "Mantes-la-Jolie", heure: maintenant + 10 * 60_000, retardMin: 4, voie: "2", supprime: false, longitude: 1.703, latitude: 48.99 },
          { nom: "Vernon - Giverny", heure: maintenant + 25 * 60_000, retardMin: 4, voie: null, supprime: false, longitude: 1.479, latitude: 49.093 },
          { nom: "Rouen Rive Droite", heure: maintenant + 50 * 60_000, retardMin: 3, voie: "4", supprime: false, longitude: 1.094, latitude: 49.449 },
        ],
        trace: [[2.325, 48.876], [2.0, 48.99], [1.703, 48.99], [1.479, 49.093], [1.5, 49.1], [1.094, 49.449]],
      } satisfies DetailsTrain,
    });
  }
  const enCache = cache.get(id);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json({ details: enCache.details });
  try {
    const reponse = await fetch(`${API}/api/v6/trip?tripId=${encodeURIComponent(id)}&detailedLegs=true`, {
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
      headers: { "User-Agent": AGENT },
    });
    if (!reponse.ok) throw new Error(`Transitous a répondu ${reponse.status}`);
    const details = convertirDetailsTrain(await reponse.json());
    cache.set(id, { date: Date.now(), details });
    if (cache.size > 300) cache.clear();
    return NextResponse.json({ details });
  } catch (e) {
    console.error("Transitous (train) :", e);
    return NextResponse.json({ erreur: "Détails du train indisponibles." }, { status: 502 });
  }
}
