// Pavillon d'un bateau d'après son numéro MMSI : les 3 premiers chiffres (le « MID »)
// désignent le pays qui a attribué le numéro (UIT). Ce fichier ne contient que les calculs.

/** MID → code pays à 2 lettres (les principaux pavillons ; les autres restent inconnus). */
const PAYS_PAR_MID: Record<number, string> = {};
const plage = (debut: number, fin: number, pays: string) => { for (let m = debut; m <= fin; m++) PAYS_PAR_MID[m] = pays; };
for (const [mid, pays] of Object.entries({
  201: "AL", 202: "AD", 203: "AT", 204: "PT", 205: "BE", 206: "BY", 207: "BG", 208: "VA", 209: "CY", 210: "CY", 211: "DE",
  212: "CY", 213: "GE", 214: "MD", 215: "MT", 216: "AM", 218: "DE", 219: "DK", 220: "DK", 224: "ES", 225: "ES", 226: "FR",
  227: "FR", 228: "FR", 229: "MT", 230: "FI", 231: "FO", 232: "GB", 233: "GB", 234: "GB", 235: "GB", 236: "GI", 237: "GR",
  238: "HR", 239: "GR", 240: "GR", 241: "GR", 242: "MA", 243: "HU", 244: "NL", 245: "NL", 246: "NL", 247: "IT", 248: "MT",
  249: "MT", 250: "IE", 251: "IS", 252: "LI", 253: "LU", 254: "MC", 255: "PT", 256: "MT", 257: "NO", 258: "NO", 259: "NO",
  261: "PL", 262: "ME", 263: "PT", 264: "RO", 265: "SE", 266: "SE", 267: "SK", 268: "SM", 269: "CH", 270: "CZ", 271: "TR",
  272: "UA", 273: "RU", 274: "MK", 275: "LV", 276: "EE", 277: "LT", 278: "SI", 279: "RS",
  303: "US", 304: "AG", 305: "AG", 306: "CW", 308: "BS", 309: "BS", 310: "BM", 311: "BS", 312: "BZ", 314: "BB", 316: "CA",
  319: "KY", 338: "US", 339: "JM", 341: "KN", 345: "MX", 374: "PA", 378: "VG",
  412: "CN", 413: "CN", 414: "CN", 416: "TW", 419: "IN", 422: "IR", 428: "IL", 431: "JP", 432: "JP", 440: "KR", 441: "KR",
  477: "HK", 503: "AU", 512: "NZ", 525: "ID", 533: "MY", 538: "MH", 548: "PH", 567: "TH", 574: "VN", 577: "VU",
  601: "ZA", 622: "EG", 636: "LR", 637: "LR",
})) PAYS_PAR_MID[Number(mid)] = pays;
plage(351, 357, "PA"); plage(366, 369, "US"); plage(370, 373, "PA"); plage(375, 377, "VC"); plage(563, 566, "SG");

/** Code pays (« FR ») du pavillon d'après le MMSI, ou null (inconnu, balise ou station côtière). */
export function pavillonDuMmsi(mmsi: number): string | null {
  const texte = String(mmsi);
  if (texte.length !== 9 || !/^[2-7]/.test(texte)) return null;
  return PAYS_PAR_MID[Number(texte.slice(0, 3))] ?? null;
}

/** « FR » → « 🇫🇷 France » (nom en français ; le code seul si le navigateur ne le connaît pas). */
export function nomPavillon(code: string): string {
  const emoji = /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "";
  let nom = code;
  try { nom = new Intl.DisplayNames(["fr"], { type: "region" }).of(code) ?? code; } catch { /* navigateur ancien */ }
  return `${emoji} ${nom}`.trim();
}
