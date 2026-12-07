// Réponses d'exemple (mode démo et tests) des sources en plus :
// METAR, escales Global Fishing Watch, départs de l'API SNCF, Planespotters, adsb.lol, Digitraffic.

export function metarExemple(icao = "LFML") {
  return [{
    icaoId: icao, name: "Marseille Arpt, PA, FR", obsTime: Math.floor(Date.now() / 1000) - 900,
    temp: 10, dewp: 8, wdir: 320, wspd: 14, wgst: 25, visib: "6+", altim: 1026.2,
    clouds: [{ cover: "BKN", base: 3300 }, { cover: "OVC", base: 13000 }], fltCat: "VFR",
    rawOb: `METAR ${icao} 061700Z 32014G25KT 9999 BKN033 OVC130 10/08 Q1026 NOSIG`,
  }];
}

export function escalesExemple() {
  const jour = 86_400_000, t = Date.now();
  return {
    entries: [
      { start: new Date(t - 20 * jour).toISOString(), end: new Date(t - 19 * jour).toISOString(), port_visit: { intermediateAnchorage: { name: "LE HAVRE", flag: "FRA" } } },
      { start: new Date(t - 5 * jour).toISOString(), end: new Date(t - 4 * jour).toISOString(), port_visit: { startAnchorage: { name: "PORTSMOUTH", flag: "GBR" } } },
      { start: "pas une date", port_visit: { intermediateAnchorage: { name: "IGNORÉ" } } },
    ],
  };
}

export function departsSncfExemple() {
  return {
    departures: [
      { display_informations: { commercial_mode: "TER", headsign: "886717", trip_short_name: "886717", direction: "Lyon Part Dieu (Lyon)" },
        stop_date_time: { base_departure_date_time: "20261206T184000", departure_date_time: "20261206T184500" } },
      { display_informations: { commercial_mode: "TGV INOUI", headsign: "6168", direction: "Paris Gare de Lyon (Paris)" },
        stop_date_time: { base_departure_date_time: "20260706T090000", departure_date_time: "20260706T090000" } },
    ],
    disruptions: [{ severity: { effect: "NO_SERVICE" }, impacted_objects: [{ pt_object: { name: "TGV INOUI 6168", embedded_type: "trip" } }] }],
  };
}

export function planespottersExemple() {
  return { photos: [{ id: "1", thumbnail: { src: "https://t.plnspttrs.net/a_t.jpg" }, thumbnail_large: { src: "https://t.plnspttrs.net/a_280.jpg" }, link: "https://www.planespotters.net/photo/1/x", photographer: "Jean Dupont" }] };
}

export function routesetExemple(plausible = true) {
  return [{
    callsign: "AFR651", airport_codes: "LFPG-FMEE", plausible,
    _airports: [
      { name: "Paris Charles de Gaulle", icao: "LFPG", iata: "CDG", location: "Paris", countryiso2: "FR", lat: 49.0, lon: 2.55 },
      { name: "Roland Garros", icao: "FMEE", iata: "RUN", location: "Saint-Denis", countryiso2: "RE", lat: -20.89, lon: 55.51 },
    ],
  }];
}

export function digitrafficExemple(t = Date.now()) {
  return {
    type: "FeatureCollection",
    features: [
      { mmsi: 276504000, geometry: { coordinates: [24.93, 60.16] }, properties: { mmsi: 276504000, sog: 0, cog: 102.4, heading: 103, timestampExternal: t } },
      { mmsi: 230055040, geometry: { coordinates: [25.03, 60.15] }, properties: { mmsi: 230055040, sog: 12, cog: 200, heading: 511, timestampExternal: t } },
      { mmsi: 230000001, geometry: { coordinates: [10, 50] }, properties: { mmsi: 230000001, sog: 1, timestampExternal: t } },
    ],
  };
}

/** Démo de la radio des tours : quelques aéroports « couverts par LiveATC ». */
export function stationsAtcExemple(): import("./liveatc.ts").StationAtc[] {
  return [
    { icao: "EHAM", nom: "Amsterdam Schiphol", latitude: 52.31, longitude: 4.76, pays: "NL" },
    { icao: "LSGG", nom: "Genève", latitude: 46.24, longitude: 6.11, pays: "CH" },
    { icao: "LSZH", nom: "Zurich", latitude: 47.46, longitude: 8.55, pays: "CH" },
    { icao: "KJFK", nom: "New York JFK", latitude: 40.64, longitude: -73.78, pays: "US" },
  ];
}
