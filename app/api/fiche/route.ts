// Route serveur : /api/fiche?genre=modele&code=A20N, /api/fiche?genre=compagnie&code=AFR
// ou /api/fiche?genre=sujet&code=navire-cargo (liste fermée : SUJETS_WIKI et services de trains connus)
// Descriptif et photo pour les fiches des statistiques (Wikipédia, adsbdb.com pour les compagnies).
import { NextResponse } from "next/server";
import { sujetWiki, adresseWiki, codeValide, completerPhoto, convertirCompagnie, convertirWiki, recherchesWiki, type FicheStats } from "@/lib/fiche-stats.ts";
import { NOMS_COMPAGNIES, NOMS_TYPES_AVION } from "@/lib/filtres.ts";
import { limiter } from "@/lib/securite.ts";

export const dynamic = "force-dynamic";

const AGENT = "Vigie/1.0 (+https://github.com/timgo211/vigie)";
const API_ADSBDB = process.env.ADSBDB_API_URL ?? "https://api.adsbdb.com";
const MODE_DEMO = process.env.ADSB_DEMO === "1";
/** Un article ou une compagnie change rarement : on garde la fiche 1 jour. */
const CACHE_MS = 24 * 3_600_000;
const cache = new Map<string, { date: number; fiche: FicheStats }>();

async function lireJSON(adresse: string): Promise<unknown> {
  try {
    const r = await fetch(adresse, { signal: AbortSignal.timeout(6_000), cache: "no-store", headers: { "User-Agent": AGENT } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function chercherWiki(genre: FicheStats["genre"], nom: string) {
  const titreAnglais = genre === "sujet" ? sujetWiki(nom)?.en ?? nom : nom;
  for (const { langue, demande } of recherchesWiki(genre, nom)) {
    const resume = convertirWiki(await lireJSON(adresseWiki(langue, demande)));
    if (!resume) continue;
    // Article français sans image (souvent le cas des compagnies) : on prend celle de l'article anglais.
    if (!resume.photo && langue === "fr") return completerPhoto(resume, convertirWiki(await lireJSON(adresseWiki("en", { titre: titreAnglais }))));
    return resume;
  }
  return null;
}

export async function GET(requete: Request) {
  const refus = limiter(requete, "fiche", 60, 60_000);
  if (refus) return refus;
  const params = new URL(requete.url).searchParams;
  const genre = params.get("genre") ?? "";
  const brut = params.get("code") ?? "";
  // Les sujets sont en minuscules (navire-cargo), les codes d'avions et de compagnies en majuscules.
  const code = genre === "sujet" ? brut.toLowerCase() : brut.toUpperCase();
  if (!codeValide(genre, code)) return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  if (MODE_DEMO) {
    const { ficheExemple } = await import("@/lib/exemple-fiche.ts");
    return NextResponse.json({ fiche: ficheExemple(genre, code) });
  }
  const cle = `${genre}/${code}`;
  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.date < CACHE_MS) return NextResponse.json({ fiche: enCache.fiche });

  let fiche: FicheStats;
  if (genre === "sujet") {
    fiche = { genre, code, nom: sujetWiki(code)!.nom, wiki: await chercherWiki(genre, code) };
  } else if (genre === "modele") {
    const nom = NOMS_TYPES_AVION[code] ?? code;
    fiche = { genre, code, nom, wiki: await chercherWiki(genre, nom) };
  } else {
    const compagnie = convertirCompagnie(await lireJSON(`${API_ADSBDB}/v0/airline/${code}`));
    const nom = compagnie?.nom ?? NOMS_COMPAGNIES[code] ?? code;
    fiche = {
      genre, code, nom, pays: compagnie?.pays ?? null, iata: compagnie?.iata ?? null, indicatifRadio: compagnie?.indicatifRadio ?? null,
      wiki: nom === code ? null : await chercherWiki(genre, nom),
    };
  }
  // On ne garde en cache que les fiches complètes (une panne passagère sera réessayée).
  if (fiche.wiki) {
    cache.set(cle, { date: Date.now(), fiche });
    if (cache.size > 500) cache.clear();
  }
  return NextResponse.json({ fiche });
}
