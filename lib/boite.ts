// Côté serveur : un petit stockage clé → valeur JSON, pour les veilles.
//
// - Sur Render (ou ailleurs) : Upstash Redis, gratuit, appelé en HTTPS
//   (variables UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN).
// - Sur Netlify : Netlify Blobs (rien à configurer).
// - Sinon (développement) : en mémoire, perdu au redémarrage.

export type Boite = {
  lire<T>(nom: string): Promise<T | null>;
  ecrire(nom: string, valeur: unknown): Promise<void>;
  effacer(nom: string): Promise<void>;
  noms(): Promise<string[]>;
};

/** Upstash Redis via son API REST : une commande Redis = un tableau JSON. */
function boiteUpstash(url: string, jeton: string, groupe: string): Boite {
  const ensemble = `${groupe}:noms`;
  const cle = (nom: string) => `${groupe}:${nom}`;
  async function commande(...args: string[]): Promise<unknown> {
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    const json = (await r.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!r.ok || json.error) throw new Error(`Upstash : ${json.error ?? r.status}`);
    return json.result;
  }
  return {
    async lire<T>(nom: string) {
      const texte = await commande("GET", cle(nom));
      return typeof texte === "string" ? (JSON.parse(texte) as T) : null;
    },
    async ecrire(nom, valeur) {
      await commande("SET", cle(nom), JSON.stringify(valeur));
      await commande("SADD", ensemble, nom);
    },
    async effacer(nom) {
      await commande("DEL", cle(nom));
      await commande("SREM", ensemble, nom);
    },
    async noms() {
      const liste = await commande("SMEMBERS", ensemble);
      return Array.isArray(liste) ? liste.filter((x): x is string => typeof x === "string") : [];
    },
  };
}

/** Netlify Blobs (seulement sur Netlify). */
function boiteNetlify(groupe: string): Boite {
  const store = async () => (await import("@netlify/blobs")).getStore({ name: groupe, consistency: "strong" });
  return {
    async lire<T>(nom: string) { return (await (await store()).get(nom, { type: "json" })) as T | null; },
    async ecrire(nom, valeur) { await (await store()).setJSON(nom, valeur); },
    async effacer(nom) { await (await store()).delete(nom); },
    async noms() { return (await (await store()).list()).blobs.map((b) => b.key); },
  };
}

const memoire = new Map<string, Map<string, string>>();
function boiteMemoire(groupe: string): Boite {
  if (!memoire.has(groupe)) memoire.set(groupe, new Map());
  const m = memoire.get(groupe)!;
  return {
    async lire<T>(nom: string) { const t = m.get(nom); return t === undefined ? null : (JSON.parse(t) as T); },
    async ecrire(nom, valeur) { m.set(nom, JSON.stringify(valeur)); },
    async effacer(nom) { m.delete(nom); },
    async noms() { return [...m.keys()]; },
  };
}

/** Le stockage disponible ici, pour un groupe de valeurs (ex. "veilles"). */
export function boite(groupe: string): Boite {
  const url = process.env.UPSTASH_REDIS_REST_URL, jeton = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && jeton) return boiteUpstash(url, jeton, groupe);
  if (process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT) return boiteNetlify(groupe);
  return boiteMemoire(groupe);
}

/** Un stockage durable est-il configuré ? (en mémoire = non) */
export function stockageDurable(): boolean {
  return Boolean((process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) || process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT);
}
