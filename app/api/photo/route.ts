// Route serveur : photo libre (Wikimedia Commons) d'un bateau ou d'un train, avec auteur et licence.
//   /api/photo?type=bateau&mmsi=227000001&imo=9241061
//   /api/photo?type=train&nom=TGV%20INOUI%206211&genre=Grande%20vitesse&operateur=SNCF
// Voir lib/photos-libres.ts pour le choix des sources.
import { NextResponse } from "next/server";
import {
  adresseCategorieCommons, adresseEntiteWikidata, adresseFichierCommons, adresseImageArticle, adresseWikidataNavire,
  convertirCommons, convertirEntiteWikidata, convertirImageArticle, convertirRechercheWikidata, imoValide, sujetsTrain,
  type PhotoLibre,
} from "@/lib/photos-libres.ts";
import { limiter } from "@/lib/securite.ts";

export const dynamic = "force-dynamic";

const AGENT = "Vigie/1.0 (+https://github.com/timgo211/vigie)";
/** Une photo change rarement : on garde la réponse 1 jour (1 h quand il n'y en a pas). */
const CACHE_MS = 24 * 3_600_000;
const CACHE_VIDE_MS = 3_600_000;
const cache = new Map<string, { date: number; photo: PhotoLibre | null }>();

async function lireJSON(adresse: string): Promise<unknown> {
  try {
    const r = await fetch(adresse, { signal: AbortSignal.timeout(6_000), cache: "no-store", headers: { "User-Agent": AGENT } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function photoBateau(mmsi: number, imo: number | null): Promise<PhotoLibre | null> {
  // 1. Les spotters rangent leurs photos dans la catégorie « IMO 1234567 ».
  if (imo !== null) {
    const photo = convertirCommons(await lireJSON(adresseCategorieCommons(`IMO ${imo}`)), `catégorie IMO ${imo}`);
    if (photo) return photo;
  }
  // 2. Wikidata : fiche du navire par IMO, sinon par MMSI → image ou catégorie Commons.
  const recherches: ["P458" | "P587", number][] = imo !== null ? [["P458", imo], ["P587", mmsi]] : [["P587", mmsi]];
  for (const [propriete, numero] of recherches) {
    const id = convertirRechercheWikidata(await lireJSON(adresseWikidataNavire(propriete, numero)));
    if (!id) continue;
    const { image, categorie } = convertirEntiteWikidata(await lireJSON(adresseEntiteWikidata(id)), id);
    if (image) {
      const photo = convertirCommons(await lireJSON(adresseFichierCommons(image)), `Wikidata ${id}`);
      if (photo) return photo;
    }
    if (categorie) {
      const photo = convertirCommons(await lireJSON(adresseCategorieCommons(categorie)), `catégorie ${categorie}`);
      if (photo) return photo;
    }
    return null;
  }
  return null;
}

async function photoTrain(sujets: ReturnType<typeof sujetsTrain>): Promise<PhotoLibre | null> {
  // Le service d'abord (TGV inOui…), puis le genre si son article n'a pas de vraie photo (carte, logo).
  for (const sujet of sujets) {
    for (const [langue, titre] of [["fr", sujet.fr], ["en", sujet.en]] as const) {
      const fichier = convertirImageArticle(await lireJSON(adresseImageArticle(langue, titre)));
      if (!fichier) continue;
      const photo = convertirCommons(await lireJSON(adresseFichierCommons(fichier)), sujet.nom, true);
      if (photo) return photo;
    }
  }
  return null;
}

export async function GET(requete: Request) {
  const refus = limiter(requete, "photo", 60, 60_000);
  if (refus) return refus;
  const params = new URL(requete.url).searchParams;
  const type = params.get("type");

  let cle: string;
  let chercher: () => Promise<PhotoLibre | null>;
  if (type === "bateau") {
    const mmsi = Number(params.get("mmsi"));
    const imoBrut = Number(params.get("imo") ?? "");
    const imo = imoValide(imoBrut) ? imoBrut : null;
    if (!Number.isInteger(mmsi) || mmsi < 100_000_000 || mmsi > 999_999_999) {
      return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
    }
    cle = `bateau/${mmsi}/${imo ?? ""}`;
    chercher = () => photoBateau(mmsi, imo);
  } else if (type === "train") {
    const sujets = sujetsTrain((params.get("nom") ?? "").slice(0, 80), (params.get("genre") ?? "").slice(0, 40), (params.get("operateur") ?? "").slice(0, 80));
    if (sujets.length === 0) return NextResponse.json({ photo: null });
    cle = `train/${sujets.map((s) => s.cle).join("/")}`;
    chercher = () => photoTrain(sujets);
  } else {
    return NextResponse.json({ erreur: "Paramètres invalides." }, { status: 400 });
  }

  const enCache = cache.get(cle);
  if (enCache && Date.now() - enCache.date < (enCache.photo ? CACHE_MS : CACHE_VIDE_MS)) return NextResponse.json({ photo: enCache.photo });
  const photo = await chercher();
  cache.set(cle, { date: Date.now(), photo });
  if (cache.size > 1000) cache.clear();
  return NextResponse.json({ photo });
}
