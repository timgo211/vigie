// Tests du stockage (Upstash simulé, sans réseau). Lancer avec : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { boite, stockageDurable } from "./boite.ts";

test("boite Upstash : écrire, lire, lister, effacer (Redis simulé)", async () => {
  const redis = new Map<string, string>();
  const ensembles = new Map<string, Set<string>>();
  const ancien = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const [cmd, cle, val] = JSON.parse(String(init.body)) as string[];
    const e = ensembles.get(cle) ?? new Set<string>();
    let result: unknown = null;
    if (cmd === "SET") { redis.set(cle, val); result = "OK"; }
    if (cmd === "GET") result = redis.get(cle) ?? null;
    if (cmd === "DEL") { redis.delete(cle); result = 1; }
    if (cmd === "SADD") { e.add(val); ensembles.set(cle, e); result = 1; }
    if (cmd === "SREM") { e.delete(val); result = 1; }
    if (cmd === "SMEMBERS") result = [...e];
    return new Response(JSON.stringify({ result }), { status: 200 });
  }) as typeof fetch;
  process.env.UPSTASH_REDIS_REST_URL = "https://exemple.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN = "jeton";
  try {
    assert.equal(stockageDurable(), true);
    const b = boite("veilles");
    await b.ecrire("a", { x: 1 });
    await b.ecrire("b", { x: 2 });
    assert.deepEqual(await b.lire("a"), { x: 1 });
    assert.deepEqual((await b.noms()).sort(), ["a", "b"]);
    await b.effacer("a");
    assert.equal(await b.lire("a"), null);
    assert.deepEqual(await b.noms(), ["b"]);
  } finally {
    globalThis.fetch = ancien;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});

test("sans configuration : stockage en mémoire, non durable", async () => {
  assert.equal(stockageDurable(), false);
  const b = boite("essai");
  await b.ecrire("k", [1, 2]);
  assert.deepEqual(await b.lire("k"), [1, 2]);
});
