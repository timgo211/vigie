// Thème de l'appli : automatique (comme le téléphone), clair ou sombre.
// Le choix est retenu sur l'appareil. La classe "sombre" sur <html> active
// les couleurs sombres (voir app/globals.css).

export type Theme = "auto" | "clair" | "sombre";
export const CLE_THEME = "vigie-theme";

/** Le thème choisi (auto si rien n'est enregistré). */
export function themeChoisi(): Theme {
  try {
    const t = JSON.parse(localStorage.getItem(CLE_THEME) ?? '"auto"');
    return t === "clair" || t === "sombre" ? t : "auto";
  } catch {
    return "auto";
  }
}

/** Vrai si l'affichage doit être sombre maintenant. */
export function estSombre(theme: Theme = themeChoisi()): boolean {
  if (theme !== "auto") return theme === "sombre";
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches === true;
}

/**
 * Le petit script lancé avant l'affichage de la page (dans app/layout.tsx),
 * pour ne pas voir un éclair blanc en mode sombre. Même logique qu'au-dessus.
 */
export const SCRIPT_THEME = `try{var t=JSON.parse(localStorage.getItem("${CLE_THEME}")||'"auto"');if(t==="sombre"||(t!=="clair"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("sombre")}catch(e){}`;
