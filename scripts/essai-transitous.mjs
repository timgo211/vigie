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
await essai("Paris entier", 48.6, 1.9, 49.1, 2.8, 10, 180);
await essai("Paris entier", 48.6, 1.9, 49.1, 2.8, 10, 120);
await essai("Paris entier", 48.6, 1.9, 49.1, 2.8, 10, 60);
await essai("Paris entier", 48.6, 1.9, 49.1, 2.8, 6, 180);
await essai("Paris entier", 48.6, 1.9, 49.1, 2.8, 14, 180);
await essai("quart NE", 48.85, 2.35, 49.1, 2.8, 10, 180);
await essai("quart NE", 48.85, 2.35, 49.1, 2.8, 10, 90);
await essai("quart SO", 48.6, 1.9, 48.85, 2.35, 10, 90);
await essai("centre 0.1°", 48.8, 2.3, 48.9, 2.4, 10, 180);
await essai("centre 0.1°", 48.8, 2.3, 48.9, 2.4, 10, 90);
await essai("centre 0.1°", 48.8, 2.3, 48.9, 2.4, 13, 90);
await essai("Lyon", 45.6, 4.6, 45.9, 5.1, 10, 180);
console.log(`::notice title=Essai::${lignes.join(" | ")}`);
console.log(lignes.join("\n"));
