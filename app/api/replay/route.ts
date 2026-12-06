// /api/replay?lat=..&lon=.. : les photos des 24 dernières heures autour d'un lieu
// de veille (enregistrées toutes les 5 minutes par la veille).
import { limiter, lireJson } from "@/lib/securite.ts";
import { NextResponse } from "next/server";
import { lieuReplay } from "@/lib/replay.ts";
import { ajouterLieuReplay, journee, lieuxReplay, retirerLieuReplay } from "@/lib/stockage-replay.ts";
import { stockageDurable } from "@/lib/boite.ts";

export const dynamic = "force-dynamic";

export async function GET(requete: Request) {
  const p = new URL(requete.url).searchParams;
  const latitude = Number(p.get("lat")), longitude = Number(p.get("lon"));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return NextResponse.json({ erreur: "Lieu invalide." }, { status: 400 });
  }
  if (process.env.ADSB_DEMO === "1") {
    const { replayExemple } = await import("@/lib/exemple-replay.ts");
    return NextResponse.json({ instantanes: replayExemple(latitude, longitude) });
  }
  if (!stockageDurable()) return NextResponse.json({ instantanes: [], raison: "pas de stockage" });
  return NextResponse.json({ instantanes: await journee(lieuReplay({ latitude, longitude })) });
}

/** Enregistrer un lieu pour le replay : { latitude, longitude, rayonKm } (POST) ou l'oublier (DELETE). */
export async function POST(requete: Request) {
  const refus = limiter(requete, "replay", 10, 10 * 60_000);
  if (refus) return refus;
  const c = (await lireJson(requete)) as { latitude?: unknown; longitude?: unknown; rayonKm?: unknown } | null;
  const latitude = Number(c?.latitude), longitude = Number(c?.longitude), rayonKm = Math.min(50, Math.max(5, Number(c?.rayonKm) || 30));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return NextResponse.json({ erreur: "Lieu invalide." }, { status: 400 });
  }
  if (process.env.ADSB_DEMO === "1") return NextResponse.json({ lieux: 1 });
  if (!stockageDurable()) return NextResponse.json({ erreur: "Pas de stockage sur ce serveur." }, { status: 503 });
  const lieux = await ajouterLieuReplay({ latitude: Number(latitude.toFixed(2)), longitude: Number(longitude.toFixed(2)), rayonKm });
  return NextResponse.json({ lieux: lieux.length });
}

export async function DELETE(requete: Request) {
  const refus = limiter(requete, "replay", 10, 10 * 60_000);
  if (refus) return refus;
  const p = new URL(requete.url).searchParams;
  const latitude = Number(p.get("lat")), longitude = Number(p.get("lon"));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return NextResponse.json({ erreur: "Lieu invalide." }, { status: 400 });
  if (stockageDurable()) await retirerLieuReplay({ latitude, longitude });
  return NextResponse.json({ ok: true, lieux: stockageDurable() ? (await lieuxReplay()).length : 0 });
}
