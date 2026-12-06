// "Heure calme" : pas d'alertes pendant une plage horaire (la nuit, par exemple).

/** Début et fin en minutes depuis minuit (ex. 22 h = 1320), et fuseau horaire du téléphone. */
export type HeureCalme = { debut: number; fin: number; fuseau: string };

/** Heure locale (minutes depuis minuit) à la date donnée, dans le fuseau donné. */
export function minutesLocales(date: Date, fuseau: string): number {
  try {
    const parties = new Intl.DateTimeFormat("fr-FR", { timeZone: fuseau, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
    const h = Number(parties.find((p) => p.type === "hour")?.value);
    const m = Number(parties.find((p) => p.type === "minute")?.value);
    if (Number.isFinite(h) && Number.isFinite(m)) return h * 60 + m;
  } catch {
    // Fuseau inconnu : on prend l'heure du serveur.
  }
  return date.getHours() * 60 + date.getMinutes();
}

/** Vrai si on est dans la plage calme (qui peut passer minuit : 22:00 → 07:00). */
export function dansHeureCalme(calme: HeureCalme | null | undefined, date = new Date()): boolean {
  if (!calme || calme.debut === calme.fin) return false;
  const m = minutesLocales(date, calme.fuseau);
  return calme.debut < calme.fin ? m >= calme.debut && m < calme.fin : m >= calme.debut || m < calme.fin;
}

/** Vérifie une heure calme venue du téléphone (null si absente ou invalide). */
export function lireCalme(brut: unknown): HeureCalme | null {
  if (!brut || typeof brut !== "object") return null;
  const r = brut as Record<string, unknown>;
  const ok = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < 1440;
  if (!ok(r.debut) || !ok(r.fin)) return null;
  const fuseau = typeof r.fuseau === "string" && /^[A-Za-z_+\-/0-9]{1,40}$/.test(r.fuseau) ? r.fuseau : "Europe/Paris";
  return { debut: r.debut as number, fin: r.fin as number, fuseau };
}

/** "22:00" → 1320 */
export function versMinutes(texte: string): number {
  const [h, m] = texte.split(":").map(Number);
  return ((h || 0) * 60 + (m || 0)) % 1440;
}

/** 1320 → "22:00" */
export function versTexte(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
