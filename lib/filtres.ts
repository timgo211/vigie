// Filtres détaillés de la carte : compagnie, type d'avion, type de bateau,
// type de train. Ce fichier ne contient que la logique (testable).
import type { Avion } from "./avions.ts";
import type { Bateau } from "./bateaux.ts";
import type { Train } from "./trains-monde.ts";

/** Les grandes familles d'avions, d'après la catégorie ADS-B (A1…A7). */
export const GENRES_AVION = {
  tous: "Tous",
  ligne: "Avions de ligne",
  leger: "Petits avions",
  helico: "Hélicoptères",
  militaire: "Militaires",
} as const;
export type GenreAvion = keyof typeof GENRES_AVION;

export type FiltresDetail = {
  /** Code OACI de la compagnie (3 lettres au début de l'indicatif, ex. AFR). */
  compagnie: string;
  /** Type d'appareil (ex. A320, B738) : le début suffit ("A3" garde tous les A3xx). */
  typeAvion: string;
  genreAvion: GenreAvion;
  /** Type de bateau en clair ("" = tous). */
  typeBateau: string;
  /** Type de train en clair ("" = tous). */
  typeTrain: string;
  /** Type de bus, tram, métro en clair ("" = tous). */
  typeUrbain: string;
};

export const SANS_FILTRE: FiltresDetail = { compagnie: "", typeAvion: "", genreAvion: "tous", typeBateau: "", typeTrain: "", typeUrbain: "" };

/** Vrai si au moins un filtre détaillé est actif. */
export function filtresActifs(f: FiltresDetail): boolean {
  return f.compagnie.trim() !== "" || f.typeAvion.trim() !== "" || f.genreAvion !== "tous" || f.typeBateau !== "" || f.typeTrain !== "" || f.typeUrbain !== "";
}

/** Relit des filtres enregistrés (champs manquants ou faux = pas de filtre). */
export function lireFiltres(brut: unknown): FiltresDetail {
  const r = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const texte = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : "");
  const genre = typeof r.genreAvion === "string" && r.genreAvion in GENRES_AVION ? (r.genreAvion as GenreAvion) : "tous";
  return { compagnie: texte(r.compagnie), typeAvion: texte(r.typeAvion), genreAvion: genre, typeBateau: texte(r.typeBateau), typeTrain: texte(r.typeTrain), typeUrbain: texte(r.typeUrbain) };
}

function bonGenre(a: Avion, genre: GenreAvion): boolean {
  const c = a.plus?.categorie ?? "";
  switch (genre) {
    case "tous": return true;
    case "ligne": return c === "A3" || c === "A4" || c === "A5";
    case "leger": return c === "A1" || c === "A2";
    case "helico": return c === "A7";
    case "militaire": return a.plus?.militaire === true;
  }
}

export function filtrerAvions(avions: Avion[], f: FiltresDetail): Avion[] {
  const compagnie = f.compagnie.trim().toUpperCase();
  const type = f.typeAvion.trim().toUpperCase();
  if (!compagnie && !type && f.genreAvion === "tous") return avions;
  return avions.filter((a) =>
    (!compagnie || a.indicatif.toUpperCase().startsWith(compagnie)) &&
    (!type || (a.type ?? "").toUpperCase().startsWith(type)) &&
    bonGenre(a, f.genreAvion));
}

export function filtrerBateaux(bateaux: Bateau[], f: FiltresDetail): Bateau[] {
  // Un bateau sans type connu compte dans « Autre ».
  return f.typeBateau ? bateaux.filter((b) => (b.type ?? "Autre") === f.typeBateau) : bateaux;
}

/** Les trains suivent le filtre « Type de train », les bus/trams/métros le filtre « Bus, tram, métro ». */
export function filtrerTrains(trains: Train[], f: FiltresDetail): Train[] {
  const urbain = f.typeUrbain ?? "";
  if (!f.typeTrain && !urbain) return trains;
  return trains.filter((t) => (t.urbain ? !urbain || t.genre === urbain : !f.typeTrain || t.genre === f.typeTrain));
}

/** Les valeurs différentes d'une liste, triées (pour remplir un menu). */
export function valeursDistinctes(valeurs: (string | null | undefined)[]): string[] {
  return [...new Set(valeurs.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, "fr"));
}

/** Les noms des compagnies les plus courantes en Europe (code OACI → nom). */
export const NOMS_COMPAGNIES: Record<string, string> = {
  AFR: "Air France", TVF: "Transavia France", TRA: "Transavia", HOP: "Air France Hop", EZY: "easyJet", EJU: "easyJet Europe",
  EZS: "easyJet Suisse", RYR: "Ryanair", RUK: "Ryanair UK", WZZ: "Wizz Air", VLG: "Vueling", VOE: "Volotea", DLH: "Lufthansa",
  EWG: "Eurowings", CFG: "Condor", BAW: "British Airways", KLM: "KLM", IBE: "Iberia", SWR: "Swiss", AUA: "Austrian",
  BEL: "Brussels Airlines", ITY: "ITA Airways", TAP: "TAP Portugal", SAS: "SAS", FIN: "Finnair", AEE: "Aegean",
  THY: "Turkish Airlines", PGT: "Pegasus", UAE: "Emirates", QTR: "Qatar Airways", ETD: "Etihad", UAL: "United",
  DAL: "Delta", AAL: "American", ACA: "Air Canada", RAM: "Royal Air Maroc", DAH: "Air Algérie", TAR: "Tunisair",
  FDX: "FedEx", UPS: "UPS", DHK: "DHL", BCS: "DHL (EAT)", CLX: "Cargolux", ASL: "ASL Airlines", NJE: "NetJets",
  AIB: "Airbus", FPO: "ASL France", CRL: "Corsair", AFL: "Aeroflot", ICE: "Icelandair", LOT: "LOT", CSA: "Czech Airlines",
};

/** Le code compagnie d'un indicatif (« AFR1234 » → « AFR »), ou null (vol privé, immatriculation…). */
export function codeCompagnie(indicatif: string): string | null {
  const m = /^([A-Z]{3})\d/.exec(indicatif.trim().toUpperCase());
  return m ? m[1] : null;
}

/** Les valeurs présentes avec leur nombre, de la plus fréquente à la plus rare. */
export function compterValeurs(valeurs: (string | null | undefined)[]): [string, number][] {
  const n = new Map<string, number>();
  for (const v of valeurs) if (v) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
}

// ————— Listes complètes pour les menus de filtres —————
// Chaque menu montre TOUTES les options possibles, avec entre parenthèses
// le nombre visible en ce moment sur la carte (0 compris).

/** Types de bateaux (mêmes mots que typeDeNavire dans bateaux.ts). */
export const TYPES_BATEAU = ["Cargo", "Pétrolier", "Passagers", "Grande vitesse", "Pêche", "Remorqueur", "Pilote", "Sauvetage", "Police", "Militaire", "Voilier", "Plaisance", "Autre"] as const;
/** Types de trains (Transitous, voir trains-monde.ts). */
export const TYPES_TRAIN = ["Grande vitesse", "Grandes lignes", "Train de nuit", "Régional rapide", "Régional", "Train de banlieue", "Train"] as const;
/** Transports urbains (Transitous + GPS des réseaux de ville). */
export const TYPES_URBAIN = ["Bus", "Car", "Tram", "Métro", "Funiculaire", "Téléphérique", "Navette fluviale"] as const;

/** Types d'appareils les plus courants (code OACI → nom). */
export const NOMS_TYPES_AVION: Record<string, string> = {
  A318: "Airbus A318", A319: "Airbus A319", A320: "Airbus A320", A321: "Airbus A321", A19N: "Airbus A319neo", A20N: "Airbus A320neo",
  A21N: "Airbus A321neo", BCS1: "Airbus A220-100", BCS3: "Airbus A220-300", A332: "Airbus A330-200", A333: "Airbus A330-300",
  A339: "Airbus A330-900neo", A343: "Airbus A340-300", A346: "Airbus A340-600", A359: "Airbus A350-900", A35K: "Airbus A350-1000",
  A388: "Airbus A380", A3ST: "Airbus Beluga", A337: "Airbus BelugaXL", A400: "Airbus A400M",
  B737: "Boeing 737-700", B738: "Boeing 737-800", B739: "Boeing 737-900", B38M: "Boeing 737 MAX 8", B39M: "Boeing 737 MAX 9",
  B744: "Boeing 747-400", B748: "Boeing 747-8", B752: "Boeing 757-200", B763: "Boeing 767-300", B772: "Boeing 777-200",
  B77L: "Boeing 777-200LR / F", B77W: "Boeing 777-300ER", B788: "Boeing 787-8", B789: "Boeing 787-9", B78X: "Boeing 787-10",
  E170: "Embraer 170", E175: "Embraer 175", E190: "Embraer 190", E195: "Embraer 195", E290: "Embraer E190-E2", E295: "Embraer E195-E2",
  CRJ7: "Bombardier CRJ700", CRJ9: "Bombardier CRJ900", CRJX: "Bombardier CRJ1000", DH8D: "Dash 8-400", AT72: "ATR 72", AT76: "ATR 72-600",
  AT45: "ATR 42-500", AT46: "ATR 42-600", A124: "Antonov An-124", A225: "Antonov An-225", C130: "Lockheed C-130 Hercules",
  K35R: "Boeing KC-135", MRTT: "Airbus A330 MRTT", RFAL: "Dassault Rafale", MIR2: "Dassault Mirage 2000", ALPJ: "Alpha Jet",
  CL2T: "Canadair CL-415", DHC6: "Twin Otter", PC12: "Pilatus PC-12", TBM9: "Daher TBM 900", C525: "Cessna Citation CJ",
  C56X: "Cessna Citation Excel", C68A: "Cessna Citation Latitude", F2TH: "Dassault Falcon 2000", FA7X: "Dassault Falcon 7X",
  FA8X: "Dassault Falcon 8X", GLF6: "Gulfstream G650", GLEX: "Bombardier Global Express", PC24: "Pilatus PC-24",
  C152: "Cessna 152", C172: "Cessna 172", C182: "Cessna 182", PA28: "Piper PA-28", DR40: "Robin DR400", SR22: "Cirrus SR22",
  DA40: "Diamond DA40", EC35: "Airbus H135 (EC135)", EC45: "Airbus H145 (EC145)", EC30: "Airbus H130", AS50: "Écureuil AS350",
  AS65: "Dauphin AS365", EC75: "Airbus H175", R44: "Robinson R44", A139: "Leonardo AW139", NH90: "NH90", GLID: "Planeur", BALL: "Ballon",
};

/**
 * Toutes les options d'un menu, chacune avec son nombre visible.
 * `fixes` : la liste complète connue ; `valeurs` : ce qui est sur la carte.
 * `correspond(valeur, option)` permet de regrouper (ex. « Falcon 9 Block 5 » dans « Falcon 9 »).
 * Les valeurs vues qui ne sont dans aucune option sont ajoutées à la fin.
 * Tri : les plus nombreuses d'abord, puis l'ordre alphabétique.
 */
export function optionsCompletes(
  fixes: readonly string[],
  valeurs: (string | null | undefined)[],
  correspond: (valeur: string, option: string) => boolean = (v, o) => v === o,
): [string, number][] {
  const n = new Map<string, number>(fixes.map((f) => [f, 0]));
  for (const v of valeurs) {
    if (!v) continue;
    const option = fixes.find((f) => correspond(v, f)) ?? v;
    n.set(option, (n.get(option) ?? 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
}

/** Un type d'appareil correspond-il à l'option choisie (le début suffit : « A3 » garde les A3xx) ? */
export const debutDe = (valeur: string, option: string) => valeur.toUpperCase().startsWith(option.toUpperCase());

/** Nombre d'avions de chaque genre (pour le menu « Genre »). */
export function compterGenres(avions: Avion[]): Record<GenreAvion, number> {
  const r = {} as Record<GenreAvion, number>;
  for (const g of Object.keys(GENRES_AVION) as GenreAvion[]) r[g] = g === "tous" ? avions.length : avions.filter((a) => bonGenre(a, g)).length;
  return r;
}
