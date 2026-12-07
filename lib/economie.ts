// Économie de batterie.
//
// Trois règles simples, valables partout dans l'appli :
// 1. Appli en arrière-plan ou écran éteint : on ne recharge RIEN et on ne dessine rien.
// 2. Mode économie (choisi dans ⚙, ou automatique quand la batterie passe sous
//    20 % sans être en charge, ou quand le téléphone est en « économie de
//    données ») : rafraîchissements espacés et 3D allégée.
// 3. Position : une position approximative suffit (pas de GPS précis en continu).
import { useEffect, useState } from "react";
import { ecrire, lire } from "./memoire-appareil.ts";

export type ReglageEconomie = "auto" | "oui" | "non";
export const CLE_ECONOMIE = "vigie-economie";

/** Seuil de batterie du mode automatique. */
export const SEUIL_BATTERIE = 0.2;

/**
 * Délai entre deux rafraîchissements de la carte (ms), selon l'activité :
 * on touche la carte → 5 s ; rien depuis 1 min → 10 s ; depuis 5 min → 20 s.
 * En mode économie, 3 fois plus espacé (15 s, 30 s, 60 s).
 */
export function intervalleCarte(economie: boolean, inactifMs = 0): number {
  const base = inactifMs < 60_000 ? 5_000 : inactifMs < 5 * 60_000 ? 10_000 : 20_000;
  return economie ? base * 3 : base;
}

/**
 * Les bateaux avancent lentement (20 nœuds = 50 m en 5 s) : on les recharge toutes les 15 s
 * (45 s en économie), ou tout de suite si la zone change ou si on suit un bateau. Avant, ils
 * l'étaient toutes les 5 s comme les avions : c'était le plus gros de la data consommée
 * (jusqu'à 250 Ko par tour en vue large).
 */
export function rechargerBateaux(dernier: { cle: string; date: number } | null, cle: string, maintenant: number, economie: boolean, suiviBateau: boolean): boolean {
  if (!dernier || dernier.cle !== cle || suiviBateau) return true;
  return maintenant - dernier.date >= (economie ? 45_000 : 15_000) - 500;
}

/** Images par seconde maximum de la vue Espace quand on la fait tourner. */
export function imagesParSeconde(economie: boolean): number {
  return economie ? 20 : 40;
}

/** Le mode économie est-il actif, d'après le réglage et l'état du téléphone ? */
export function economieActive(reglage: ReglageEconomie, batterie: { niveau: number; enCharge: boolean } | null, donneesReduites: boolean): boolean {
  if (reglage === "oui") return true;
  if (reglage === "non") return false;
  if (donneesReduites) return true;
  return !!batterie && !batterie.enCharge && batterie.niveau < SEUIL_BATTERIE;
}

/** La page est-elle à l'écran (pas en arrière-plan, écran allumé) ? */
export function pageVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}

/** Suit la visibilité de la page (vrai = à l'écran). */
export function useVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const maj = () => setVisible(pageVisible());
    maj();
    document.addEventListener("visibilitychange", maj);
    return () => document.removeEventListener("visibilitychange", maj);
  }, []);
  return visible;
}

type Batterie = EventTarget & { level: number; charging: boolean };

/**
 * Le réglage d'économie (retenu sur l'appareil) et l'état réel du mode, mis à
 * jour quand la batterie change. navigator.getBattery existe sur Chrome, Samsung
 * Internet et dans l'appli Android ; ailleurs, le mode auto ne regarde que
 * l'« économie de données ».
 */
export function useEconomie(): { reglage: ReglageEconomie; changer: (r: ReglageEconomie) => void; active: boolean } {
  const [reglage, setReglage] = useState<ReglageEconomie>("auto");
  const [batterie, setBatterie] = useState<{ niveau: number; enCharge: boolean } | null>(null);
  const [donneesReduites, setDonneesReduites] = useState(false);
  useEffect(() => {
    const r = lire<string>(CLE_ECONOMIE, "auto");
    setReglage(r === "oui" || r === "non" ? r : "auto");
    const connexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    setDonneesReduites(connexion?.saveData === true);
    const getBattery = (navigator as Navigator & { getBattery?: () => Promise<Batterie> }).getBattery;
    if (!getBattery) return;
    let b: Batterie | null = null;
    const maj = () => { if (b) setBatterie({ niveau: b.level, enCharge: b.charging }); };
    getBattery.call(navigator).then((x) => {
      b = x;
      maj();
      x.addEventListener("levelchange", maj);
      x.addEventListener("chargingchange", maj);
    }).catch(() => {});
    return () => {
      b?.removeEventListener("levelchange", maj);
      b?.removeEventListener("chargingchange", maj);
    };
  }, []);
  const changer = (r: ReglageEconomie) => { setReglage(r); ecrire(CLE_ECONOMIE, r); };
  return { reglage, changer, active: economieActive(reglage, batterie, donneesReduites) };
}

/** Options de position « économes » : approximative, et une position récente (1 min) est réutilisée. */
export const POSITION_ECONOME: PositionOptions = { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 };
