// Données d'exemple (mode démo et tests) pour la vue Espace.

/** Éléments orbitaux au format OMM de CelesTrak, avec une époque proche de maintenant. */
export function satellitesExemple(maintenant = Date.now()) {
  const epoque = new Date(maintenant - 6 * 3_600_000).toISOString().replace("Z", "");
  const base = { EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: "U", ELEMENT_SET_NO: 999, REV_AT_EPOCH: 50000, MEAN_MOTION_DOT: 0.0001, MEAN_MOTION_DDOT: 0, EPOCH: epoque };
  return [
    { ...base, OBJECT_NAME: "ISS (ZARYA)", OBJECT_ID: "1998-067A", NORAD_CAT_ID: 25544, OWNER: "ISS", OBJECT_TYPE: "PAY", LAUNCH_DATE: "1998-11-20", LAUNCH_SITE: "TYMSC", MEAN_MOTION: 15.5, ECCENTRICITY: 0.0005, INCLINATION: 51.64, RA_OF_ASC_NODE: 200, ARG_OF_PERICENTER: 100, MEAN_ANOMALY: 260, BSTAR: 0.0002 },
    { ...base, OBJECT_NAME: "CSS (TIANHE)", OBJECT_ID: "2021-035A", NORAD_CAT_ID: 48274, OWNER: "PRC", OBJECT_TYPE: "PAY", LAUNCH_DATE: "2021-04-29", LAUNCH_SITE: "WSC", MEAN_MOTION: 15.6, ECCENTRICITY: 0.0004, INCLINATION: 41.47, RA_OF_ASC_NODE: 80, ARG_OF_PERICENTER: 30, MEAN_ANOMALY: 10, BSTAR: 0.0002 },
    { ...base, OBJECT_NAME: "HUBBLE", OBJECT_ID: "1990-037B", NORAD_CAT_ID: 20580, OWNER: "US", OBJECT_TYPE: "PAY", LAUNCH_DATE: "1990-04-24", LAUNCH_SITE: "AFETR", MEAN_MOTION: 15.2, ECCENTRICITY: 0.0002, INCLINATION: 28.47, RA_OF_ASC_NODE: 300, ARG_OF_PERICENTER: 60, MEAN_ANOMALY: 120, BSTAR: 0.00001 },
    { ...base, OBJECT_NAME: "GPS BIIF-1", OBJECT_ID: "2010-022A", NORAD_CAT_ID: 36585, OWNER: "US", OBJECT_TYPE: "PAY", LAUNCH_DATE: "2010-05-28", LAUNCH_SITE: "AFETR", MEAN_MOTION: 2.0056, ECCENTRICITY: 0.01, INCLINATION: 55, RA_OF_ASC_NODE: 150, ARG_OF_PERICENTER: 40, MEAN_ANOMALY: 200, BSTAR: 0 },
  ];
}

export function lancementsExemple(maintenant = Date.now()) {
  return {
    results: [
      { id: "a", name: "Falcon 9 Block 5 | Starlink Group 12-3", net: new Date(maintenant + 5 * 3_600_000).toISOString(),
        status: { abbrev: "Go", name: "Go for Launch" }, launch_service_provider: { name: "SpaceX", type: "Commercial" },
        rocket: { configuration: { full_name: "Falcon 9 Block 5" } },
        pad: { name: "Space Launch Complex 40", latitude: "28.5618", longitude: "-80.5773", location: { name: "Cape Canaveral, FL, USA" }, country: { name: "United States of America" } },
        mission: { name: "Starlink Group 12-3", description: "Lot de satellites Starlink.", type: "Communications", orbit: { name: "Low Earth Orbit", abbrev: "LEO" } } },
      { id: "b", name: "Ariane 6 | Galileo L14", net: new Date(maintenant + 3 * 86_400_000).toISOString(),
        status: { abbrev: "TBC" }, launch_service_provider: { name: "Arianespace", type: "Commercial" },
        rocket: { configuration: { full_name: "Ariane 62" } },
        pad: { name: "ELA-4", latitude: 5.26, longitude: -52.79, location: { name: "Kourou, Guyane française" }, country: { name: "French Guiana" } },
        mission: { name: "Galileo L14", type: "Navigation", orbit: { abbrev: "MEO" } } },
      { id: "c", name: "Long March 2F | Shenzhou-23", net: new Date(maintenant - 4 * 60_000).toISOString(),
        status: { abbrev: "In Flight", name: "Launch in Flight" }, launch_service_provider: { name: "CASC", type: "Government" },
        rocket: { configuration: { full_name: "Long March 2F/G" } },
        pad: { name: "LC-43/91", latitude: 40.96, longitude: 100.29, location: { name: "Jiuquan, Chine" }, country: { name: "China" } } },
      { id: "x", name: "sans date", net: "bientôt" },
    ],
  };
}
