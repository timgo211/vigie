// Route serveur : /api/liveatc?icao=EHAM&lat=52.3&lon=4.76
// → { couvert: true|false|null, proches: [aéroports couverts les plus proches] }
// (couvert = null : catalogue indisponible, on ne sait pas).
//
// LiveATC protège son site contre les serveurs (Cloudflare) : on ne le contourne pas.
// À la place, on lit le catalogue public « omarchy-liveatc-feeds » (licence MIT,
// données des flux © LiveATC.net), refait chaque jour à partir de l'index de LiveATC.
// Aucun son ne passe par Vigie : le bouton ouvre la page de LiveATC.
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { lireCatalogue, plusProchesCouverts, type StationAtc } from "@/lib/liveatc.ts";

export const dynamic = "force-dynamic";

const ADRESSES = [
  "https://raw.githubusercontent.com/WhiskeyTuesday/omarchy-liveatc-feeds/main/stations.json",
  "https://whiskeytuesday.github.io/omarchy-liveatc-feeds/stations.json",
];
const CACHE_MS = 24 * 3_600_000;
const ENTETES = { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" };
let catalogue: { date: number; stations: StationAtc[]; codes: Set<string> } | null = null;
let dernierEchec = 0;

async function chargerCatalogue(): Promise<typeof catalogue> {
  if (catalogue && Date.now() - catalogue.date < CACHE_MS) return catalogue;
  // Après un échec, on attend 10 minutes avant de réessayer.
  if (Date.now() - dernierEchec < 10 * 60_000) return catalogue;
  let erreur = "";
  for (const url of ADRESSES) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15_000), cache: "no-store", headers: ENTETES });
      if (!r.ok) throw new Error(`${new URL(url).host} a répondu ${r.status}`);
      const stations = lireCatalogue(await r.json());
      if (stations.length < 100) throw new Error(`catalogue trop petit (${stations.length})`);
      catalogue = { date: Date.now(), stations, codes: new Set(stations.map((s) => s.icao)) };
      noterSource("liveatc", true);
      return catalogue;
    } catch (e) {
      erreur += (erreur ? " ; " : "") + (e instanceof Error ? e.message : String(e));
    }
  }
  dernierEchec = Date.now();
  noterSource("liveatc", false, erreur);
  return catalogue; // l'ancien catalogue, s'il existe, vaut mieux que rien
}

export async function GET(requete: Request) {
  const params = new URL(requete.url).searchParams;
  const icao = (params.get("icao") ?? "").trim().toUpperCase();
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  if (params.get("lat") === null || params.get("lon") === null || !/^[A-Z0-9]{3,4}$/.test(icao) || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return NextResponse.json({ erreur: "Paramètres invalides (icao, lat, lon)." }, { status: 400 });
  }
  let cat = catalogue;
  if (process.env.ADSB_DEMO === "1") {
    const { stationsAtcExemple } = await import("@/lib/exemple-sources.ts");
    const stations = stationsAtcExemple();
    cat = { date: Date.now(), stations, codes: new Set(stations.map((s) => s.icao)) };
  } else {
    cat = await chargerCatalogue();
  }
  if (!cat) return NextResponse.json({ couvert: null, proches: [] });
  const couvert = cat.codes.has(icao);
  const proches = couvert ? [] : plusProchesCouverts(cat.stations, { latitude: lat, longitude: lon }, icao)
    .map((s) => ({ icao: s.icao, nom: s.nom, distance: Math.round(s.distance * 10) / 10 }));
  return NextResponse.json({ couvert, proches });
}
