// Silhouette et taille de l'icône d'un avion sur la carte, d'après son type
// (code OACI, ex. A320, B77W, H135) ou, à défaut, sa catégorie ADS-B.
// Comme sur les sites de suivi de vols : un A380 est plus grand qu'un A320,
// un Cessna plus petit, et un hélicoptère a sa propre forme (rotor).
// Ce fichier ne contient que des calculs (testable sans carte).

/** Les formes d'icône disponibles (un fichier public/avions/<forme>.svg chacune). */
export type FormeAvion = "quadri" | "gros" | "ligne" | "regional" | "turboprop" | "affaires" | "leger" | "planeur" | "chasse" | "helico";

export const FORMES_AVION: FormeAvion[] = ["quadri", "gros", "ligne", "regional", "turboprop", "affaires", "leger", "planeur", "chasse", "helico"];

/**
 * Taille relative de chaque forme (1 = avion de ligne moyen comme un A320).
 * Les écarts sont un peu réduits par rapport à la réalité pour que les petits restent visibles.
 */
export const ECHELLE_FORME: Record<FormeAvion, number> = {
  quadri: 1.4, gros: 1.25, ligne: 1, regional: 0.85, turboprop: 0.85,
  affaires: 0.75, leger: 0.65, planeur: 0.7, chasse: 0.75, helico: 0.75,
};

// Gros porteurs à 4 moteurs : A380, B747, A340, An-124/225, C-5, C-17, A400M, Il-76.
const QUADRI = /^(A38\d|A34\d|B74\d|B74[RS]|BLCF|A124|A225|C5M?|C17|A400|IL76|IL96|K35R|E3TF|E3CF|C135|B52)$/;
// Gros porteurs bimoteurs (fuselage large) : B777, B787, B767, A330, A350, A300, A310, MD-11, DC-10.
const GROS = /^(B77\d|B77[WL]|B78\d|B76\d|A33\d|A35\d|A30\d|A3ST|A310|MD11|DC10|L101|KC2|K46|A332|IL86)$/;
// Avions régionaux à réaction : CRJ, Embraer E-Jet et ERJ, Fokker, BAe 146, Superjet.
const REGIONAL = /^(CRJ\d|E1\d\d|E7\d|E75[LS]|E2\d\d|E19\d|E29\d|E35L|E45X|E135|E145|F70|F100|B46\d|RJ\d\d|SU95|AR\d\d|BCS1)$/;
// Turbopropulseurs : ATR, Dash 8, Saab, Dornier 328, Beech 1900, Jetstream, C-130, Casa…
const TURBOPROP = /^(AT\d\d|AT\d[A-Z0-9]|DH8\w|SF34|SB20|D328|B190|JS\d\d|C130|C30J|CN35|C295|AN\d\d|L410|DHC6|DHC7|F27|F50|E120|SW4|PC12|C208|BE20|BE30|BE35|B350|BE9L|P180|KODI|TBM\d|PC24|PAY\d|SC7|BN2T)$/;
// Avions d'affaires : Falcon, Citation, Learjet, Gulfstream, Global, Challenger, Phenom…
const AFFAIRES = /^(F2TH|F900|FA\d\w|C25\w|C5\d\w|C56X|C68A|C700|C750|LJ\d\d|GLF\d|GL\d\w|GLEX|G\d{3}|CL30|CL35|CL60|E50P|E55P|E545|E550|H25\w|HDJT|PRM1|SF50|EA50|BE40|ASTR|GALX|PC24)$/;
// Petits avions de tourisme et ULM : Cessna, Piper, Robin, Cirrus, Diamond…
const LEGER = /^(C1\d\d|C2[0-1]\d|P28\w|PA\d\w|DR\d\d|DR40|SR2\d|DA\d\d|TB\d\d|BE\d\d|M20\w?|AA5|C42|CRUZ|RV\d+|TOBA|TRIN|G115|JAB\w|EV97|DV20|PC6|P68|DIMO|SIRA|ULAC|AC11|AP32|WT9|ZLIN|Z\d\d\d|EXTR|CAP\d+|S22T|SR22)$/;
// Planeurs et motoplaneurs.
const PLANEUR = /^(GLID|ASK\d+|DG\d+|LS\d|ARCP|DISC|DUOD|VENT|NIMB|JANU|PIK\d+|SZD\d*|G103|G109)$/;
// Avions de chasse et d'entraînement militaire.
const CHASSE = /^(F\d{1,2}|F15|F16|F18[HS]?|F22|F35|EUFI|RFAL|MIR2|M2000|TOR|GRIF|JAS39|HAWK|T38|A10|SU\d\d|MG29|MG31|ALPH|AJET|M346|L39|T6|PC21|PC7|PC9|TUCA|JAGR)$/;
// Hélicoptères (même liste que les maquettes 3D, lib/maquettes.ts).
const HELICO = /^(H1\d\d|H160|H175|H225|EC\d\d|AS3\d|SA\d\d|R22|R44|R66|B06|B47|B212|B412|B429|B505|A109|A119|A139|A169|A189|S76|S92|NH90|EH10|MI\d+|KA\d\d|UH\d+|AH\d+|CH\d+|ALO\d|GAZL|PUMA|LYNX|TIGR|AS50|AS55|AS65|EC\d{3}|BK17|H47|H60|H64|V22)$/;

type Avionnable = { type?: string | null; plus?: { categorie?: string } };

/** La forme d'icône d'un avion. Le type précis l'emporte sur la catégorie ADS-B. */
export function formeAvion(a: Avionnable): FormeAvion {
  const type = (a.type ?? "").toUpperCase().trim();
  const categorie = (a.plus?.categorie ?? "").toUpperCase();
  // Hélicoptère d'abord : la catégorie A7 est fiable, le type aussi.
  if (categorie === "A7" || HELICO.test(type)) return "helico";
  if (type) {
    if (QUADRI.test(type)) return "quadri";
    if (GROS.test(type)) return "gros";
    if (REGIONAL.test(type)) return "regional";
    if (AFFAIRES.test(type)) return "affaires";
    if (TURBOPROP.test(type)) return "turboprop";
    if (PLANEUR.test(type)) return "planeur";
    if (CHASSE.test(type)) return "chasse";
    if (LEGER.test(type)) return "leger";
  }
  // Type inconnu : on se fie à la catégorie (poids) annoncée par le transpondeur.
  switch (categorie) {
    case "A1": case "B4": return "leger";       // léger (< 7 t), ULM
    case "A2": return "affaires";               // petit (7 à 34 t)
    case "A4": case "A3": return "ligne";       // gros (34 à 136 t), B757
    case "A5": return "gros";                   // très gros (> 136 t)
    case "A6": return "chasse";                 // très rapide et manœuvrant
    case "B1": return "planeur";
    default: return "ligne";
  }
}

/** Nom de l'image de la carte pour une forme (ex. « avion-gros »). */
export function imageAvion(forme: FormeAvion): string {
  return `avion-${forme}`;
}
