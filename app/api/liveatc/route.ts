// Route serveur : /api/liveatc?icao=EHAM,LSZH → LiveATC a-t-il un flux radio pour ces aéroports ?
// Réponse : { couverture: { EHAM: true, LSZH: false, XXXX: null } } (null = pas pu vérifier).
// On lit seulement la page de recherche publique de LiveATC (aucun son ne passe par Vigie).
// Résultat gardé 24 h (1 h si LiveATC n'a pas répondu) pour rester très discret.
import { NextResponse } from "next/server";
import { noterSource } from "@/lib/etat-sources.ts";
import { adresseLiveAtc, codeOaciValide, lirePageLiveAtc } from "@/lib/liveatc.ts";

export const dynamic = "force-dynamic";

const MAX_CODES = 12;
const cache = new Map<string, { date: number; couvert: boolean | null }>();
const ENTETES = { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" };

async function verifier(icao: string): Promise<boolean | null> {
  const enCache = cache.get(icao);
  const duree = enCache?.couvert === null ? 3_600_000 : 86_400_000;
  if (enCache && Date.now() - enCache.date < duree) return enCache.couvert;
  let couvert: boolean | null = null;
  try {
    const r = await fetch(adresseLiveAtc(icao), { signal: AbortSignal.timeout(10_000), cache: "no-store", headers: ENTETES });
    if (!r.ok) throw new Error(`LiveATC a répondu ${r.status}`);
    couvert = lirePageLiveAtc(await r.text());
    if (couvert === null) throw new Error("page LiveATC non comprise");
    noterSource("liveatc", true);
  } catch (e) {
    noterSource("liveatc", false, e instanceof Error ? e.message : String(e));
    // Mieux vaut l'ancien résultat que rien.
    if (enCache && enCache.couvert !== null) return enCache.couvert;
  }
  if (cache.size > 2000) cache.clear();
  cache.set(icao, { date: Date.now(), couvert });
  return couvert;
}

export async function GET(requete: Request) {
  const codes = [...new Set((new URL(requete.url).searchParams.get("icao") ?? "")
    .toUpperCase().split(",").map((c) => c.trim()).filter(codeOaciValide))].slice(0, MAX_CODES);
  if (codes.length === 0) return NextResponse.json({ erreur: "Code OACI invalide." }, { status: 400 });
  const couverture: Record<string, boolean | null> = {};
  if (process.env.ADSB_DEMO === "1") {
    // Démo : quelques grands aéroports « couverts » pour voir l'affichage.
    for (const c of codes) couverture[c] = ["EHAM", "LSZH", "LSGG", "EBBR", "EGLL", "KJFK"].includes(c);
    return NextResponse.json({ couverture });
  }
  // 4 demandes à la fois au plus, pour ne pas charger LiveATC.
  for (let i = 0; i < codes.length; i += 4) {
    const lot = codes.slice(i, i + 4);
    const res = await Promise.all(lot.map(verifier));
    lot.forEach((c, j) => { couverture[c] = res[j]; });
  }
  return NextResponse.json({ couverture });
}
