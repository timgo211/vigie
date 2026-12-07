// Maquettes 3D simplifiées (avion de ligne, petit avion, hélicoptère, train,
// cargo, voilier, petit bateau), dessinées avec des formes extrudées
// (« fill-extrusion » de MapLibre) : pas de fichier 3D à télécharger.
// Chaque pièce est un polygone vu de dessus, avec une hauteur basse et haute.
// Ce fichier ne contient que des calculs (testable sans carte).

/** Le genre de maquette (et de cockpit) à afficher. */
export type GenreMaquette = "ligne" | "leger" | "helico" | "train" | "rer" | "metro" | "tram" | "bus" | "cargo" | "voilier" | "bateau";

/** Le style de cockpit : pour les avions de ligne, Airbus (mini-manche) ou Boeing (volant). */
export type StyleCockpit = "airbus" | "boeing" | "ligne" | "leger" | "helico" | "train" | "passerelle";

// Codes OACI d'hélicoptères courants (ex. H135, EC35, AS50, R44…).
const HELICOS = /^(H1\d\d|H160|H175|H225|EC\d\d|AS\d\d|AS3\d|SA\d\d|R22|R44|R66|B06|B47|B212|B412|B429|B505|A109|A119|A139|A169|A189|S76|S92|NH90|EH10|MI\d|KA\d\d|UH\d|AH\d|CH\d|ALO\d|GAZL|PUMA|LYNX|TIGR)/;
// Petits avions courants (Cessna, Piper, Robin, Cirrus, Diamond, ULM…).
const LEGERS = /^(C1\d\d|C2\d\d|P28|PA\d|DR\d|DR40|SR2\d|DA\d\d|TB\d\d|BE\d\d|M20|AA5|C42|CRUZ|RV\d|TOBA|TRIN|G115|JAB|EV97|DV20|PC6|PC12|C208|BN2|DHC2|P68|TBM)/;

type Avionnable = { type?: string | null; plus?: { categorie?: string } };
type Bateauable = { type?: string | null };

/** Le genre de maquette d'un avion (d'après sa catégorie ADS-B et son type). */
export function genreAvion(a: Avionnable): GenreMaquette {
  const type = (a.type ?? "").toUpperCase();
  const categorie = a.plus?.categorie ?? "";
  if (categorie === "A7" || HELICOS.test(type)) return "helico";
  if (categorie === "A1" || categorie === "B1" || categorie === "B4" || LEGERS.test(type)) return "leger";
  return "ligne";
}

/** Le genre de maquette d'un bateau (d'après son type AIS en clair). */
export function genreBateau(b: Bateauable): GenreMaquette {
  const t = b.type ?? "";
  if (t === "Voilier") return "voilier";
  if (t === "Cargo" || t === "Pétrolier" || t === "Passagers" || t === "Militaire") return "cargo";
  return "bateau";
}

type Roulant = { genre?: string; urbain?: boolean };

/**
 * Le genre de maquette d'un train ou d'un transport urbain (d'après son type en clair,
 * lib/trains-monde.ts) : bus, tram, métro, RER (train de banlieue à étage) ou train.
 */
export function genreRoulant(t: Roulant): GenreMaquette {
  switch (t.genre) {
    case "Bus": case "Car": return "bus";
    case "Tram": case "Funiculaire": case "Téléphérique": return "tram";
    case "Métro": return "metro";
    case "Navette fluviale": return "bateau";
    case "Train de banlieue": return "rer";
    default: return t.urbain ? "bus" : "train";
  }
}

/** Couleur par défaut de chaque engin, quand la couleur de sa ligne n'est pas connue. */
export const COULEUR_DEFAUT: Partial<Record<GenreMaquette, string>> = {
  bus: "#16a34a", tram: "#0891b2", metro: "#2563eb", rer: "#7c3aed", train: "#a78bfa",
};

/** Couleur de ligne utilisable (« #RRGGBB » ou « RRGGBB », comme dans les horaires GTFS), sinon null. */
export function couleurLigne(brute: unknown): string | null {
  if (typeof brute !== "string") return null;
  const m = /^#?([0-9a-f]{6})$/i.exec(brute.trim());
  return m ? `#${m[1].toLowerCase()}` : null;
}

/** Le cockpit à dessiner pour un objet. */
export function styleCockpit(genre: GenreMaquette, typeAvion?: string | null): StyleCockpit {
  if (genre === "ligne") {
    const t = (typeAvion ?? "").toUpperCase();
    if (/^(A3\d\d|A2\d|A3|BCS)/.test(t)) return "airbus";
    if (/^(B7\d|B3\d|B7|B3)/.test(t)) return "boeing";
    return "ligne";
  }
  if (genre === "leger" || genre === "helico" || genre === "train") return genre;
  if (genre === "rer" || genre === "metro" || genre === "tram" || genre === "bus") return "train";
  return "passerelle";
}

/** Une pièce : polygone en mètres (x vers la droite, y vers l'avant), entre `bas` et `haut` (m). */
type Piece = { forme: [number, number][]; bas: number; haut: number; couleur: string };

const rect = (x1: number, y1: number, x2: number, y2: number): [number, number][] => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
/** Un cercle approché (pour un rotor). */
const cercle = (r: number, n = 20): [number, number][] =>
  Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as [number, number]);

/** Les pièces de chaque maquette, en mètres réels (longueur ≈ celle du vrai engin). */
export function pieces(genre: GenreMaquette, couleur: string): Piece[] {
  const blanc = "#f8fafc", gris = "#64748b", sombre = "#334155";
  switch (genre) {
    case "ligne": // ~40 m (type A320 / B737)
      return [
        { forme: [[-2, -17], [2, -17], [2, 15], [1.2, 19], [-1.2, 19], [-2, 15]], bas: 0, haut: 4, couleur: blanc }, // fuselage
        { forme: [[-1.4, -17], [1.4, -17], [0.6, -21], [-0.6, -21]], bas: 1.5, haut: 4, couleur: blanc }, // queue
        { forme: [[-2, 3], [-17, -6], [-17, -8], [-2, -3]], bas: 1, haut: 1.8, couleur: couleur }, // aile gauche
        { forme: [[2, 3], [17, -6], [17, -8], [2, -3]], bas: 1, haut: 1.8, couleur: couleur },
        { forme: rect(-7, 2, -5, -2), bas: -0.6, haut: 1, couleur: gris }, // réacteurs
        { forme: rect(5, 2, 7, -2), bas: -0.6, haut: 1, couleur: gris },
        { forme: [[-1, -14], [-7, -19], [-7, -20.5], [-1, -18]], bas: 3.4, haut: 3.9, couleur: couleur }, // empennage
        { forme: [[1, -14], [7, -19], [7, -20.5], [1, -18]], bas: 3.4, haut: 3.9, couleur: couleur },
        { forme: [[-0.3, -14], [0.3, -14], [0.3, -21], [-0.3, -21]], bas: 4, haut: 11, couleur: couleur }, // dérive
      ];
    case "leger": // ~8 m, aile haute (type Cessna 172)
      return [
        { forme: [[-0.6, -5], [0.6, -5], [0.7, 2], [0.4, 3.2], [-0.4, 3.2], [-0.7, 2]], bas: 0, haut: 1.5, couleur: blanc },
        { forme: rect(-5.5, 1.5, 5.5, 0), bas: 1.5, haut: 1.8, couleur: couleur }, // aile haute
        { forme: rect(-1.8, -4.2, 1.8, -5), bas: 0.8, haut: 1, couleur: couleur },
        { forme: rect(-0.1, -3.8, 0.1, -5), bas: 1, haut: 2.6, couleur: couleur },
      ];
    case "helico": // ~12 m
      return [
        { forme: [[-1.2, -2], [1.2, -2], [1.3, 1.5], [0.6, 3], [-0.6, 3], [-1.3, 1.5]], bas: 0.6, haut: 3, couleur: couleur }, // cabine
        { forme: rect(-0.3, -2, 0.3, -8), bas: 1.8, haut: 2.4, couleur: couleur }, // poutre de queue
        { forme: rect(-0.1, -7.5, 0.1, -8.4), bas: 2, haut: 4, couleur: couleur },
        { forme: cercle(5.5), bas: 3.4, haut: 3.55, couleur: sombre }, // rotor
        { forme: rect(-1.3, -1.5, -1.1, 2.5), bas: 0, haut: 0.3, couleur: sombre }, // patins
        { forme: rect(1.1, -1.5, 1.3, 2.5), bas: 0, haut: 0.3, couleur: sombre },
      ];
    case "train": { // 4 voitures de 25 m, motrice profilée devant
      const p: Piece[] = [{ forme: [[-1.5, 37], [1.5, 37], [1.5, 44], [0.6, 50], [-0.6, 50], [-1.5, 44]], bas: 0, haut: 4, couleur: blanc }];
      for (let i = 0; i < 4; i++) {
        const y = 36 - i * 26;
        p.push({ forme: rect(-1.5, y, 1.5, y - 25), bas: 0, haut: 4, couleur: i % 2 ? blanc : couleur });
        p.push({ forme: rect(-1.55, y - 2, 1.55, y - 23), bas: 2, haut: 2.8, couleur: sombre }); // bande de fenêtres
      }
      return p;
    }
    case "rer": { // 4 voitures à deux étages de 26 m (type MI09 / Z2N) : hautes, deux rangées de fenêtres
      const p: Piece[] = [];
      for (let i = 0; i < 4; i++) {
        const y = 52 - i * 26.3;
        const caisse = i === 0 ? [[-1.45, y - 26], [1.45, y - 26], [1.45, y - 2], [0.9, y], [-0.9, y], [-1.45, y - 2]] as [number, number][] : rect(-1.45, y, 1.45, y - 26);
        p.push({ forme: caisse, bas: 0.3, haut: 1.4, couleur }); // bas de caisse : couleur de la ligne
        p.push({ forme: caisse, bas: 1.4, haut: 4.3, couleur: blanc });
        p.push({ forme: rect(-1.5, y - 2.5, 1.5, y - 23.5), bas: 1.6, haut: 2.3, couleur: sombre }); // fenêtres du bas
        p.push({ forme: rect(-1.5, y - 2.5, 1.5, y - 23.5), bas: 3.0, haut: 3.8, couleur: sombre }); // fenêtres de l'étage
      }
      return p;
    }
    case "metro": { // 5 voitures de 15 m, bout plat, couleur de la ligne
      const p: Piece[] = [];
      for (let i = 0; i < 5; i++) {
        const y = 38 - i * 15.6;
        p.push({ forme: rect(-1.22, y, 1.22, y - 15), bas: 0.4, haut: 3.4, couleur });
        p.push({ forme: rect(-1.26, y - 1, 1.26, y - 14), bas: 1.3, haut: 2.4, couleur: sombre }); // fenêtres
        p.push({ forme: rect(-0.9, y - 1, 0.9, y - 14), bas: 3.4, haut: 3.6, couleur: gris }); // toit
      }
      p.push({ forme: rect(-1, 38, 1, 38.1), bas: 1.2, haut: 2.6, couleur: sombre }); // pare-brise
      return p;
    }
    case "tram": { // 5 modules articulés (~33 m), nez arrondis, soufflets sombres, pantographe sur le toit
      const p: Piece[] = [];
      const modules = [[16.5, 9.5], [9, 3.4], [2.9, -2.9], [-3.4, -9], [-9.5, -16.5]];
      modules.forEach(([avant, arriere], i) => {
        const nez = i === 0 ? 1.5 : 0, queue = i === 4 ? 1.5 : 0;
        const caisse: [number, number][] = [[-1.2, arriere + queue], [-0.7, arriere], [0.7, arriere], [1.2, arriere + queue], [1.2, avant - nez], [0.7, avant], [-0.7, avant], [-1.2, avant - nez]];
        p.push({ forme: caisse, bas: 0.3, haut: 3.3, couleur });
        p.push({ forme: rect(-1.24, avant - nez - 0.2, 1.24, arriere + queue + 0.2), bas: 1.0, haut: 2.6, couleur: sombre }); // grandes vitres
        if (i < 4) p.push({ forme: rect(-1.1, arriere, 1.1, modules[i + 1][0]), bas: 0.4, haut: 3.1, couleur: sombre }); // soufflet
      });
      p.push({ forme: rect(-0.8, 6.5, 0.8, 4.5), bas: 3.3, haut: 3.6, couleur: gris }); // équipements de toit
      p.push({ forme: rect(-0.7, 1.2, 0.7, 0.9), bas: 3.3, haut: 4.6, couleur: sombre }); // pantographe
      p.push({ forme: rect(-0.9, 1.3, 0.9, 0.8), bas: 4.6, haut: 4.75, couleur: sombre });
      return p;
    }
    case "bus": { // 12 m, court et trapu, toit blanc avec la climatisation, roues noires
      const noir = "#0f172a";
      return [
        { forme: rect(-1.27, -6, 1.27, 6), bas: 0.35, haut: 3.0, couleur },
        { forme: rect(-1.3, -5.4, 1.3, 4.6), bas: 1.25, haut: 2.6, couleur: sombre }, // vitres
        { forme: rect(-1.15, 6, 1.15, 6.08), bas: 1.0, haut: 2.8, couleur: noir }, // pare-brise
        { forme: rect(-1.27, -6, 1.27, 6), bas: 3.0, haut: 3.1, couleur: blanc }, // toit
        { forme: rect(-0.9, -3.5, 0.9, 1.5), bas: 3.1, haut: 3.45, couleur: blanc }, // climatisation
        { forme: rect(-1.32, 3.3, -1.0, 4.4), bas: 0, haut: 0.95, couleur: noir }, // roues
        { forme: rect(1.0, 3.3, 1.32, 4.4), bas: 0, haut: 0.95, couleur: noir },
        { forme: rect(-1.32, -3.6, -1.0, -2.5), bas: 0, haut: 0.95, couleur: noir },
        { forme: rect(1.0, -3.6, 1.32, -2.5), bas: 0, haut: 0.95, couleur: noir },
      ];
    }
    case "cargo": // ~150 m, château à l'arrière, conteneurs
      return [
        { forme: [[-11, -70], [11, -70], [11, 55], [0, 78], [-11, 55]], bas: 0, haut: 10, couleur: sombre }, // coque
        { forme: rect(-10, -66, 10, -50), bas: 10, haut: 32, couleur: blanc }, // château
        { forme: rect(-9, -44, 9, -10), bas: 10, haut: 18, couleur: "#dc2626" }, // conteneurs
        { forme: rect(-9, -8, 9, 22), bas: 10, haut: 18, couleur: couleur },
        { forme: rect(-9, 24, 9, 50), bas: 10, haut: 16, couleur: "#2563eb" },
      ];
    case "voilier": // ~12 m
      return [
        { forme: [[-1.8, -6], [1.8, -6], [1.8, 2], [0, 6], [-1.8, 2]], bas: 0, haut: 1.2, couleur: blanc },
        { forme: rect(-0.9, -3, 0.9, 0.5), bas: 1.2, haut: 2, couleur: couleur }, // rouf
        { forme: rect(-0.15, 0.5, 0.15, 0.9), bas: 1.2, haut: 16, couleur: sombre }, // mât
        { forme: [[-0.05, 0.6], [0.05, 0.6], [0.05, -4.5], [-0.05, -4.5]], bas: 2.5, haut: 15, couleur: "#f1f5f9" }, // grand-voile
      ];
    default: // petit bateau ~15 m
      return [
        { forme: [[-2.5, -7], [2.5, -7], [2.5, 3], [0, 8], [-2.5, 3]], bas: 0, haut: 1.8, couleur: blanc },
        { forme: rect(-1.8, -4, 1.8, 1), bas: 1.8, haut: 4, couleur: couleur },
      ];
  }
}

/** Longueur réelle approximative de chaque maquette (m), pour l'agrandir quand on dézoome. */
export const LONGUEUR: Record<GenreMaquette, number> = {
  ligne: 40, leger: 8, helico: 12, train: 60, rer: 105, metro: 77, tram: 33, bus: 12, cargo: 90, voilier: 12, bateau: 15,
};

/**
 * Taille minimale à l'écran (en pixels) des maquettes des autres engins : un bus reste plus petit
 * qu'un tram, lui-même plus court qu'un métro ou un RER, comme en vrai.
 */
export const PIXELS_MIN: Partial<Record<GenreMaquette, number>> = { bus: 20, tram: 32, metro: 40, rer: 44 };

/**
 * Combien agrandir la maquette pour qu'elle fasse au moins `pixels` à l'écran
 * (jamais plus petite que la réalité).
 */
export function agrandissement(genre: GenreMaquette, zoom: number, latitude: number, pixels = 70): number {
  // Mètres par pixel d'une carte MapLibre (tuiles de 512 px).
  const metresParPixel = (78_271.517 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
  return Math.max(1, (pixels * metresParPixel) / LONGUEUR[genre]);
}

/**
 * La maquette placée sur la carte : tournée selon le cap, agrandie de `echelle`,
 * et posée à `base` mètres au-dessus du sol.
 */
export function maquette(
  genre: GenreMaquette, lon: number, lat: number, cap: number, base: number, echelle: number, couleur: string,
): GeoJSON.Feature<GeoJSON.Polygon>[] {
  const a = (cap * Math.PI) / 180;
  const mLat = 111_320, mLon = 111_320 * Math.cos((lat * Math.PI) / 180);
  const placer = ([x, y]: [number, number]): [number, number] => {
    // Rotation : y = vers l'avant (cap), x = vers la droite.
    const est = (x * Math.cos(a) + y * Math.sin(a)) * echelle;
    const nord = (-x * Math.sin(a) + y * Math.cos(a)) * echelle;
    return [lon + est / mLon, lat + nord / mLat];
  };
  return pieces(genre, couleur).map((p) => {
    const anneau = p.forme.map(placer);
    anneau.push(anneau[0]);
    return {
      type: "Feature",
      properties: { bas: Math.max(0, base + p.bas * echelle), haut: Math.max(0.5, base + p.haut * echelle), couleur: p.couleur },
      geometry: { type: "Polygon", coordinates: [anneau] },
    };
  });
}
