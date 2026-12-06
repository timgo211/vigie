// Radio de la tour de contrôle : Vigie donne seulement un LIEN vers LiveATC.net
// (pas de rediffusion ni de relais du son : ce n'est pas permis par LiveATC).

/** La page de recherche officielle de LiveATC pour un aéroport (code OACI, ex. LFPG). */
export function adresseLiveAtc(icao: string): string {
  return `https://www.liveatc.net/search/?icao=${encodeURIComponent(icao.trim().toUpperCase())}`;
}
