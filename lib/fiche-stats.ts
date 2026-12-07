// Fiches des statistiques : descriptif et photo d'un modèle d'avion ou d'une compagnie.
// Textes et photos viennent de Wikipédia (licence CC BY-SA : on cite toujours l'article),
// le nom et le pays des compagnies d'adsbdb.com. Ce fichier ne contient que les calculs.

/** Résumé d'un article Wikipédia : titre, premières phrases, image principale, lien. */
export type ResumeWiki = {
  titre: string; extrait: string; photo: string | null; lien: string;
  /** Article d'où vient la photo, si ce n'est pas le même (photo prise sur Wikipédia en anglais). */
  lienPhoto?: string;
};

/** Ajoute la photo d'un autre article (ex. Wikipédia en anglais) à un résumé qui n'en a pas. */
export function completerPhoto(resume: ResumeWiki, autre: ResumeWiki | null): ResumeWiki {
  if (resume.photo || !autre?.photo) return resume;
  return { ...resume, photo: autre.photo, lienPhoto: autre.lien };
}

/** Fiche d'un modèle (A20N…) ou d'une compagnie (AFR…), renvoyée par /api/fiche. */
export type FicheStats = {
  genre: "modele" | "compagnie";
  code: string;
  /** Nom lisible (« Airbus A320neo », « Air France »). */
  nom: string;
  /** Pour une compagnie : pays, code IATA, indicatif radio. */
  pays?: string | null;
  iata?: string | null;
  indicatifRadio?: string | null;
  wiki: ResumeWiki | null;
};

const PARAMETRES_WIKI = "action=query&format=json&formatversion=2&redirects=1"
  + "&prop=extracts%7Cpageimages%7Cinfo%7Cpageprops&ppprop=disambiguation"
  + "&exintro=1&explaintext=1&exsentences=4&piprop=thumbnail&pithumbsize=640&inprop=url";

/** Adresse de l'API Wikipédia : article de ce titre exact, ou meilleur résultat d'une recherche. */
export function adresseWiki(langue: "fr" | "en", demande: { titre: string } | { recherche: string }): string {
  const quoi = "titre" in demande
    ? `titles=${encodeURIComponent(demande.titre)}`
    : `generator=search&gsrlimit=1&gsrsearch=${encodeURIComponent(demande.recherche)}`;
  return `https://${langue}.wikipedia.org/w/api.php?${PARAMETRES_WIKI}&${quoi}`;
}

type PageWiki = {
  title?: string; missing?: boolean; invalid?: boolean; index?: number; extract?: string; fullurl?: string;
  thumbnail?: { source?: string }; pageprops?: { disambiguation?: string };
};

/** Lit la réponse de l'API Wikipédia (null : pas d'article, page d'homonymie ou texte vide). */
export function convertirWiki(reponse: unknown): ResumeWiki | null {
  const pages = (reponse as { query?: { pages?: PageWiki[] } })?.query?.pages;
  if (!Array.isArray(pages)) return null;
  const page = [...pages].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .find((p) => !p.missing && !p.invalid && p.title && p.fullurl);
  if (!page || page.pageprops?.disambiguation !== undefined) return null;
  const extrait = (page.extract ?? "").replace(/\s+/g, " ").trim();
  if (extrait.length < 20) return null;
  return { titre: page.title!, extrait, photo: page.thumbnail?.source ?? null, lien: page.fullurl! };
}

/** Lit la réponse d'adsbdb pour une compagnie (/v0/airline/AFR). */
export function convertirCompagnie(reponse: unknown): { nom: string; pays: string | null; iata: string | null; indicatifRadio: string | null } | null {
  const r = (reponse as { response?: unknown })?.response;
  const c = (Array.isArray(r) ? r[0] : r) as { name?: string; country?: string; iata?: string; callsign?: string } | undefined;
  if (!c?.name) return null;
  return { nom: c.name, pays: c.country ?? null, iata: c.iata ?? null, indicatifRadio: c.callsign ?? null };
}

/** Les recherches Wikipédia à essayer, dans l'ordre, pour un modèle ou une compagnie. */
export function recherchesWiki(genre: FicheStats["genre"], nom: string): { langue: "fr" | "en"; demande: { titre: string } | { recherche: string } }[] {
  const precision = genre === "modele" ? "avion" : "compagnie aérienne";
  return [
    { langue: "fr", demande: { titre: nom } },
    { langue: "fr", demande: { recherche: `${nom} ${precision}` } },
    { langue: "en", demande: { titre: nom } },
  ];
}

/** Code valide : 2 à 4 lettres ou chiffres (modèle) ou 3 lettres (compagnie). */
export function codeValide(genre: string, code: string): genre is FicheStats["genre"] {
  return (genre === "modele" && /^[A-Z0-9]{2,4}$/.test(code)) || (genre === "compagnie" && /^[A-Z]{3}$/.test(code));
}
