// Les « vols spéciaux » : les avions qui valent le coup d'œil (A380, Antonov,
// Beluga, Canadair, Patrouille de France, militaires…). Ils déclenchent une
// alerte à part, même quand les autres alertes sont regroupées.
import type { Avion } from "./avions.ts";

export type VolSpecial = { emoji: string; nom: string };

/** Par code de type OACI (début du code). L'ordre compte : le premier qui correspond gagne. */
const TYPES: [RegExp, VolSpecial][] = [
  [/^A388$/, { emoji: "🐳", nom: "Airbus A380" }],
  [/^A225$/, { emoji: "🦣", nom: "Antonov An-225" }],
  [/^A124$/, { emoji: "🦣", nom: "Antonov An-124" }],
  [/^(A3ST|A337)$/, { emoji: "🐋", nom: "Airbus Beluga" }],
  [/^B74/, { emoji: "👑", nom: "Boeing 747" }],
  [/^CL[24]/, { emoji: "🔥", nom: "Canadair (bombardier d'eau)" }],
  [/^ALPJ$/, { emoji: "🇫🇷", nom: "Alpha Jet (Patrouille de France ?)" }],
  [/^SGUP$/, { emoji: "🐋", nom: "Super Guppy" }],
  [/^AN22$/, { emoji: "🦣", nom: "Antonov An-22" }],
  [/^IL76$/, { emoji: "🦣", nom: "Iliouchine Il-76" }],
  [/^A400$/, { emoji: "🎖", nom: "Airbus A400M" }],
  [/^(C5M?|C17|B52|B1|B2|E3TF|E3CF|E6|K35R|KC2|U2|SR71|F22|F35)$/, { emoji: "🎖", nom: "Avion militaire rare" }],
  [/^(CONC|TU44|DC3|C47|JU52|SPIT|P51)$/, { emoji: "🕰", nom: "Avion historique" }],
];

/** Indicatifs connus (Sécurité civile, Patrouille de France…). */
const INDICATIFS: [RegExp, VolSpecial][] = [
  [/^PELICAN/, { emoji: "🔥", nom: "Canadair de la Sécurité civile" }],
  [/^MILAN/, { emoji: "🔥", nom: "Dash 8 de la Sécurité civile" }],
  [/^(FAF|CTM)\d*PAF|^PATROUIL/, { emoji: "🇫🇷", nom: "Patrouille de France" }],
  [/^(COTAM|CTM)\d/, { emoji: "🎖", nom: "Transport militaire français" }],
  [/^(SAMU|DRAGON)/, { emoji: "🚁", nom: "Hélicoptère de secours" }],
];

/** Ce vol est-il spécial ? (null sinon) */
export function volSpecial(a: Pick<Avion, "type" | "indicatif"> & { plus?: { militaire?: boolean } }): VolSpecial | null {
  const type = (a.type ?? "").toUpperCase();
  const indicatif = a.indicatif.trim().toUpperCase();
  for (const [r, v] of INDICATIFS) if (r.test(indicatif)) return v;
  for (const [r, v] of TYPES) if (r.test(type)) return v;
  if (a.plus?.militaire) return { emoji: "🎖", nom: "Avion militaire" };
  return null;
}
