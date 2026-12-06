// Route serveur : /api/satellites?groupe=stations (ou visual, gnss, weather…)
// Les éléments orbitaux des satellites, au format JSON.
//
// Source principale : la branche « donnees-espace » du dépôt, remplie toutes les
// 6 heures par GitHub Actions depuis CelesTrak (orbites + pays du catalogue SATCAT).
// CelesTrak refuse parfois les serveurs d'hébergement : Render n'a donc pas à
// l'appeler. En secours seulement, on interroge CelesTrak directement.
//
// Règles de CelesTrak (celestrak.org/usage-policy.php) :
//  - ne pas retélécharger le même groupe plus d'une fois toutes les 2 heures ;
//  - s'arrêter dès qu'il répond autre chose que 200 (sinon il bloque l'adresse).
// Donc : chaque groupe est gardé 6 heures (en mémoire ET dans le stockage, pour
// survivre aux redémarrages de Render), et après un échec on ne réessaie pas
// avant 2 heures. Le calcul des positions se fait dans le téléphone.
import { NextResponse } from "next/server";
import { boite } from "@/lib/boite.ts";

export const dynamic = "force-dynamic";

/** Groupes proposés : stations habitées, 100 plus brillants, GPS/Galileo… */
const GROUPES: Record<string, string> = {
  stations: "stations", visual: "visual", gnss: "gnss", weather: "weather", science: "science", resource: "resource", geo: "geo",
};
/** Fichiers préparés par GitHub Actions (dépôt public). */
const DONNEES = process.env.DONNEES_ESPACE_URL ?? "https://raw.githubusercontent.com/timgo211/vigie/donnees-espace";
/** On relit la branche au plus une fois par heure. */
const RELIRE_MS = 3_600_000;
const CACHE_MS = 6 * 3_600_000;
const PAUSE_APRES_ECHEC_MS = 2 * 3_600_000;

type Etat = { date: number; elements: unknown[]; echec?: { date: number; detail: string } };
const memoire = new Map<string, Etat>();
const stockage = boite("espace");

async function lireEtat(groupe: string): Promise<Etat | null> {
  const enMemoire = memoire.get(groupe);
  if (enMemoire) return enMemoire;
  const stocke = await stockage.lire<Etat>(`satellites-${groupe}`).catch(() => null);
  if (stocke) memoire.set(groupe, stocke);
  return stocke;
}

async function garderEtat(groupe: string, etat: Etat) {
  memoire.set(groupe, etat);
  await stockage.ecrire(`satellites-${groupe}`, etat).catch(() => {});
}

export async function GET(requete: Request) {
  const groupe = new URL(requete.url).searchParams.get("groupe") ?? "stations";
  if (!GROUPES[groupe]) return NextResponse.json({ erreur: "Groupe inconnu." }, { status: 400 });
  if (process.env.ADSB_DEMO === "1") {
    const { satellitesExemple } = await import("@/lib/exemple-espace.ts");
    return NextResponse.json({ elements: groupe === "stations" ? satellitesExemple().slice(0, 3) : groupe === "gnss" ? satellitesExemple().slice(3) : [] });
  }
  const etat = await lireEtat(groupe);
  const reponse = (e: Etat) => NextResponse.json({ elements: e.elements, date: e.date });
  if (etat && etat.elements.length > 0 && Date.now() - etat.date < RELIRE_MS) return reponse(etat);
  // 1) Les fichiers du dépôt (préparés par GitHub Actions).
  try {
    const r = await fetch(`${DONNEES}/satellites-${groupe}.json`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!r.ok) throw new Error(`dépôt : ${r.status}`);
    const elements = await r.json();
    if (!Array.isArray(elements) || elements.length === 0) throw new Error("dépôt : fichier vide");
    const nouveau: Etat = { date: Date.now(), elements };
    await garderEtat(groupe, nouveau);
    return reponse(nouveau);
  } catch (e) {
    console.warn("Satellites (dépôt) :", e instanceof Error ? e.message : e);
  }
  // 2) Secours : CelesTrak directement.
  if (etat && etat.elements.length > 0 && Date.now() - etat.date < CACHE_MS) return reponse(etat);
  // Échec récent : on ne redemande pas à CelesTrak avant 2 heures.
  if (etat?.echec && Date.now() - etat.echec.date < PAUSE_APRES_ECHEC_MS) {
    if (etat.elements.length > 0) return reponse(etat);
    return NextResponse.json({ erreur: "Satellites indisponibles pour l'instant.", detail: etat.echec.detail }, { status: 503 });
  }
  try {
    const r = await fetch(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${GROUPES[groupe]}&FORMAT=json`, {
      signal: AbortSignal.timeout(20_000), cache: "no-store",
      headers: { "User-Agent": "Vigie/1.0 (+https://github.com/timgo211/vigie)", "Accept-Encoding": "gzip, br" },
    });
    if (!r.ok) throw new Error(`CelesTrak a répondu ${r.status} : ${(await r.text().catch(() => "")).slice(0, 200)}`);
    const elements = await r.json();
    if (!Array.isArray(elements)) throw new Error("Réponse CelesTrak inattendue");
    const nouveau: Etat = { date: Date.now(), elements };
    await garderEtat(groupe, nouveau);
    return reponse(nouveau);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    console.error("CelesTrak :", detail);
    const avecEchec: Etat = { date: etat?.date ?? 0, elements: etat?.elements ?? [], echec: { date: Date.now(), detail } };
    await garderEtat(groupe, avecEchec);
    // L'ancienne version reste utilisable (les orbites changent peu en un jour).
    if (avecEchec.elements.length > 0) return reponse(avecEchec);
    return NextResponse.json({ erreur: "Satellites indisponibles pour l'instant.", detail }, { status: 503 });
  }
}
