// Façades des bâtiments en 3D (vue cockpit et vue 3D) : petites images répétées sur les murs,
// avec des fenêtres. Dessinées ici pixel par pixel (aucun fichier à télécharger).

export type Facade = { nom: string; largeur: number; hauteur: number; donnees: Uint8ClampedArray };

type Couleur = [number, number, number];
const hex = (h: string): Couleur => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/**
 * Une façade : un mur, et des fenêtres en grille.
 * `colonnes` × `etages` fenêtres par image ; `fenetre` : part de la case occupée par la vitre (0 à 1).
 */
function dessiner(nom: string, taille: number, mur: string, vitre: string, cadre: string, colonnes: number, etages: number, fenetre: [number, number], sombre = 1): Facade {
  const d = new Uint8ClampedArray(taille * taille * 4);
  const [m, v, c] = [hex(mur), hex(vitre), hex(cadre)].map((x) => x.map((n) => Math.round(n * sombre)) as Couleur);
  const lc = taille / colonnes, he = taille / etages;
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      // Position dans la case de la fenêtre (0 à 1).
      const fx = (x % lc) / lc, fy = (y % he) / he;
      const [mx, my] = [(1 - fenetre[0]) / 2, (1 - fenetre[1]) / 2];
      const dansVitre = fx >= mx && fx < 1 - mx && fy >= my && fy < 1 - my;
      const bord = dansVitre && (fx < mx + 0.06 || fx >= 1 - mx - 0.06 || fy < my + 0.06 || fy >= 1 - my - 0.06);
      // Un peu de grain sur le mur, pour éviter l'aplat.
      const grain = ((x * 7 + y * 13) % 5) - 2;
      const [r, g, b] = dansVitre ? (bord ? c : v) : m.map((n) => n + grain) as Couleur;
      const i = (y * taille + x) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  return { nom, largeur: taille, hauteur: taille, donnees: d };
}

/** Les façades disponibles. En mode sombre, elles sont assombries (`sombre` < 1). */
export function facades(sombre = false): Facade[] {
  const f = sombre ? 0.55 : 1;
  return [
    // Maison : crépi clair, 2 fenêtres par étage.
    dessiner("facade-maison", 32, "#e9dcc3", "#5b7083", "#f5efe4", 2, 1, [0.42, 0.5], f),
    // Immeuble ancien : pierre beige, fenêtres hautes.
    dessiner("facade-immeuble", 32, "#d9c7a7", "#4a5b6b", "#efe6d6", 2, 2, [0.4, 0.62], f),
    // Immeuble récent : enduit blanc cassé, larges baies.
    dessiner("facade-moderne", 32, "#cfd3d6", "#3d556b", "#9aa3aa", 2, 2, [0.7, 0.55], f),
    // Tour : verre bleuté.
    dessiner("facade-tour", 32, "#7d93a8", "#36506b", "#a9b8c6", 4, 4, [0.86, 0.8], f),
    // Bâtiment industriel : bardage, rares fenêtres.
    dessiner("facade-hangar", 32, "#b9b6ae", "#5f6a72", "#cfccc4", 1, 1, [0.5, 0.2], f),
  ];
}

/**
 * Quelle façade pour quel bâtiment (expression de style MapLibre) :
 * selon la hauteur et le genre du bâtiment dans OpenStreetMap.
 */
export const EXPRESSION_FACADE = [
  "case",
  ["in", ["get", "class"], ["literal", ["industrial", "commercial", "warehouse", "retail"]]], "facade-hangar",
  [">=", ["coalesce", ["get", "render_height"], 8], 45], "facade-tour",
  [">=", ["coalesce", ["get", "render_height"], 8], 20], "facade-moderne",
  [">=", ["coalesce", ["get", "render_height"], 8], 11], "facade-immeuble",
  "facade-maison",
] as const;

/** Couleur des toits (une teinte stable par bâtiment, d'après sa hauteur). */
export const EXPRESSION_TOIT = [
  "case",
  [">=", ["coalesce", ["get", "render_height"], 8], 20], "#8b8f94",
  ["<", ["%", ["coalesce", ["get", "render_height"], 8], 3], 1], "#a2553e",
  ["<", ["%", ["coalesce", ["get", "render_height"], 8], 3], 2], "#8d4a37",
  "#6e6a66",
] as const;
