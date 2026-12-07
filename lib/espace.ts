// La vue « Espace » : la Terre, la Lune, les planètes, les satellites et les
// lancements de fusées. Ce fichier ne contient que des calculs (testables sans
// réseau ni écran) ; l'affichage 3D est dans components/Espace.tsx.
//
// Sources :
//  - positions de la Lune, du Soleil et des planètes : astronomy-engine (calcul local) ;
//  - satellites : éléments orbitaux de CelesTrak (gratuit), propagés avec satellite.js ;
//  - lancements : Launch Library 2 de The Space Devs (gratuit, 15 demandes/heure).
import * as Astronomy from "astronomy-engine";
import { json2satrec, propagate, gstime, eciToGeodetic, degreesLat, degreesLong, type OMMJsonObject, type SatRec } from "satellite.js";

/** Rayon de la Terre (km) : l'unité de la scène 3D. */
export const RAYON_TERRE_KM = 6371;
const KM_PAR_UA = 149_597_870.7;

/**
 * Repère de la scène : équatorial (axe des pôles vers le haut).
 * Équatorial (x, y, z) → scène (x, z, -y), en rayons terrestres.
 */
export function versScene(x: number, y: number, z: number, echelle = 1): [number, number, number] {
  return [x * echelle, z * echelle, -y * echelle];
}

/** Angle de rotation de la Terre (temps sidéral de Greenwich, en radians). */
export function rotationTerre(date: Date): number {
  return gstime(date);
}

/** Direction (unitaire, repère de la scène) d'un astre vu depuis la Terre, et sa distance en km. */
function directionAstre(corps: Astronomy.Body, date: Date): { dir: [number, number, number]; distanceKm: number } {
  const v = Astronomy.GeoVector(corps, date, true);
  const n = Math.hypot(v.x, v.y, v.z);
  return { dir: versScene(v.x / n, v.y / n, v.z / n), distanceKm: n * KM_PAR_UA };
}

export type Astre = { nom: string; dir: [number, number, number]; distanceKm: number; couleur: string; rayonKm: number };

const PLANETES: { corps: Astronomy.Body; nom: string; couleur: string; rayonKm: number }[] = [
  { corps: Astronomy.Body.Mercury, nom: "Mercure", couleur: "#a8a29e", rayonKm: 2440 },
  { corps: Astronomy.Body.Venus, nom: "Vénus", couleur: "#fde68a", rayonKm: 6052 },
  { corps: Astronomy.Body.Mars, nom: "Mars", couleur: "#f97316", rayonKm: 3390 },
  { corps: Astronomy.Body.Jupiter, nom: "Jupiter", couleur: "#fbbf24", rayonKm: 69911 },
  { corps: Astronomy.Body.Saturn, nom: "Saturne", couleur: "#fcd34d", rayonKm: 58232 },
  { corps: Astronomy.Body.Uranus, nom: "Uranus", couleur: "#67e8f9", rayonKm: 25362 },
  { corps: Astronomy.Body.Neptune, nom: "Neptune", couleur: "#60a5fa", rayonKm: 24622 },
];

/** Soleil, Lune et planètes à la date donnée (directions réelles). */
export function astres(date: Date): { soleil: Astre; lune: Astre; planetes: Astre[] } {
  const s = directionAstre(Astronomy.Body.Sun, date);
  const l = directionAstre(Astronomy.Body.Moon, date);
  return {
    soleil: { nom: "Soleil", ...s, couleur: "#fde047", rayonKm: 696_340 },
    lune: { nom: "Lune", ...l, couleur: "#d4d4d8", rayonKm: 1737 },
    planetes: PLANETES.map((p) => ({ nom: p.nom, ...directionAstre(p.corps, date), couleur: p.couleur, rayonKm: p.rayonKm })),
  };
}

/** Phase de la Lune en clair (d'après l'angle Soleil-Lune). */
export function phaseLune(date: Date): string {
  const a = Astronomy.MoonPhase(date); // 0 = nouvelle, 90 = premier quartier, 180 = pleine…
  if (a < 22.5 || a >= 337.5) return "Nouvelle lune";
  if (a < 67.5) return "Premier croissant";
  if (a < 112.5) return "Premier quartier";
  if (a < 157.5) return "Gibbeuse croissante";
  if (a < 202.5) return "Pleine lune";
  if (a < 247.5) return "Gibbeuse décroissante";
  if (a < 292.5) return "Dernier quartier";
  return "Dernier croissant";
}

// ---------- Satellites ----------

export type Satellite = {
  id: number; nom: string; groupe: string; satrec: SatRec;
  /** Pays ou organisme propriétaire (catalogue SATCAT), en clair. */
  pays?: string;
  /** Satellite, étage de fusée, débris… */
  typeObjet?: string;
  /** Année de lancement. */
  annee?: number;
  /** Base de lancement, en clair. */
  base?: string;
  /** Opérateur ou constellation déduit du nom (Starlink, GPS, Galileo…). */
  constellation: string;
};

/** Nom du satellite → opérateur / constellation (les plus connus). L'ordre compte. */
const CONSTELLATIONS: [RegExp, string][] = [
  [/^STARLINK/, "Starlink (SpaceX)"], [/^ONEWEB/, "OneWeb (Eutelsat)"], [/^KUIPER/, "Kuiper (Amazon)"],
  [/^(ISS|ZARYA|POISK|NAUKA|PIRS|UNITY|ZVEZDA)\b/, "Station spatiale internationale"], [/^(CSS|TIANHE|WENTIAN|MENGTIAN|TIANZHOU|SHENZHOU)/, "Tiangong (Chine)"],
  [/^(SOYUZ|PROGRESS)/, "Soyouz / Progress (Russie)"], [/^(DRAGON|CREW DRAGON|CYGNUS|STARLINER)/, "Cargos et capsules (États-Unis)"],
  [/\b(GPS|NAVSTAR)\b/, "GPS (États-Unis)"], [/GLONASS/, "GLONASS (Russie)"], [/^(GALILEO|GSAT0)/, "Galileo (Europe)"],
  [/^BEIDOU/, "BeiDou (Chine)"], [/^(QZS|MICHIBIKI)/, "Michibiki (Japon)"], [/^IRNSS/, "NavIC (Inde)"],
  [/^IRIDIUM/, "Iridium"], [/^GLOBALSTAR/, "Globalstar"], [/^ORBCOMM/, "Orbcomm"], [/^(FLOCK|DOVE|SKYSAT|PELICAN)/, "Planet"],
  [/^(NOAA|GOES|JPSS|SUOMI)/, "NOAA (météo États-Unis)"], [/^(METEOSAT|MSG|METOP|MTG)/, "EUMETSAT (météo Europe)"],
  [/^(FENGYUN|FY-)/, "Fengyun (météo Chine)"], [/^HIMAWARI/, "Himawari (météo Japon)"], [/^(METEOR|ELEKTRO|ARKTIKA)/, "Météo Russie"],
  [/^SENTINEL/, "Copernicus Sentinel (Europe)"], [/^LANDSAT/, "Landsat (États-Unis)"], [/^(TERRA|AQUA|AURA)\b/, "NASA Terre"],
  [/^(HST|HUBBLE)/, "Hubble"], [/^(INTELSAT|IS-)/, "Intelsat"], [/^(SES|ASTRA|O3B)/, "SES"], [/^EUTELSAT/, "Eutelsat"],
  [/^(VIASAT|INMARSAT)/, "Viasat / Inmarsat"], [/^(ECHOSTAR|DIRECTV|SIRIUS|XM)/, "Télévision / radio (États-Unis)"],
  [/^(YAOGAN|JILIN|GAOFEN)/, "Observation (Chine)"], [/^(COSMOS|KOSMOS)/, "Cosmos (Russie)"], [/^(USA|NROL)\b/, "Militaire (États-Unis)"],
];

export function constellation(nom: string): string {
  const n = nom.toUpperCase();
  for (const [motif, libelle] of CONSTELLATIONS) if (motif.test(n)) return libelle;
  return "Autres";
}

/** Codes « OWNER » du catalogue SATCAT de CelesTrak → nom en français (les plus courants). */
const PAYS: Record<string, string> = {
  US: "États-Unis", PRC: "Chine", CIS: "Russie", FR: "France", ESA: "Agence spatiale européenne", EUME: "EUMETSAT",
  EUTE: "Eutelsat", JPN: "Japon", IND: "Inde", UK: "Royaume-Uni", GER: "Allemagne", IT: "Italie", SPN: "Espagne",
  CA: "Canada", ISS: "Station spatiale internationale", SES: "SES", ITSO: "Intelsat", GLOB: "Globalstar",
  ORB: "Orbcomm", IRID: "Iridium", SKOR: "Corée du Sud", NKOR: "Corée du Nord", ISRA: "Israël", BRAZ: "Brésil",
  AB: "Arabsat", AUS: "Australie", ARGN: "Argentine", TURK: "Turquie", UAE: "Émirats arabes unis", IRAN: "Iran",
  NETH: "Pays-Bas", LUXE: "Luxembourg", SAFR: "Afrique du Sud", MEX: "Mexique", INDO: "Indonésie", TWN: "Taïwan",
  SWED: "Suède", NOR: "Norvège", FIN: "Finlande", DEN: "Danemark", BEL: "Belgique", SWTZ: "Suisse", POL: "Pologne",
  CHLE: "Chili", PAKI: "Pakistan", THAI: "Thaïlande", VTNM: "Viêt Nam", SAUD: "Arabie saoudite", EGYP: "Égypte",
  NZ: "Nouvelle-Zélande", KAZ: "Kazakhstan", UKR: "Ukraine", ASRA: "Autriche", QAT: "Qatar", NIG: "Nigeria",
  ALG: "Algérie", MA: "Maroc", PERU: "Pérou", COL: "Colombie", BGD: "Bangladesh", FRIT: "France et Italie",
};
const TYPES: Record<string, string> = { PAY: "Satellite", "R/B": "Étage de fusée", DEB: "Débris", UNK: "Inconnu" };
/** Bases de lancement (codes SATCAT) les plus courantes. */
const BASES: Record<string, string> = {
  AFETR: "Cap Canaveral (Floride)", AFWTR: "Vandenberg (Californie)", TYMSC: "Baïkonour", PLMSC: "Plessetsk",
  FRGUI: "Kourou (Guyane)", JSC: "Jiuquan", XSC: "Xichang", TSC: "Taiyuan", WSC: "Wenchang", SRILR: "Sriharikota",
  TANSC: "Tanegashima", KYMSC: "Kapustin Yar", VOSTO: "Vostotchny", RLLB: "Mahia (Nouvelle-Zélande)",
  ERAS: "Navire (océan)", YSLA: "Mer Jaune", KSCUT: "Uchinoura", WRAS: "Wallops (Virginie)", SEAL: "Sea Launch",
};

export function nomPays(code: string): string { return PAYS[code] ?? code; }

// Listes complètes pour les menus de filtres de la vue Espace (chaque option avec son nombre, 0 compris).
export const LISTE_CONSTELLATIONS: string[] = [...new Set(CONSTELLATIONS.map(([, nom]) => nom)), "Autres"];
export const LISTE_PAYS_SAT: string[] = [...new Set(Object.values(PAYS))];
export const LISTE_TYPES_OBJET: string[] = Object.values(TYPES);
/** Familles de fusées : « Falcon 9 » regroupe « Falcon 9 Block 5 », etc. */
export const FAMILLES_FUSEES = [
  "Falcon 9", "Falcon Heavy", "Starship", "Electron", "Neutron", "New Glenn", "New Shepard", "Vulcan", "Atlas V", "Antares", "Minotaur",
  "Firefly Alpha", "Ariane 6", "Vega", "Soyuz", "Angara", "Proton", "Long March", "Kuaizhou", "Ceres-1", "Zhuque", "Tianlong", "Gravity",
  "Kinetica", "Jielong", "Hyperbola", "PSLV", "GSLV", "LVM3", "SSLV", "H3", "H-IIA", "Epsilon", "Nuri", "Shavit", "Simorgh", "Qaem", "Eris",
  "Spectrum", "RFA One",
];
/** Agences et entreprises de lancement (noms de Launch Library 2, le début suffit). */
export const AGENCES_LANCEMENT = [
  "SpaceX", "Rocket Lab", "Blue Origin", "United Launch Alliance", "Northrop Grumman", "Firefly Aerospace", "NASA", "Arianespace",
  "European Space Agency", "Russian Federal Space Agency (ROSCOSMOS)", "China Aerospace Science and Technology Corporation",
  "ExPace", "Galactic Energy", "LandSpace", "Space Pioneer", "CAS Space", "iSpace", "Orienspace", "Indian Space Research Organization",
  "Japan Aerospace Exploration Agency", "Mitsubishi Heavy Industries", "Korea Aerospace Research Institute", "Israel Aerospace Industries",
  "Iranian Space Agency", "Gilmour Space Technologies", "Isar Aerospace", "Rocket Factory Augsburg", "Skyroot Aerospace",
];


/** Les éléments orbitaux (format JSON « OMM » de CelesTrak) → satellites prêts à calculer. */
export function lireSatellites(elements: unknown, groupe: string): Satellite[] {
  if (!Array.isArray(elements)) return [];
  const liste: Satellite[] = [];
  for (const e of elements as OMMJsonObject[]) {
    try {
      const satrec = json2satrec(e);
      if (satrec.error) continue;
      const fiche = e as unknown as { OWNER?: string; OBJECT_TYPE?: string; LAUNCH_DATE?: string; LAUNCH_SITE?: string };
      const annee = Number(String(fiche.LAUNCH_DATE ?? "").slice(0, 4));
      liste.push({
        id: Number(e.NORAD_CAT_ID), nom: String(e.OBJECT_NAME ?? "").trim(), groupe, satrec,
        pays: fiche.OWNER ? nomPays(fiche.OWNER) : undefined,
        typeObjet: fiche.OBJECT_TYPE ? TYPES[fiche.OBJECT_TYPE] ?? fiche.OBJECT_TYPE : undefined,
        annee: annee > 1950 ? annee : undefined,
        base: fiche.LAUNCH_SITE ? BASES[fiche.LAUNCH_SITE] ?? fiche.LAUNCH_SITE : undefined,
        constellation: constellation(String(e.OBJECT_NAME ?? "")),
      });
    } catch { /* élément illisible : on l'ignore */ }
  }
  return liste;
}

export type PositionSatellite = {
  /** Position dans la scène (rayons terrestres). */
  scene: [number, number, number];
  altitudeKm: number;
  vitesseKms: number;
  latitude: number;
  longitude: number;
};

/** Où est le satellite à cette date (null si le calcul échoue, ex. satellite retombé). */
export function positionSatellite(sat: Satellite, date: Date): PositionSatellite | null {
  const r = propagate(sat.satrec, date);
  if (!r || typeof r.position !== "object" || !r.position || typeof r.velocity !== "object" || !r.velocity) return null;
  const p = r.position, v = r.velocity;
  if (![p.x, p.y, p.z].every(Number.isFinite)) return null;
  const geo = eciToGeodetic(p, gstime(date));
  return {
    scene: versScene(p.x, p.y, p.z, 1 / RAYON_TERRE_KM),
    altitudeKm: geo.height,
    vitesseKms: Math.hypot(v.x, v.y, v.z),
    latitude: degreesLat(geo.latitude),
    longitude: degreesLong(geo.longitude),
  };
}

/** L'orbite du satellite sur un tour (points de la scène), pour la dessiner. */
export function orbite(sat: Satellite, date: Date, points = 120): [number, number, number][] {
  // Période en minutes : 2π / mouvement moyen (radians par minute).
  const periodeMin = (2 * Math.PI) / sat.satrec.no;
  const trace: [number, number, number][] = [];
  for (let i = 0; i <= points; i++) {
    const p = positionSatellite(sat, new Date(date.getTime() + (i / points) * periodeMin * 60_000));
    if (p) trace.push(p.scene);
  }
  return trace;
}

/** Point de la surface (lat, lon en degrés) dans le repère TOURNANT de la Terre (scène, rayon 1). */
export function pointTerre(latitude: number, longitude: number, rayon = 1): [number, number, number] {
  const la = (latitude * Math.PI) / 180, lo = (longitude * Math.PI) / 180;
  return versScene(Math.cos(la) * Math.cos(lo) * rayon, Math.cos(la) * Math.sin(lo) * rayon, Math.sin(la) * rayon);
}

// ---------- Lancements ----------

export type Lancement = {
  id: string;
  nom: string;
  fusee: string | null;
  operateur: string | null;
  /** Heure prévue (ms). */
  date: number;
  statut: string;
  /** La fusée vole en ce moment. */
  enVol: boolean;
  pas: string | null;
  lieu: string | null;
  latitude: number | null;
  longitude: number | null;
  mission: string | null;
  orbite: string | null;
  image: string | null;
  /** Pays du pas de tir. */
  pays: string | null;
  /** Agence publique, entreprise… */
  typeAgence: string | null;
  /** Type de mission (communications, observation de la Terre…). */
  typeMission: string | null;
};

/** Pays des pas de tir (Launch Library 2 les donne en anglais). */
const PAYS_EN: Record<string, string> = {
  "United States of America": "États-Unis", USA: "États-Unis", China: "Chine", CHN: "Chine", "French Guiana": "Guyane (France)",
  GUF: "Guyane (France)", "Russian Federation": "Russie", Russia: "Russie", RUS: "Russie", Kazakhstan: "Kazakhstan", KAZ: "Kazakhstan",
  India: "Inde", IND: "Inde", Japan: "Japon", JPN: "Japon", "New Zealand": "Nouvelle-Zélande", NZL: "Nouvelle-Zélande",
  "Iran, Islamic Republic of": "Iran", Iran: "Iran", IRN: "Iran", "Korea, Republic of": "Corée du Sud", KOR: "Corée du Sud",
  "Korea, Democratic People's Republic of": "Corée du Nord", PRK: "Corée du Nord", Israel: "Israël", ISR: "Israël",
  Australia: "Australie", AUS: "Australie", Norway: "Norvège", NOR: "Norvège", Sweden: "Suède", SWE: "Suède",
  "United Kingdom": "Royaume-Uni", GBR: "Royaume-Uni", Brazil: "Brésil", BRA: "Brésil",
};

const TYPES_AGENCE: Record<string, string> = { Government: "Agence publique", Commercial: "Entreprise", Multinational: "Multinational", Private: "Privé", Educational: "Université" };
const TYPES_MISSION: Record<string, string> = {
  Communications: "Communications", "Earth Science": "Observation de la Terre", Navigation: "Navigation",
  "Human Exploration": "Vol habité", Resupply: "Ravitaillement", Government: "Gouvernement", "Government/Top Secret": "Secret / militaire",
  "Planetary Science": "Exploration planétaire", Astrophysics: "Astronomie", "Test Flight": "Vol d'essai", Tourism: "Tourisme",
  "Technology Demonstration": "Démonstration", Robotic: "Robotique", Dedicated: "Mission dédiée", Heliophysics: "Soleil",
};

export const LISTE_PAYS_LANCEMENT: string[] = [...new Set(Object.values(PAYS_EN))];
export const LISTE_MISSIONS: string[] = Object.values(TYPES_MISSION);

const STATUTS: Record<string, string> = {
  Go: "Prêt (feu vert)", TBC: "À confirmer", TBD: "Date à préciser", Hold: "En attente",
  "In Flight": "En vol", Success: "Réussi", Failure: "Échec", "Partial Failure": "Échec partiel",
};

function nombre(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** Lit la réponse de Launch Library 2 (/launches/upcoming/ ou /launches/). */
export function convertirLancements(reponse: unknown): Lancement[] {
  const resultats = (reponse as { results?: Record<string, unknown>[] } | null)?.results ?? [];
  const liste: Lancement[] = [];
  for (const r of resultats) {
    const date = Date.parse(String(r.net ?? ""));
    if (Number.isNaN(date) || typeof r.id !== "string") continue;
    const statut = (r.status ?? {}) as { abbrev?: string; name?: string };
    const pad = (r.pad ?? {}) as {
      name?: string; latitude?: unknown; longitude?: unknown; country?: { name?: string };
      location?: { name?: string; country?: { name?: string }; country_code?: string };
    };
    const mission = (r.mission ?? null) as { name?: string; description?: string; type?: string; orbit?: { abbrev?: string; name?: string } } | null;
    const agence = (r.launch_service_provider ?? {}) as { name?: string; type?: string | { name?: string } };
    const typeAgence = typeof agence.type === "string" ? agence.type : agence.type?.name;
    const fusee = (r.rocket as { configuration?: { full_name?: string; name?: string } } | undefined)?.configuration;
    const image = r.image as string | { image_url?: string; thumbnail_url?: string } | null | undefined;
    liste.push({
      id: r.id,
      nom: String(r.name ?? ""),
      fusee: fusee?.full_name ?? fusee?.name ?? null,
      operateur: agence.name ?? null,
      date,
      statut: STATUTS[statut.abbrev ?? ""] ?? statut.name ?? "Prévu",
      enVol: statut.abbrev === "In Flight",
      pas: pad.name ?? null,
      lieu: pad.location?.name ?? null,
      latitude: nombre(pad.latitude),
      longitude: nombre(pad.longitude),
      mission: mission?.description ?? mission?.name ?? null,
      orbite: mission?.orbit?.name ?? mission?.orbit?.abbrev ?? null,
      image: typeof image === "string" ? image : image?.thumbnail_url ?? image?.image_url ?? null,
      pays: ((p) => (p ? PAYS_EN[p] ?? p : null))(pad.country?.name ?? pad.location?.country?.name ?? pad.location?.country_code),
      typeAgence: typeAgence ? TYPES_AGENCE[typeAgence] ?? typeAgence : null,
      typeMission: mission?.type ? TYPES_MISSION[mission.type] ?? mission.type : null,
    });
  }
  return liste.sort((a, b) => a.date - b.date);
}

/** « dans 2 j 3 h », « dans 12 min », « il y a 5 min ». */
export function compteARebours(date: number, maintenant = Date.now()): string {
  const ecart = date - maintenant;
  const abs = Math.abs(ecart);
  const j = Math.floor(abs / 86_400_000), h = Math.floor((abs % 86_400_000) / 3_600_000), m = Math.floor((abs % 3_600_000) / 60_000);
  const texte = j > 0 ? `${j} j ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`;
  return ecart >= 0 ? `dans ${texte}` : `il y a ${texte}`;
}
