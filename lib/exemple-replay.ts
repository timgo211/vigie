// Replay d'exemple (mode démo) : deux avions et un bateau qui bougent sur 24 h.
import type { Instantane } from "./replay.ts";

export function replayExemple(lat: number, lon: number): Instantane[] {
  const liste: Instantane[] = [];
  const maintenant = Date.now();
  for (let i = 288; i >= 0; i--) {
    const f = (288 - i) / 288;
    liste.push({
      t: maintenant - i * 5 * 60_000,
      a: [["39c4a1", lat - 0.2 + 0.4 * f, lon - 0.3 + 0.6 * f, 55, "AFR1234", 12000], ["4ca7b5", lat + 0.15, lon + 0.3 - 0.6 * f, 270, "RYR88", 33000]],
      b: [[227000001, lat - 0.05 + 0.02 * f, lon + 0.1, 10, "SAINT ERWAN"]],
      tr: [],
    });
  }
  return liste;
}
