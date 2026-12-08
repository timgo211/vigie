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

/**
 * Les autres sujets qu'on peut ouvrir depuis les statistiques : types de bateaux, genres de trains,
 * transports urbains, satellites. La liste est fermée (le serveur ne cherche rien d'autre sur Wikipédia).
 * fr / en : titres des articles ; precision : ajoutée au nom pour la recherche si le titre n'existe pas.
 */
export const SUJETS_WIKI: Record<string, { nom: string; fr: string; en: string; precision: string }> = {
  "navire-cargo": { nom: "Cargo", fr: "Cargo (navire)", en: "Cargo ship", precision: "navire" },
  "navire-petrolier": { nom: "Pétrolier", fr: "Pétrolier", en: "Oil tanker", precision: "navire" },
  "navire-passagers": { nom: "Navire à passagers", fr: "Navire à passagers", en: "Passenger ship", precision: "navire" },
  "navire-peche": { nom: "Navire de pêche", fr: "Navire de pêche", en: "Fishing vessel", precision: "navire" },
  "navire-remorqueur": { nom: "Remorqueur", fr: "Remorqueur", en: "Tugboat", precision: "navire" },
  "navire-militaire": { nom: "Navire de guerre", fr: "Navire de guerre", en: "Warship", precision: "marine" },
  "navire-voilier": { nom: "Voilier", fr: "Voilier", en: "Sailboat", precision: "bateau" },
  "navire-plaisance": { nom: "Navigation de plaisance", fr: "Navigation de plaisance", en: "Pleasure craft", precision: "bateau" },
  "navire-pilote": { nom: "Bateau-pilote", fr: "Bateau-pilote", en: "Pilot boat", precision: "pilotage maritime" },
  "navire-sauvetage": { nom: "Sauvetage en mer", fr: "Sauvetage en mer", en: "Lifeboat (rescue)", precision: "canot" },
  "navire-police": { nom: "Bateau de police", fr: "Police maritime", en: "Police boat", precision: "bateau" },
  "navire-grande-vitesse": { nom: "Navire à grande vitesse", fr: "Navire à grande vitesse", en: "High-speed craft", precision: "navire" },
  "train-grande-vitesse": { nom: "Train à grande vitesse", fr: "Train à grande vitesse", en: "High-speed rail", precision: "ferroviaire" },
  "train-grandes-lignes": { nom: "Train de grandes lignes", fr: "Intercités", en: "Inter-city rail", precision: "ferroviaire" },
  "train-nuit": { nom: "Train de nuit", fr: "Train de nuit", en: "Night train", precision: "ferroviaire" },
  "train-regional-rapide": { nom: "Train régional rapide", fr: "Transport express régional", en: "Regional rail", precision: "ferroviaire" },
  "train-regional": { nom: "Train régional", fr: "Transport express régional", en: "Regional rail", precision: "ferroviaire" },
  "train-train": { nom: "Train", fr: "Train", en: "Train", precision: "ferroviaire" },
  "train-banlieue": { nom: "Train de banlieue", fr: "Train de banlieue", en: "Commuter rail", precision: "ferroviaire" },
  "urbain-bus": { nom: "Autobus", fr: "Autobus", en: "Bus", precision: "transport" },
  "urbain-car": { nom: "Autocar", fr: "Autocar", en: "Coach (bus)", precision: "transport" },
  "urbain-tram": { nom: "Tramway", fr: "Tramway", en: "Tram", precision: "transport" },
  "urbain-metro": { nom: "Métro", fr: "Métro", en: "Rapid transit", precision: "transport" },
  "urbain-funiculaire": { nom: "Funiculaire", fr: "Funiculaire", en: "Funicular", precision: "transport" },
  "urbain-telepherique": { nom: "Téléphérique", fr: "Téléphérique", en: "Aerial tramway", precision: "transport" },
  "urbain-navette-fluviale": { nom: "Navette fluviale", fr: "Bateau-bus", en: "Water taxi", precision: "transport" },
  "satellite-25544": { nom: "Station spatiale internationale", fr: "Station spatiale internationale", en: "International Space Station", precision: "espace" },
  "satellite-48274": { nom: "Station spatiale Tiangong", fr: "Station spatiale chinoise", en: "Tiangong space station", precision: "espace" },
  "satellite-20580": { nom: "Télescope spatial Hubble", fr: "Télescope spatial Hubble", en: "Hubble Space Telescope", precision: "espace" },
};

const GENRES_VERS_SUJET: Record<string, string> = {
  "navire/Cargo": "navire-cargo", "navire/Pétrolier": "navire-petrolier", "navire/Passagers": "navire-passagers",
  "navire/Pêche": "navire-peche", "navire/Remorqueur": "navire-remorqueur", "navire/Militaire": "navire-militaire",
  "navire/Voilier": "navire-voilier", "navire/Plaisance": "navire-plaisance", "navire/Pilote": "navire-pilote",
  "navire/Sauvetage": "navire-sauvetage", "navire/Police": "navire-police", "navire/Grande vitesse": "navire-grande-vitesse",
  "train/Grande vitesse": "train-grande-vitesse", "train/Grandes lignes": "train-grandes-lignes", "train/Train de nuit": "train-nuit",
  "train/Régional rapide": "train-regional-rapide", "train/Régional": "train-regional", "train/Train": "train-train",
  "train/Train de banlieue": "train-banlieue",
  "urbain/Bus": "urbain-bus", "urbain/Car": "urbain-car", "urbain/Tram": "urbain-tram", "urbain/Métro": "urbain-metro",
  "urbain/Funiculaire": "urbain-funiculaire", "urbain/Téléphérique": "urbain-telepherique", "urbain/Navette fluviale": "urbain-navette-fluviale",
};

/** Le sujet Wikipédia d'un type de bateau, d'un genre de train ou de transport urbain, ou d'un satellite (null : aucun). */
export function cleSujet(famille: "navire" | "train" | "urbain" | "satellite", valeur: string | number): string | null {
  const cle = famille === "satellite" ? `satellite-${valeur}` : GENRES_VERS_SUJET[`${famille}/${valeur}`];
  return cle && SUJETS_WIKI[cle] ? cle : null;
}

/** Fiche d'un modèle (A20N…), d'une compagnie (AFR…) ou d'un sujet (voir SUJETS_WIKI), renvoyée par /api/fiche. */
export type FicheStats = {
  genre: "modele" | "compagnie" | "sujet";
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
  if (genre === "sujet") {
    const sujet = SUJETS_WIKI[nom];
    if (!sujet) return [];
    return [
      { langue: "fr", demande: { titre: sujet.fr } },
      { langue: "fr", demande: { recherche: `${sujet.nom} ${sujet.precision}` } },
      { langue: "en", demande: { titre: sujet.en } },
    ];
  }
  const precision = genre === "modele" ? "avion" : "compagnie aérienne";
  return [
    { langue: "fr", demande: { titre: nom } },
    { langue: "fr", demande: { recherche: `${nom} ${precision}` } },
    { langue: "en", demande: { titre: nom } },
  ];
}

/** Code valide : 2 à 4 lettres ou chiffres (modèle), 3 lettres (compagnie) ou une clé de SUJETS_WIKI (sujet). */
export function codeValide(genre: string, code: string): genre is FicheStats["genre"] {
  return (genre === "modele" && /^[A-Z0-9]{2,4}$/.test(code)) || (genre === "compagnie" && /^[A-Z]{3}$/.test(code))
    || (genre === "sujet" && Object.hasOwn(SUJETS_WIKI, code));
}
