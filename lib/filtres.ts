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
};

export const SANS_FILTRE: FiltresDetail = { compagnie: "", typeAvion: "", genreAvion: "tous", typeBateau: "", typeTrain: "" };

/** Vrai si au moins un filtre détaillé est actif. */
export function filtresActifs(f: FiltresDetail): boolean {
  return f.compagnie.trim() !== "" || f.typeAvion.trim() !== "" || f.genreAvion !== "tous" || f.typeBateau !== "" || f.typeTrain !== "";
}

/** Relit des filtres enregistrés (champs manquants ou faux = pas de filtre). */
export function lireFiltres(brut: unknown): FiltresDetail {
  const r = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const texte = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : "");
  const genre = typeof r.genreAvion === "string" && r.genreAvion in GENRES_AVION ? (r.genreAvion as GenreAvion) : "tous";
  return { compagnie: texte(r.compagnie), typeAvion: texte(r.typeAvion), genreAvion: genre, typeBateau: texte(r.typeBateau), typeTrain: texte(r.typeTrain) };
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
  return f.typeBateau ? bateaux.filter((b) => b.type === f.typeBateau) : bateaux;
}

export function filtrerTrains(trains: Train[], f: FiltresDetail): Train[] {
  return f.typeTrain ? trains.filter((t) => t.genre === f.typeTrain) : trains;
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
