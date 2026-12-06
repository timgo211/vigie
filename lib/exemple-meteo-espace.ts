// Données d'exemple pour la météo de l'espace (mode démo, sans réseau).
export function kpExemple() {
  const t = new Date(Date.now() - 60_000).toISOString().slice(0, 19);
  return [{ time_tag: t, kp_index: 4, estimated_kp: 4.33, kp: "4P" }];
}
export function prevuExemple() {
  const t = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString().slice(0, 13) + ":00:00";
  return [{ time_tag: t(0), kp: 4.33, observed: "estimated" }, { time_tag: t(6), kp: 5.67, observed: "predicted" }];
}
export function auroresExemple() {
  const coordinates: number[][] = [];
  for (let lon = 0; lon < 360; lon += 2) for (const lat of [62, 64, 66, 68, -64, -66]) coordinates.push([lon, lat, 20 + ((lon * 7) % 60)]);
  return { "Forecast Time": new Date().toISOString(), coordinates };
}
