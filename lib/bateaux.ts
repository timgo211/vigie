// Ce fichier décrit ce qu'est un "bateau" dans Vigie, et transforme les
// messages AIS bruts (format d'Open Waters, compatible AISStream) en données simples.
//
// L'AIS est le système radio par lequel les navires annoncent leur position.
// Le flux envoie deux grandes familles de messages :
//  - les rapports de position (où est le navire, à quelle vitesse, vers où) ;
//  - les données statiques (nom, type, destination), envoyées moins souvent.
// On fusionne les deux pour obtenir une fiche complète.

/** Un bateau tel qu'on l'utilise dans l'application. */
export type Bateau = {
  /** Numéro MMSI : l'identifiant unique de l'émetteur AIS (9 chiffres). */
  mmsi: number;
  nom: string | null;
  latitude: number;
  longitude: number;
  /** Vitesse sur le fond, en nœuds. */
  vitesse: number | null;
  /** Cap en degrés (0 = nord). */
  cap: number | null;
  destination: string | null;
  /** Type de navire en clair (cargo, pétrolier, plaisance…). */
  type: string | null;
  /** Date de la dernière position reçue (millisecondes depuis 1970). */
  vuLe: number;
};

/** Forme (simplifiée) d'un message AIS reçu du flux. */
export type MessageAIS = {
  MessageType?: string;
  MetaData?: { MMSI?: number; ShipName?: string; latitude?: number; longitude?: number };
  Message?: {
    PositionReport?: RapportPosition;
    StandardClassBPositionReport?: RapportPosition;
    ShipStaticData?: { Name?: string; Destination?: string; Type?: number };
  };
};

type RapportPosition = {
  Latitude?: number;
  Longitude?: number;
  Sog?: number;
  Cog?: number;
  TrueHeading?: number;
};

/** Nettoie un texte AIS : enlève les espaces et les "@" de remplissage. */
function nettoyer(texte: string | undefined): string | null {
  const propre = (texte ?? "").replace(/@+/g, "").trim();
  return propre || null;
}

/** Traduit le code de type AIS (un nombre de 0 à 99) en mot compréhensible. */
export function typeDeNavire(code: number | undefined): string | null {
  if (code === undefined || code === 0) return null;
  if (code === 30) return "Pêche";
  if (code === 31 || code === 32 || code === 52) return "Remorqueur";
  if (code === 35) return "Militaire";
  if (code === 36) return "Voilier";
  if (code === 37) return "Plaisance";
  if (code === 50) return "Pilote";
  if (code === 51) return "Sauvetage";
  if (code === 55) return "Police";
  if (code >= 40 && code <= 49) return "Grande vitesse";
  if (code >= 60 && code <= 69) return "Passagers";
  if (code >= 70 && code <= 79) return "Cargo";
  if (code >= 80 && code <= 89) return "Pétrolier";
  return "Autre";
}

/** Une coordonnée AIS valide (91 et 181 veulent dire "inconnue"). */
function positionValide(lat: number | undefined, lon: number | undefined): boolean {
  return (
    typeof lat === "number" && typeof lon === "number" &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)
  );
}

/**
 * Applique un message AIS à la liste des bateaux connus (rangés par MMSI).
 * Renvoie true si le message a été utilisé.
 */
export function appliquerMessage(
  bateaux: Map<number, Bateau>,
  message: MessageAIS,
  maintenant = Date.now(),
): boolean {
  const mmsi = message.MetaData?.MMSI;
  if (typeof mmsi !== "number") return false;
  const connu = bateaux.get(mmsi);
  const contenu = message.Message ?? {};

  // Rapport de position (classe A pour les grands navires, classe B pour les petits).
  const position = contenu.PositionReport ?? contenu.StandardClassBPositionReport;
  if (position) {
    if (!positionValide(position.Latitude, position.Longitude)) return false;
    // 511 = cap vrai inconnu ; 360 = route inconnue.
    const cap =
      position.TrueHeading !== undefined && position.TrueHeading < 360
        ? position.TrueHeading
        : position.Cog !== undefined && position.Cog < 360
          ? position.Cog
          : null;
    bateaux.set(mmsi, {
      mmsi,
      nom: connu?.nom ?? nettoyer(message.MetaData?.ShipName),
      destination: connu?.destination ?? null,
      type: connu?.type ?? null,
      latitude: position.Latitude!,
      longitude: position.Longitude!,
      // 102,3 nœuds = vitesse inconnue.
      vitesse: position.Sog !== undefined && position.Sog < 102.3 ? position.Sog : null,
      cap,
      vuLe: maintenant,
    });
    return true;
  }

  // Données statiques : on complète la fiche d'un bateau déjà positionné.
  const statique = contenu.ShipStaticData;
  if (statique && connu) {
    connu.nom = nettoyer(statique.Name) ?? connu.nom;
    connu.destination = nettoyer(statique.Destination) ?? connu.destination;
    connu.type = typeDeNavire(statique.Type) ?? connu.type;
    return true;
  }
  return false;
}

/** Une zone rectangulaire de la carte. */
export type Zone = { latMin: number; latMax: number; lonMin: number; lonMax: number };

/** Les bateaux d'une zone, vus depuis moins de `ageMaxMs`. */
export function bateauxDansZone(
  bateaux: Iterable<Bateau>,
  zone: Zone,
  ageMaxMs: number,
  maintenant = Date.now(),
): Bateau[] {
  const resultat: Bateau[] = [];
  for (const b of bateaux) {
    if (maintenant - b.vuLe > ageMaxMs) continue;
    if (b.latitude < zone.latMin || b.latitude > zone.latMax) continue;
    if (b.longitude < zone.lonMin || b.longitude > zone.lonMax) continue;
    resultat.push(b);
  }
  return resultat;
}

/** Lit une zone depuis les paramètres d'une adresse. Renvoie null si invalide. */
export function lireZone(params: URLSearchParams): Zone | null {
  const zone = {
    latMin: Number(params.get("latMin")),
    latMax: Number(params.get("latMax")),
    lonMin: Number(params.get("lonMin")),
    lonMax: Number(params.get("lonMax")),
  };
  const noms = ["latMin", "latMax", "lonMin", "lonMax"] as const;
  if (noms.some((n) => !params.has(n) || !Number.isFinite(zone[n]))) return null;
  if (zone.latMin > zone.latMax || zone.lonMin > zone.lonMax) return null;
  if (Math.abs(zone.latMin) > 90 || Math.abs(zone.latMax) > 90) return null;
  if (Math.abs(zone.lonMin) > 180 || Math.abs(zone.lonMax) > 180) return null;
  return zone;
}

/**
 * Cherche des bateaux par numéro MMSI (exact) ou par nom (début ou partie du nom).
 * Les noms qui commencent par le texte passent en premier.
 */
export function chercherBateaux(bateaux: Iterable<Bateau>, texte: string, max = 10): Bateau[] {
  const recherche = texte.trim().toUpperCase();
  if (recherche.length < 2) return [];
  const mmsi = /^\d{9}$/.test(recherche) ? Number(recherche) : null;

  const debut: Bateau[] = [];
  const milieu: Bateau[] = [];
  for (const b of bateaux) {
    if (mmsi !== null) {
      if (b.mmsi === mmsi) return [b];
      continue;
    }
    const nom = (b.nom ?? "").toUpperCase();
    if (nom.startsWith(recherche)) debut.push(b);
    else if (nom.includes(recherche)) milieu.push(b);
  }
  return [...debut, ...milieu].slice(0, max);
}
