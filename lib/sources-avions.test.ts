// Les sources d'avions côté serveur et côté téléphone, avec un faux fetch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { noterSource, tableauSources, enPanne } from "./etat-sources.ts";

const vrai = globalThis.fetch;
type Faux = (url: string) => { status: number; json?: unknown; headers?: Record<string, string> };
function simuler(f: Faux, journal: string[]) {
  globalThis.fetch = (async (entree: string | URL) => {
    const url = String(entree);
    journal.push(url);
    const r = f(url);
    return new Response(JSON.stringify(r.json ?? {}), { status: r.status, headers: r.headers });
  }) as typeof fetch;
}

/** Une réponse avec un avion au point demandé (les réponses sont limitées à la zone). */
const acEn = (lat: number, lon: number) => ({ ac: [{ ...AC.ac[0], lat, lon }] });
const AC = { ac: [{ hex: "39856a", flight: "AFR12 ", lat: 48.9, lon: 2.4, alt_baro: 12000, gs: 300, track: 90 }] };

test("serveur : adsb.fi refuse (429) → adsb.lol prend le relais, puis cache", async () => {
  const { avionsAutourDe } = await import("./sources-avions.ts");
  const journal: string[] = [];
  simuler((u) => (u.includes("adsb.fi") ? { status: 429, headers: { "retry-after": "120" } } : { status: 200, json: AC }), journal);
  try {
    const r = await avionsAutourDe(48.85, 2.35, 50);
    assert.equal(r.ac?.length, 1);
    assert.ok(journal.some((u) => u.includes("adsb.fi")) && journal.some((u) => u.includes("adsb.lol")));
    // Deuxième demande identique : servie par le cache, aucun nouvel appel.
    const avant = journal.length;
    await avionsAutourDe(48.85, 2.35, 50);
    assert.equal(journal.length, avant);
  } finally { globalThis.fetch = vrai; }
});

test("serveur : adsb.fi en pause et adsb.lol en panne → OpenSky, converti en pieds/nœuds", async () => {
  const { avionsAutourDe } = await import("./sources-avions.ts");
  const journal: string[] = [];
  simuler((u) => (u.includes("opensky") ? { status: 200, json: { states: [["abc123", "EZY1 ", "UK", 0, 0, 3, 45, 1000, false, 100, 10, 0, null, 1000, "7000"]] }, headers: { "x-rate-limit-remaining": "300" } } : { status: 500 }), journal);
  try {
    const r = await avionsAutourDe(45, 3, 50);
    assert.equal(r.ac?.[0].hex, "abc123");
    assert.equal(r.ac?.[0].alt_baro, 3281);
    assert.ok(!journal.some((u) => u.includes("adsb.fi")), "adsb.fi est en pause : pas rappelé");
    assert.ok(journal.some((u) => u.includes("opensky-network.org/api/states/all?lamin=")));
  } finally { globalThis.fetch = vrai; }
});

test("serveur : OpenSky ne cherche pas par indicatif (on ne l'appelle pas)", async () => {
  const { avionsParIndicatif } = await import("./sources-avions.ts");
  const journal: string[] = [];
  simuler(() => ({ status: 500 }), journal);
  try {
    await assert.rejects(avionsParIndicatif("AFR999"));
    assert.ok(!journal.some((u) => u.includes("opensky")));
  } finally { globalThis.fetch = vrai; }
});

test("serveur : la carte bouge un peu → même réponse, limitée à la zone demandée", async () => {
  const { avionsAutourDe } = await import("./sources-avions.ts");
  const journal: string[] = [];
  const loin = { hex: "aaaaaa", lat: 30.7, lon: 30 }; // à 42 milles du centre
  const pres = { hex: "bbbbbb", lat: 30.05, lon: 30 };
  simuler(() => ({ status: 200, json: { ac: [loin, pres] } }), journal);
  try {
    assert.deepEqual((await avionsAutourDe(30, 30, 10)).ac?.map((x) => x.hex), ["bbbbbb"]);
    const avant = journal.length;
    assert.equal((await avionsAutourDe(30.1, 30.1, 10)).ac?.length, 1);
    assert.equal(journal.length, avant, "zone déjà couverte : aucun nouvel appel");
    await avionsAutourDe(32, 30, 10);
    assert.equal(journal.length, avant + 1, "zone lointaine : nouvel appel");
  } finally { globalThis.fetch = vrai; }
});

test("site web : toujours par le serveur (les services bloquent les navigateurs)", async () => {
  const { chargerAvions } = await import("./avions-direct.ts");
  const journal: string[] = [];
  simuler(() => ({ status: 200, json: { avions: [] } }), journal);
  try {
    assert.equal((await chargerAvions(48.85, 2.35, 40)).source, "serveur");
    assert.deepEqual(journal, ["/api/aircraft?lat=48.85&lon=2.35&dist=40"]);
  } finally { globalThis.fetch = vrai; }
});

test("appli Android : adsb.fi, puis adsb.lol en secours, puis le serveur ; un appel par seconde", async () => {
  const { chargerAvions } = await import("./avions-direct.ts");
  const serveur: string[] = [], natif: string[] = [];
  simuler(() => ({ status: 200, json: { avions: [] } }), serveur);
  let statut = (_url: string) => 200;
  const lire = async (url: string) => { natif.push(url); return { status: statut(url), data: AC }; };
  try {
    const a = await chargerAvions(48.85, 2.35, 40, lire);
    assert.equal(a.source, "direct");
    assert.equal(a.avions[0].indicatif, "AFR12");
    const debut = Date.now();
    await chargerAvions(48.85, 2.35, 40, lire);
    assert.ok(Date.now() - debut >= 900, "attend son tour");
    // adsb.fi refuse : adsb.lol répond, et adsb.fi n'est plus rappelé tout de suite.
    statut = (u) => (u.includes("adsb.fi") ? 429 : 200);
    assert.equal((await chargerAvions(48.85, 2.35, 40, lire)).source, "direct");
    assert.ok(natif[natif.length - 1].includes("adsb.lol"));
    const avant = natif.filter((u) => u.includes("adsb.fi")).length;
    // adsb.lol refuse aussi : on passe par le serveur.
    statut = () => 429;
    assert.equal((await chargerAvions(48.85, 2.35, 40, lire)).source, "serveur");
    assert.equal(natif.filter((u) => u.includes("adsb.fi")).length, avant);
    assert.equal(serveur.length, 1);
  } finally { globalThis.fetch = vrai; }
});

test("voyant de panne : panne puis réussite", () => {
  const etat = (t: number) => tableauSources(t).find((s) => s.id === "metar")!;
  noterSource("metar", false, "délai dépassé", 1000);
  // Un seul échec : passager, pas de voyant (mais le détail le dit).
  assert.equal(etat(1500).etat, "inconnu");
  assert.match(etat(1500).detail ?? "", /délai dépassé/);
  noterSource("metar", false, "délai dépassé", 1200);
  assert.equal(etat(1500).etat, "panne");
  // Plus de 30 min sans nouvel essai : la panne n'est plus comptée.
  assert.notEqual(etat(1200 + 31 * 60_000).etat, "panne");
  noterSource("metar", true, "", 2000);
  const l = etat(2500);
  assert.equal(l.etat, "ok");
  assert.equal(l.detail, null);
  noterSource("metar", false, "délai dépassé", 3000);
  assert.equal(etat(3500).etat, "ok", "un échec après une réussite : toujours OK");
  assert.equal(enPanne({ ok: 2000, panne: { date: 1000, detail: "" } }), false);
  assert.equal(tableauSources().find((s) => s.id === "webcams")?.etat, "inconnu");
});

test("serveur : deux demandes identiques en même temps → un seul appel", async () => {
  const { avionsAutourDe } = await import("./sources-avions.ts");
  const journal: string[] = [];
  simuler(() => ({ status: 200, json: acEn(10, 10) }), journal);
  try {
    const [a, b] = await Promise.all([avionsAutourDe(10, 10, 50), avionsAutourDe(10, 10, 50)]);
    assert.equal(a.ac?.length, 1);
    assert.equal(b.ac?.length, 1);
    assert.equal(journal.filter((u) => u.includes("/lat/10.0/lon/10.0/")).length, 1);
  } finally { globalThis.fetch = vrai; }
});

test("serveur : toutes les sources en panne → la dernière bonne réponse est resservie (vieille)", async (t) => {
  const { avionsAutourDe } = await import("./sources-avions.ts");
  const journal: string[] = [];
  simuler(() => ({ status: 200, json: acEn(20, 20) }), journal);
  const debut = Date.now();
  try {
    assert.equal((await avionsAutourDe(20, 20, 50)).ac?.length, 1);
    // 20 s plus tard (cache de 8 s expiré), plus personne ne répond.
    t.mock.timers.enable({ apis: ["Date"], now: debut + 20_000 });
    simuler(() => ({ status: 503 }), journal);
    const r = await avionsAutourDe(20, 20, 50);
    assert.equal(r.vieille, true);
    assert.equal(r.ac?.[0].hex, "39856a");
    // 2 minutes plus tard : trop vieux, on signale la panne.
    t.mock.timers.setTime(debut + 120_000);
    await assert.rejects(avionsAutourDe(20, 20, 50));
  } finally { globalThis.fetch = vrai; t.mock.timers.reset(); }
});
