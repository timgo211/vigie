// Transitous côté serveur, avec un faux fetch : zone trop chargée, panne, appels partagés.
import { test } from "node:test";
import assert from "node:assert/strict";
import { segmentsDansZone } from "./sources-trains-monde.ts";

const vrai = globalThis.fetch;
function simuler(f: (url: URL) => { status: number; json?: unknown }, journal: URL[]) {
  globalThis.fetch = (async (entree: string | URL) => {
    const url = new URL(String(entree));
    journal.push(url);
    const r = f(url);
    return new Response(JSON.stringify(r.json ?? {}), { status: r.status });
  }) as typeof fetch;
}
/** Un tronçon au format Transitous (tracé encodé : 2 points). */
// Heure fixe : le même train renvoyé par deux quarts a exactement les mêmes horaires.
const MAINTENANT = Date.now();
function troncon(id: string) {
  const maintenant = MAINTENANT;
  return { mode: "HIGHSPEED_RAIL", trips: [{ tripId: id, displayName: id }], polyline: "_p~iF~ps|U_ulLnnqC",
    departure: new Date(maintenant - 60_000).toISOString(), arrival: new Date(maintenant + 60_000).toISOString(), from: { name: "A" }, to: { name: "B" } };
}

test("Transitous : zone trop chargée (422) → coupée en 4 quarts, trains fusionnés sans doublon", async () => {
  const journal: URL[] = [];
  simuler((u) => {
    const [latMin] = u.searchParams.get("min")!.split(",").map(Number);
    const [latMax] = u.searchParams.get("max")!.split(",").map(Number);
    if (latMax - latMin > 0.3) return { status: 422, json: { error: "too many trips" } };
    return { status: 200, json: [troncon("TGV-1"), troncon(`TER-${latMin}`)] };
  }, journal);
  try {
    const s = await segmentsDansZone({ latMin: 48.6, latMax: 49.1, lonMin: 1.9, lonMax: 2.8 }, 10);
    assert.equal(journal.length, 5, "1 refus + 4 quarts");
    assert.equal(s.filter((x) => x.id === "TGV-1").length, 1, "le TGV vu dans les 4 quarts n'est gardé qu'une fois");
    assert.equal(s.length, 3);
  } finally { globalThis.fetch = vrai; }
});

test("Transitous : un quart encore trop chargé → redemandé sur un créneau plus court (1 min 30)", async () => {
  const journal: URL[] = [];
  const creneau = (u: URL) => Date.parse(u.searchParams.get("endTime")!) - Date.parse(u.searchParams.get("startTime")!);
  simuler((u) => (creneau(u) > 100_000 ? { status: 422 } : { status: 200, json: [troncon("IC-" + u.searchParams.get("min"))] }), journal);
  try {
    const s = await segmentsDansZone({ latMin: 45.6, latMax: 46.1, lonMin: 4.6, lonMax: 5.2 }, 10);
    assert.equal(s.length, 4);
    assert.equal(journal.filter((u) => creneau(u) === 90_000).length, 4);
    assert.ok(journal.every((u) => u.searchParams.get("zoom") === "8"), "zoom 10 → Transitous au zoom 8 (trains sans les bus)");
  } finally { globalThis.fetch = vrai; }
});

test("Transitous : panne → les tronçons gardés servent encore ; deux demandes simultanées = un appel", async (t) => {
  const journal: URL[] = [];
  simuler(() => ({ status: 200, json: [troncon("RE-1")] }), journal);
  const debut = Date.now();
  try {
    const zone = { latMin: 43.1, latMax: 43.3, lonMin: 5.1, lonMax: 5.3 };
    const [a, b] = await Promise.all([segmentsDansZone(zone, 9), segmentsDansZone(zone, 9)]);
    assert.equal(journal.length, 1);
    assert.equal(a.length, 1); assert.equal(b.length, 1);
    t.mock.timers.enable({ apis: ["Date"], now: debut + 75_000 }); // cache d'1 min expiré, panne de moins d'1 min 30
    simuler(() => ({ status: 503 }), journal);
    assert.equal((await segmentsDansZone(zone, 9)).length, 1);
    t.mock.timers.setTime(debut + 5 * 60_000); // trop vieux : la panne remonte
    await assert.rejects(segmentsDansZone(zone, 9));
  } finally { globalThis.fetch = vrai; t.mock.timers.reset(); }
});

test("Transitous : sans bus affichés (zoom < 11), demandé au zoom 8 ; avec les bus, au vrai zoom", async () => {
  const journal: URL[] = [];
  simuler(() => ({ status: 200, json: [troncon("TER-1")] }), journal);
  try {
    await segmentsDansZone({ latMin: 44.1, latMax: 44.3, lonMin: 1.1, lonMax: 1.3 }, 10);
    await segmentsDansZone({ latMin: 44.1, latMax: 44.3, lonMin: 1.1, lonMax: 1.3 }, 9); // même demande : en cache
    await segmentsDansZone({ latMin: 44.1, latMax: 44.2, lonMin: 1.1, lonMax: 1.2 }, 12);
    await segmentsDansZone({ latMin: 44.1, latMax: 44.3, lonMin: 1.1, lonMax: 1.3 }, 6);
    assert.deepEqual(journal.map((u) => u.searchParams.get("zoom")), ["8", "12", "6"]);
  } finally { globalThis.fetch = vrai; }
});
