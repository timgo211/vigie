// Sécurité des adresses du serveur qui reçoivent des données (veille, Android, replay).
//
// - Limite de requêtes par adresse IP (en mémoire : suffit pour un seul serveur Render).
// - Taille maximale des corps de requête (pas de JSON géant).
// - Abonnements push : seulement vers les vrais services de notification
//   (Google, Mozilla, Apple, Microsoft), avec des clés de la bonne forme. Sans
//   ça, n'importe qui pourrait faire envoyer par Vigie des requêtes vers
//   n'importe quelle adresse.

/** Compteurs : clé → heures des dernières requêtes (ms). */
const compteurs = new Map<string, number[]>();

/**
 * Vrai si la requête est acceptée (moins de `max` requêtes dans la fenêtre).
 * `maintenant` est un paramètre pour les tests.
 */
export function autoriser(cle: string, max: number, fenetreMs: number, maintenant = Date.now()): boolean {
  const liste = (compteurs.get(cle) ?? []).filter((t) => maintenant - t < fenetreMs);
  const ok = liste.length < max;
  if (ok) liste.push(maintenant);
  compteurs.set(cle, liste);
  // Ménage de temps en temps (pas de fuite de mémoire).
  if (compteurs.size > 5000) {
    for (const [k, v] of compteurs) if (!v.some((t) => maintenant - t < fenetreMs)) compteurs.delete(k);
  }
  return ok;
}

/** L'adresse IP du visiteur (Render la met en tête de x-forwarded-for). */
export function ipDe(requete: Request): string {
  const transmis = requete.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return transmis || requete.headers.get("x-real-ip") || "inconnue";
}

/** Réponse « trop de demandes ». */
export function tropDeDemandes(secondes = 60): Response {
  return Response.json({ erreur: "Trop de demandes, réessaie dans un moment." }, { status: 429, headers: { "Retry-After": String(secondes) } });
}

/** Limite par IP pour une adresse donnée : null si OK, sinon la réponse 429. */
export function limiter(requete: Request, nom: string, max: number, fenetreMs: number): Response | null {
  return autoriser(`${nom}:${ipDe(requete)}`, max, fenetreMs) ? null : tropDeDemandes(Math.ceil(fenetreMs / 1000));
}

/** Lit un corps JSON de taille raisonnable (null si trop gros ou invalide). */
export async function lireJson(requete: Request, maxOctets = 32_000): Promise<unknown> {
  const longueur = Number(requete.headers.get("content-length") ?? 0);
  if (longueur > maxOctets) return null;
  const texte = await requete.text().catch(() => "");
  if (!texte || texte.length > maxOctets) return null;
  try { return JSON.parse(texte); } catch { return null; }
}

/** Les services de notification connus (les navigateurs n'en utilisent pas d'autres). */
const SERVICES_PUSH = [
  /^fcm\.googleapis\.com$/,               // Chrome, Samsung Internet, Edge Android
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*push\.apple\.com$/,    // Safari
  /^([a-z0-9-]+\.)*notify\.windows\.com$/, // Edge Windows
];

/** L'adresse d'abonnement est-elle bien celle d'un service de notification ? */
export function endpointPushValide(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && SERVICES_PUSH.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

/** Les clés d'un abonnement : base64url, p256dh = 65 octets (87 caractères), auth = 16 octets (22). */
export function clesPushValides(keys: unknown): keys is { p256dh: string; auth: string } {
  const k = keys as { p256dh?: unknown; auth?: unknown } | null;
  const b64 = /^[A-Za-z0-9_-]+={0,2}$/;
  return !!k && typeof k.p256dh === "string" && typeof k.auth === "string"
    && b64.test(k.p256dh) && b64.test(k.auth)
    && k.p256dh.replace(/=+$/, "").length === 87 && k.auth.replace(/=+$/, "").length === 22;
}
