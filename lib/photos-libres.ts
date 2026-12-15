// Photos libres de droits pour les fiches bateau et train, avec le nom du photographe.
//
// Pourquoi pas ShipSpotting, MarineTraffic, VesselFinder, Trainspo ou RailPictures ?
// Leurs photos appartiennent aux photographes et aucun de ces sites n'offre d'accès
// gratuit qui autorise une autre appli à les afficher. Planespotters (avions) est une
// exception. On prend donc les photos de Wikimedia Commons, où des milliers de
// spotters publient sous licence libre (CC BY, CC BY-SA…) : on affiche toujours
// l'auteur et la licence, et on renvoie vers la page de la photo.
//
// - Bateau : catégorie Commons « IMO 1234567 » (les spotters y rangent leurs photos),
//   puis Wikidata (numéro IMO ou MMSI → image du navire).
// - Train : photo de l'article Wikipédia du service ou du matériel (TGV inOui, ICE…),
//   d'après le nom du train. Les horaires ouverts ne donnent pas le numéro de rame.
//
// Ce fichier ne contient que les calculs (testable sans réseau).
import { SUJETS_WIKI, TRAINS_CONNUS, TRAMS_TRAINS, cleSujet, tramTrain } from "./fiche-stats.ts";

export { TRAINS_CONNUS };

/** Une photo libre, prête à afficher. */
export type PhotoLibre = {
  /** Miniature (640 px de large). */
  url: string;
  /** Page de la photo sur Commons (auteur, licence complète, original). */
  page: string;
  auteur: string | null;
  /** « CC BY-SA 4.0 », « Domaine public »… */
  licence: string | null;
  /** D'où vient le choix de la photo (affiché en petit) : « catégorie IMO 9241061 », « TGV inOui »… */
  sujet: string;
};

const COMMONS = "https://commons.wikimedia.org/w/api.php";
const INFOS_IMAGE = "prop=imageinfo&iiprop=url%7Cmime%7Cextmetadata&iiurlwidth=640"
  + "&iiextmetadatafilter=Artist%7CLicenseShortName%7CAttributionRequired";

/** Les photos d'une catégorie Commons (les plus récentes d'abord). */
export function adresseCategorieCommons(categorie: string): string {
  const titre = encodeURIComponent(`Category:${categorie.replace(/ /g, "_")}`);
  return `${COMMONS}?action=query&format=json&formatversion=2&generator=categorymembers&gcmtitle=${titre}`
    + `&gcmtype=file&gcmlimit=20&gcmsort=timestamp&gcmdir=desc&${INFOS_IMAGE}`;
}

/** Les infos d'un fichier Commons précis (« Foo.jpg » ou « File:Foo.jpg »). */
export function adresseFichierCommons(fichier: string): string {
  const nom = fichier.replace(/^(File|Fichier):/i, "");
  return `${COMMONS}?action=query&format=json&formatversion=2&titles=${encodeURIComponent(`File:${nom}`)}&${INFOS_IMAGE}`;
}

/** Enlève les balises HTML (le champ « Artist » de Commons en contient souvent). */
export function texteBrut(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

type PageCommons = {
  title?: string; missing?: boolean; index?: number;
  imageinfo?: { thumburl?: string; descriptionurl?: string; mime?: string;
    extmetadata?: Record<string, { value?: string } | undefined> }[];
};

/**
 * Nom de fichier d'un schéma, d'une carte ou d'un logo (pas d'une photo). L'article anglais
 * « S-Bahn » a pour image un schéma « Stadt / City » en PNG : il s'affichait comme photo de train.
 */
const NON_PHOTO = /sch[ée]ma|diagram|scheme|map\b|karte|plan\b|logo|netz|network|r[ée]seau|liniennetz|piktogramm|pictogram|icon|symbol|signet/i;

/** true si le fichier est une vraie photo : JPEG ou WebP, et pas un schéma d'après son nom. */
export function estPhoto(fichier: string, mime: string | undefined): boolean {
  return /^image\/(jpeg|webp)$/.test(mime ?? "") && !NON_PHOTO.test(fichier.replace(/[_-]/g, " "));
}

/**
 * Choisit la première vraie photo (JPEG, PNG ou WebP, pas une carte en SVG) d'une réponse Commons.
 * `photosSeulement` : refuse aussi les PNG et les schémas (voir estPhoto), pour les photos de train
 * prises dans un article Wikipédia (souvent illustré par un schéma ou un logo).
 */
export function convertirCommons(reponse: unknown, sujet: string, photosSeulement = false): PhotoLibre | null {
  const pages = (reponse as { query?: { pages?: PageCommons[] } })?.query?.pages;
  if (!Array.isArray(pages)) return null;
  for (const page of [...pages].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
    const info = page.imageinfo?.[0];
    if (page.missing || !info?.thumburl || !info.descriptionurl) continue;
    if (!/^image\/(jpeg|png|webp)$/.test(info.mime ?? "")) continue;
    if (photosSeulement && !estPhoto(page.title ?? info.descriptionurl, info.mime)) continue;
    if (!/^https:\/\//.test(info.thumburl) || !/^https:\/\//.test(info.descriptionurl)) continue;
    const meta = info.extmetadata ?? {};
    const auteur = texteBrut(meta.Artist?.value ?? "").slice(0, 80) || null;
    const licence = texteBrut(meta.LicenseShortName?.value ?? "") || null;
    return { url: info.thumburl, page: info.descriptionurl, auteur, licence, sujet };
  }
  return null;
}

// ——— Bateaux ———

/** Numéro IMO valide (7 chiffres, avec la clé de contrôle). */
export function imoValide(imo: number): boolean {
  if (!Number.isInteger(imo) || imo < 1_000_000 || imo > 9_999_999) return false;
  const c = String(imo).split("").map(Number);
  const somme = c.slice(0, 6).reduce((s, chiffre, i) => s + chiffre * (7 - i), 0);
  return somme % 10 === c[6];
}

/** Recherche Wikidata d'un navire par numéro IMO (P458) ou MMSI (P587). */
export function adresseWikidataNavire(propriete: "P458" | "P587", numero: number): string {
  return "https://www.wikidata.org/w/api.php?action=query&format=json&formatversion=2&list=search&srlimit=1"
    + `&srsearch=${encodeURIComponent(`haswbstatement:${propriete}=${numero}`)}`;
}

/** L'identifiant Wikidata trouvé (« Q12345 »), ou null. */
export function convertirRechercheWikidata(reponse: unknown): string | null {
  const r = (reponse as { query?: { search?: { title?: string }[] } })?.query?.search?.[0]?.title;
  return r && /^Q\d+$/.test(r) ? r : null;
}

export function adresseEntiteWikidata(id: string): string {
  return `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=claims&ids=${id}`;
}

/** Image (P18) et catégorie Commons (P373) d'une fiche Wikidata. */
export function convertirEntiteWikidata(reponse: unknown, id: string): { image: string | null; categorie: string | null } {
  const claims = (reponse as { entities?: Record<string, { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }> })
    ?.entities?.[id]?.claims ?? {};
  const valeur = (p: string) => {
    const v = claims[p]?.[0]?.mainsnak?.datavalue?.value;
    return typeof v === "string" && v.trim() ? v.trim() : null;
  };
  return { image: valeur("P18"), categorie: valeur("P373") };
}

// ——— Trains ———


type SujetTrain = { cle: string; nom: string; fr: string; en: string };

/**
 * Les sujets à essayer pour la photo d'un train, dans l'ordre : le service connu (TGV inOui…),
 * puis son genre (« Grande vitesse »…), si l'article du service n'a pas de vraie photo.
 */
export function sujetsTrain(nom: string, genre: string, operateur?: string | null): SujetTrain[] {
  const sujets: SujetTrain[] = [];
  const garder = (t: SujetTrain) => { if (!sujets.some((x) => x.cle === t.cle)) sujets.push({ cle: t.cle, nom: t.nom, fr: t.fr, en: t.en }); };
  // Un tram-train (Stadtbahn de Karlsruhe…) passe avant le nom : sa ligne « S52 » n'est pas un S-Bahn.
  const tram = tramTrain(operateur);
  if (tram) {
    garder(tram);
    garder(TRAMS_TRAINS.find((t) => t.cle === "tram-train")!);
  }
  // « IC 3301 » de la SNCF = Intercités (ailleurs, IC est trop vague : on passe au genre).
  const connu = /^IC\s?\d/.test(nom.trim()) && /SNCF/i.test(operateur ?? "")
    ? TRAINS_CONNUS.find((t) => t.cle === "intercites")
    : TRAINS_CONNUS.find((t) => t.motif.test(nom.trim())) ?? TRAINS_CONNUS.find((t) => !!operateur && t.motif.test(operateur));
  if (connu && !(tram && connu.cle === "s-bahn")) garder(connu);
  const cle = cleSujet("train", genre) ?? cleSujet("urbain", genre);
  if (cle) garder({ cle, ...SUJETS_WIKI[cle] });
  // S-Bahn classé « Régional » : l'article du train de banlieue en dernier secours.
  if (!tram && connu?.cle === "s-bahn") garder({ cle: "train-banlieue", ...SUJETS_WIKI["train-banlieue"] });
  return sujets;
}

/** Le premier sujet de la photo d'un train (voir sujetsTrain), ou null. */
export function sujetTrain(nom: string, genre: string, operateur?: string | null): SujetTrain | null {
  return sujetsTrain(nom, genre, operateur)[0] ?? null;
}

/** L'image libre principale d'un article Wikipédia (nom du fichier sur Commons). */
export function adresseImageArticle(langue: "fr" | "en", titre: string): string {
  return `https://${langue}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1`
    + `&prop=pageimages&piprop=name&pilicense=free&titles=${encodeURIComponent(titre)}`;
}

/** Nom du fichier de l'image de l'article, ou null. */
export function convertirImageArticle(reponse: unknown): string | null {
  const pages = (reponse as { query?: { pages?: { missing?: boolean; pageimage?: string }[] } })?.query?.pages;
  const page = Array.isArray(pages) ? pages.find((p) => !p.missing && p.pageimage) : undefined;
  return page?.pageimage ?? null;
}
