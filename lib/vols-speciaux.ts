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

/**
 * Appareils remarquables, pour la section « Appareils rares » des Stats seulement
 * (pas d'alerte : ils sont plus fréquents que les vols spéciaux). Codes de type OACI exacts.
 */
const REMARQUABLES: [RegExp, VolSpecial][] = [
  // Gros porteurs et cargos devenus rares
  [/^BLCF$/, { emoji: "🐋", nom: "Boeing Dreamlifter" }],
  [/^A34[2356]$/, { emoji: "🐘", nom: "Airbus A340" }],
  [/^MD11$/, { emoji: "📦", nom: "McDonnell Douglas MD-11" }],
  [/^DC10$/, { emoji: "📦", nom: "McDonnell Douglas DC-10" }],
  [/^L101$/, { emoji: "🕰", nom: "Lockheed TriStar" }],
  [/^(A30B|A306|A310)$/, { emoji: "📦", nom: "Airbus A300 / A310" }],
  [/^B779$/, { emoji: "🆕", nom: "Boeing 777-9" }],
  // Avions de ligne rares ou anciens
  [/^A318$/, { emoji: "🐣", nom: "Airbus A318 (le plus petit Airbus)" }],
  [/^B75[23]$/, { emoji: "✏️", nom: "Boeing 757" }],
  [/^B712$/, { emoji: "✈️", nom: "Boeing 717" }],
  [/^(MD8[1-8]|MD90)$/, { emoji: "🕰", nom: "McDonnell Douglas MD-80 / MD-90" }],
  [/^(B72[12]|B73[12])$/, { emoji: "🕰", nom: "Ancien Boeing 727 / 737" }],
  [/^(F28|F50|F70|F100)$/, { emoji: "🇳🇱", nom: "Fokker" }],
  [/^(B46[123]|RJ70|RJ85|RJ1H)$/, { emoji: "🇬🇧", nom: "BAe 146 / Avro RJ" }],
  [/^(C919|AJ27)$/, { emoji: "🇨🇳", nom: "Avion de ligne chinois (Comac)" }],
  [/^SU95$/, { emoji: "🇷🇺", nom: "Sukhoi Superjet" }],
  [/^(T134|T154|T204|IL18|IL62|IL96|YK40|YK42)$/, { emoji: "🇷🇺", nom: "Avion de ligne russe ou soviétique" }],
  [/^(AN2|AN12|AN26|AN30|AN32|AN72|AN74)$/, { emoji: "🦣", nom: "Antonov" }],
  // Hélicoptères lourds
  [/^(MI26|H47|S64)$/, { emoji: "🚁", nom: "Hélicoptère lourd (Mi-26, Chinook, Skycrane)" }],
  // Avions historiques
  [/^(CONI|DC4|DC6|DC7|B17|B25|CAT|HURI|T6|C160|S210|N262|L188)$/, { emoji: "🕰", nom: "Avion historique" }],
];

/**
 * Cet appareil mérite-t-il une place dans les « Appareils rares » des Stats ?
 * Les vols spéciaux d'abord, puis les appareils remarquables, les militaires,
 * et enfin ceux que la base ADS-B marque comme intéressants.
 */
export function appareilRemarquable(
  a: Pick<Avion, "type" | "indicatif"> & { plus?: { militaire?: boolean; interessant?: boolean } },
): VolSpecial | null {
  const special = volSpecial({ type: a.type, indicatif: a.indicatif });
  if (special) return special;
  const type = (a.type ?? "").toUpperCase();
  for (const [r, v] of REMARQUABLES) if (r.test(type)) return v;
  if (a.plus?.militaire) return { emoji: "🎖", nom: "Avion militaire" };
  if (a.plus?.interessant) return { emoji: "🔎", nom: "Appareil remarquable" };
  return null;
}
