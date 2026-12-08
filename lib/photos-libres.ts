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
import { SUJETS_WIKI, cleSujet } from "./fiche-stats.ts";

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

/** Choisit la première vraie photo (JPEG, PNG ou WebP, pas une carte en SVG) d'une réponse Commons. */
export function convertirCommons(reponse: unknown, sujet: string): PhotoLibre | null {
  const pages = (reponse as { query?: { pages?: PageCommons[] } })?.query?.pages;
  if (!Array.isArray(pages)) return null;
  for (const page of [...pages].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
    const info = page.imageinfo?.[0];
    if (page.missing || !info?.thumburl || !info.descriptionurl) continue;
    if (!/^image\/(jpeg|png|webp)$/.test(info.mime ?? "")) continue;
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

/**
 * Services et matériels connus : le nom du train (« TGV INOUI 6211 », « ICE 1557 »…)
 * donne l'article Wikipédia dont on prend la photo. Liste fermée : le serveur ne cherche rien d'autre.
 * L'ordre compte (le plus précis d'abord).
 */
export const TRAINS_CONNUS: { cle: string; motif: RegExp; nom: string; fr: string; en: string }[] = [
  { cle: "inoui", motif: /\binou[iï]\b/i, nom: "TGV inOui", fr: "TGV inOui", en: "TGV inOui" },
  { cle: "ouigo-classique", motif: /\bouigo\s+(train\s+)?classique\b/i, nom: "Ouigo Train Classique", fr: "Ouigo Train Classique", en: "Ouigo Train Classique" },
  { cle: "ouigo", motif: /\bouigo\b/i, nom: "Ouigo", fr: "Ouigo", en: "Ouigo" },
  { cle: "lyria", motif: /\blyria\b/i, nom: "TGV Lyria", fr: "TGV Lyria", en: "TGV Lyria" },
  { cle: "eurostar", motif: /\b(eurostar|thalys)\b|\bEST\s?\d/i, nom: "Eurostar", fr: "Eurostar", en: "Eurostar" },
  { cle: "tgv", motif: /\bTGV\b/i, nom: "TGV", fr: "TGV", en: "TGV" },
  { cle: "ice", motif: /\bICE\b/, nom: "ICE", fr: "Intercity-Express", en: "Intercity Express" },
  { cle: "railjet", motif: /\b(railjet|RJX?)\b/i, nom: "Railjet", fr: "Railjet", en: "Railjet" },
  { cle: "nightjet", motif: /\b(nightjet|NJ)\b/i, nom: "Nightjet", fr: "Nightjet", en: "Nightjet" },
  { cle: "frecciarossa", motif: /\b(frecciarossa|FR\s?\d)/i, nom: "Frecciarossa", fr: "Frecciarossa", en: "Frecciarossa" },
  { cle: "italo", motif: /\bitalo\b/i, nom: "Italo", fr: "Italo (train)", en: "Italo (train)" },
  { cle: "iryo", motif: /\biryo\b/i, nom: "Iryo", fr: "Iryo", en: "Iryo" },
  { cle: "avlo", motif: /\bavlo\b/i, nom: "Avlo", fr: "Avlo", en: "Avlo" },
  { cle: "ave", motif: /\bAVE\b/, nom: "AVE", fr: "AVE (train)", en: "AVE (high-speed rail service)" },
  { cle: "alvia", motif: /\balvia\b/i, nom: "Alvia", fr: "Alvia", en: "Alvia" },
  { cle: "x2000", motif: /\bX\s?2000\b/i, nom: "X2000", fr: "X2000", en: "X 2000" },
  { cle: "shinkansen", motif: /\bshinkansen\b/i, nom: "Shinkansen", fr: "Shinkansen", en: "Shinkansen" },
  { cle: "acela", motif: /\bacela\b/i, nom: "Acela", fr: "Acela Express", en: "Acela" },
  { cle: "leman-express", motif: /\bl[ée]man\s+express\b/i, nom: "Léman Express", fr: "Léman Express", en: "Léman Express" },
  { cle: "transilien", motif: /\btransilien\b/i, nom: "Transilien", fr: "Transilien", en: "Transilien" },
  { cle: "rer", motif: /\bRER\b/, nom: "RER", fr: "Réseau express régional d'Île-de-France", en: "Réseau Express Régional" },
  { cle: "intercites", motif: /\bintercit[ée]s\b/i, nom: "Intercités", fr: "Intercités", en: "Intercités" },
  { cle: "eurocity", motif: /\b(eurocity|EC)\b/, nom: "EuroCity", fr: "EuroCity", en: "EuroCity" },
  { cle: "ter", motif: /\bTER\b/, nom: "TER", fr: "Transport express régional", en: "TER (rail network)" },
  { cle: "regional-express", motif: /^(RE|IRE)\s?\d/, nom: "Regional-Express", fr: "Regional-Express", en: "Regional-Express" },
  { cle: "s-bahn", motif: /\bS-?Bahn\b|^S\s?\d{1,2}$/i, nom: "S-Bahn", fr: "S-Bahn", en: "S-Bahn" },
];

type SujetTrain = { cle: string; nom: string; fr: string; en: string };

/**
 * Les sujets à essayer pour la photo d'un train, dans l'ordre : le service connu (TGV inOui…),
 * puis son genre (« Grande vitesse »…), si l'article du service n'a pas de vraie photo.
 */
export function sujetsTrain(nom: string, genre: string, operateur?: string | null): SujetTrain[] {
  const sujets: SujetTrain[] = [];
  const garder = (t: SujetTrain) => sujets.push({ cle: t.cle, nom: t.nom, fr: t.fr, en: t.en });
  // « IC 3301 » de la SNCF = Intercités (ailleurs, IC est trop vague : on passe au genre).
  const connu = /^IC\s?\d/.test(nom.trim()) && /SNCF/i.test(operateur ?? "")
    ? TRAINS_CONNUS.find((t) => t.cle === "intercites")
    : TRAINS_CONNUS.find((t) => t.motif.test(nom.trim())) ?? TRAINS_CONNUS.find((t) => !!operateur && t.motif.test(operateur));
  if (connu) garder(connu);
  const cle = cleSujet("train", genre) ?? cleSujet("urbain", genre);
  if (cle) garder({ cle, ...SUJETS_WIKI[cle] });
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
