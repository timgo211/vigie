// Essai ponctuel : limites de Transitous autour de Paris.
const UA = { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)" };
const lignes = [];
async function essai(nom, latMin, lonMin, latMax, lonMax, zoom, fen) {
  const t = Date.now();
  const u = `https://api.transitous.org/api/v6/map/trips?zoom=${zoom}&precision=5&min=${latMin},${lonMin}&max=${latMax},${lonMax}&startTime=${new Date(t).toISOString()}&endTime=${new Date(t + fen * 1000).toISOString()}`;
  try {
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) });
    const b = await r.text();
    let n = "";
    try { const j = JSON.parse(b); n = Array.isArray(j) ? `${j.length} seg, urbains ${j.filter(s => !/RAIL|TRAIN|SUBURBAN|REGIONAL|HIGHSPEED|LONG|NIGHT/.test(s.mode)).length}, modes ${[...new Set(j.map(s => s.mode))].join("/")}` : b.slice(0, 60); } catch { n = b.slice(0, 60); }
    lignes.push(`${nom} z${zoom} ${fen}s : ${r.status} ${Date.now() - t} ms ${Math.round(b.length / 1024)} Ko ${n}`);
  } catch (e) { lignes.push(`${nom} z${zoom} ${fen}s : ${e.message} ${Date.now() - t} ms`); }
}
for (const z of [7, 8, 9]) await essai("Paris entier", 48.6, 1.9, 49.1, 2.8, z, 180);
await essai("France", 42, -5, 51, 8, 8, 180);
const t0 = Date.now();
await Promise.all([[48.6, 1.9, 48.85, 2.35], [48.6, 2.35, 48.85, 2.8], [48.85, 1.9, 49.1, 2.35], [48.85, 2.35, 49.1, 2.8]].map(([a, b, c, d], i) => essai("quart parallèle " + i, a, b, c, d, 10, 180)));
lignes.push("4 quarts en parallèle : " + (Date.now() - t0) + " ms");
console.log(`::notice title=Essai::${lignes.join(" | ")}`);
console.log(lignes.join("\n"));
