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

/**
 * Réseaux de tram-trains (des trams qui roulent aussi sur les voies de chemin de fer), reconnus
 * à leur opérateur : leurs lignes s'appellent « S1 », « S52 »… comme des S-Bahn, et Transitous
 * les classe en « Régional ». L'ordre compte (le plus précis d'abord).
 */
export const TRAMS_TRAINS: { cle: string; motif: RegExp; nom: string; fr: string; en: string }[] = [
  { cle: "stadtbahn-karlsruhe", motif: /Albtal-Verkehrs|Verkehrsbetriebe Karlsruhe|^(AVG|VBK)$/i, nom: "Stadtbahn de Karlsruhe", fr: "Stadtbahn de Karlsruhe", en: "Karlsruhe Stadtbahn" },
  { cle: "saarbahn", motif: /Saarbahn/i, nom: "Saarbahn", fr: "Saarbahn", en: "Saarbahn" },
  { cle: "tram-train", motif: /tram-?train|RegioTram|City-?Bahn Chemnitz/i, nom: "Tram-train", fr: "Tram-train", en: "Tram-train" },
];

/** Le réseau de tram-trains d'un opérateur (« Albtal-Verkehrs-Gesellschaft mbH » → Stadtbahn de Karlsruhe), ou null. */
export function tramTrain(operateur: string | null | undefined): (typeof TRAMS_TRAINS)[number] | null {
  const o = operateur?.trim();
  return o ? TRAMS_TRAINS.find((t) => t.motif.test(o)) ?? null : null;
}

/** Le service connu d'un train d'après son nom (« TGV INOUI 6211 » → TGV inOui), ou null. */
export function serviceTrain(nom: string): (typeof TRAINS_CONNUS)[number] | null {
  return TRAINS_CONNUS.find((t) => t.motif.test(nom.trim())) ?? null;
}

/** Un sujet de fiche : SUJETS_WIKI, ou un service de train connu (« service-inoui »). */
export function sujetWiki(code: string): { nom: string; fr: string; en: string; precision: string } | null {
  if (Object.hasOwn(SUJETS_WIKI, code)) return SUJETS_WIKI[code];
  const service = code.startsWith("service-") ? TRAINS_CONNUS.find((t) => `service-${t.cle}` === code) : undefined;
  return service ? { nom: service.nom, fr: service.fr, en: service.en, precision: "train" } : null;
}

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
export function cleSujet(famille: "navire" | "train" | "urbain" | "satellite" | "service", valeur: string | number): string | null {
  const cle = famille === "satellite" || famille === "service" ? `${famille}-${valeur}` : GENRES_VERS_SUJET[`${famille}/${valeur}`];
  return cle && sujetWiki(cle) ? cle : null;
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
    const sujet = sujetWiki(nom);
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
    || (genre === "sujet" && sujetWiki(code) !== null);
}
