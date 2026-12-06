"use client";
// Mode « ce que je vois » (réalité augmentée) : pointe le téléphone vers le ciel, Vigie montre
// les avions, les stations spatiales, la Lune et les planètes dans cette direction,
// sur l'image de l'appareil photo si possible.
import { useEffect, useRef, useState } from "react";
import type { Avion } from "@/lib/avions.ts";
import { avionsDansLeChamp, directionTelephone } from "@/lib/ciel.ts";
import { astresDansLeCiel, objetsDansLeChamp, type ObjetCiel } from "@/lib/ciel-espace.ts";
import { lire, ecrire } from "@/lib/memoire-appareil.ts";
import type { Point } from "@/lib/distance.ts";

type Props = {
  moi: Point | null;
  avions: Avion[];
  /** Toucher un avion : ouvrir sa fiche. */
  surChoix: (hex: string) => void;
  surFermer: () => void;
};

/** Largeur du champ affiché, en degrés (à peu près celui d'un appareil photo). */
const CHAMP = 60;

type Orientation = DeviceOrientationEvent & { webkitCompassHeading?: number };
/** Ce qu'on affiche (réglage retenu sur le téléphone). */
type Calques = { avions: boolean; satellites: boolean; astres: boolean };
const CLE_CALQUES = "vigie-ciel-calques";
/** Nom court à afficher sur l'image. */
function nomStation(nom: string): string {
  if (/^ISS/.test(nom)) return "ISS";
  if (/^(CSS|TIANHE)/.test(nom)) return "Tiangong";
  if (/^(HST|HUBBLE)/.test(nom)) return "Hubble";
  return nom.replace(/\s*\(.*\)$/, "");
}

export default function ModeCiel({ moi, avions, surChoix, surFermer }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [regard, setRegard] = useState<{ azimut: number; elevation: number } | null>(null);
  const [message, setMessage] = useState<string | null>("Lève le téléphone vers le ciel…");
  const lisse = useRef<{ x: number; y: number; e: number } | null>(null);
  const [calques, setCalques] = useState<Calques>({ avions: true, satellites: true, astres: true });
  const [objets, setObjets] = useState<ObjetCiel[]>([]);
  useEffect(() => { setCalques({ avions: true, satellites: true, astres: true, ...lire<Partial<Calques>>(CLE_CALQUES, {}) }); }, []);
  const basculer = (c: keyof Calques) => setCalques((v) => { const n = { ...v, [c]: !v[c] }; ecrire(CLE_CALQUES, n); return n; });

  // Lune, planètes et stations spatiales : recalculées chaque seconde.
  // Les éléments orbitaux des stations (ISS, Tiangong, Hubble…) sont chargés une fois.
  const lat = moi?.latitude, lon = moi?.longitude;
  useEffect(() => {
    if (lat === undefined || lon === undefined) return;
    let actif = true;
    let stations: import("@/lib/espace.ts").Satellite[] = [];
    let calcul: typeof import("@/lib/passages.ts") | null = null;
    Promise.all([import("@/lib/espace.ts"), import("@/lib/passages.ts"), fetch("/api/satellites?groupe=stations").then((r) => r.json())])
      .then(([espace, passages, d]: [typeof import("@/lib/espace.ts"), typeof import("@/lib/passages.ts"), { elements?: unknown }]) => {
        stations = espace.lireSatellites(d.elements, "stations");
        calcul = passages;
      })
      .catch(() => {});
    const majour = () => {
      if (!actif) return;
      const date = new Date();
      const liste = astresDansLeCiel(lat, lon, date);
      if (calcul) {
        for (const sat of stations) {
          const v = calcul.vise(sat, lat, lon, date);
          if (!v || v.hauteur < -5) continue;
          const distance = Math.hypot(v.position.x, v.position.y, v.position.z) - 6371;
          liste.push({ id: `sat-${sat.id}`, nom: nomStation(sat.nom), emoji: "🛰", azimut: v.azimut, elevation: v.hauteur, detail: `${sat.nom} · à ${Math.round(distance)} km d'altitude` });
        }
      }
      setObjets(liste);
    };
    majour();
    const t = setInterval(majour, 1000);
    return () => { actif = false; clearInterval(t); };
  }, [lat, lon]);

  // L'image de l'appareil photo arrière (facultatif : sans elle, fond sombre).
  useEffect(() => {
    let flux: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((f) => { flux = f; if (video.current) { video.current.srcObject = f; video.current.play().catch(() => {}); } })
      .catch(() => {});
    return () => flux?.getTracks().forEach((t) => t.stop());
  }, []);

  // L'orientation du téléphone (boussole et inclinaison).
  useEffect(() => {
    let recu = false;
    const surOrientation = (e: Orientation) => {
      if (e.beta === null || e.gamma === null) return;
      // iPhone : la boussole est donnée à part. Android : alpha "absolu" (depuis le nord).
      const alpha = typeof e.webkitCompassHeading === "number" ? 360 - e.webkitCompassHeading : e.alpha;
      if (alpha === null) return;
      if (!e.absolute && typeof e.webkitCompassHeading !== "number" && e.type !== "deviceorientationabsolute") return;
      recu = true;
      const d = directionTelephone(alpha, e.beta, e.gamma);
      // Lissage (moyenne glissante sur le cercle) pour éviter que tout tremble.
      const x = Math.sin((d.azimut * Math.PI) / 180), y = Math.cos((d.azimut * Math.PI) / 180);
      const l = lisse.current;
      lisse.current = l ? { x: l.x * 0.8 + x * 0.2, y: l.y * 0.8 + y * 0.2, e: l.e * 0.8 + d.elevation * 0.2 } : { x, y, e: d.elevation };
      const m = lisse.current;
      setRegard({ azimut: ((Math.atan2(m.x, m.y) * 180) / Math.PI + 360) % 360, elevation: m.e });
      setMessage(null);
    };
    const demarrer = () => {
      window.addEventListener("deviceorientationabsolute", surOrientation as EventListener);
      window.addEventListener("deviceorientation", surOrientation as EventListener);
    };
    // iPhone : il faut demander la permission.
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof D?.requestPermission === "function") D.requestPermission().then((r) => (r === "granted" ? demarrer() : setMessage("Autorise l'orientation pour utiliser ce mode."))).catch(() => {});
    else demarrer();
    const minuteur = setTimeout(() => { if (!recu) setMessage("Cet appareil ne donne pas sa boussole (sur ordinateur, ce mode ne marche pas)."); }, 3000);
    return () => {
      clearTimeout(minuteur);
      window.removeEventListener("deviceorientationabsolute", surOrientation as EventListener);
      window.removeEventListener("deviceorientation", surOrientation as EventListener);
    };
  }, []);

  const vus = moi && regard && calques.avions ? avionsDansLeChamp(moi, avions, regard, CHAMP) : [];
  const objetsAffiches = objets.filter((o) => (o.id.startsWith("sat-") ? calques.satellites : calques.astres));
  const autres = regard ? objetsDansLeChamp(objetsAffiches, regard, CHAMP) : [];
  const vise = vus[0] && vus[0].ecart < 8 ? vus[0] : null;
  const autreVise = !vise && autres[0] && autres[0].ecart < 8 ? autres[0] : null;
  const pointsCardinaux = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];

  return (
    <div className="ciel" role="dialog" aria-label="Ce que je vois">
      <video ref={video} className="ciel-video" playsInline muted />
      <div className="ciel-calque">
        {vus.map((v) => (
          <button
            key={v.avion.hex}
            type="button"
            className={`ciel-avion ${vise?.avion.hex === v.avion.hex ? "vise" : ""}`}
            // Position à l'écran : 50 % = centre, puis le décalage en degrés.
            style={{ left: `${50 + (v.dx / CHAMP) * 100}%`, top: `${50 - (v.dy / CHAMP) * 100}%` }}
            onClick={() => surChoix(v.avion.hex)}
          >
            ✈ {v.avion.indicatif || v.avion.immatriculation || v.avion.hex}
          </button>
        ))}
        {autres.map((o) => (
          <span
            key={o.id}
            className={`ciel-avion ciel-objet ${o.id.startsWith("sat-") ? "satellite" : "astre"} ${o.elevation < 0 ? "sous-horizon" : ""} ${autreVise?.id === o.id ? "vise" : ""}`}
            style={{ left: `${50 + (o.dx / CHAMP) * 100}%`, top: `${50 - (o.dy / CHAMP) * 100}%` }}
          >
            {o.emoji} {o.nom}
          </span>
        ))}
        <div className="ciel-viseur" aria-hidden="true" />
      </div>
      <div className="ciel-haut">
        <span>
          {regard ? `${pointsCardinaux[Math.round(regard.azimut / 45) % 8]} ${Math.round(regard.azimut)}° · ${Math.round(regard.elevation)}° au-dessus de l'horizon` : "Ce que je vois"}
        </span>
        <button type="button" className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <div className="ciel-calques" role="group" aria-label="Ce qu'on affiche">
        <button type="button" aria-pressed={calques.avions} onClick={() => basculer("avions")}>✈ Avions</button>
        <button type="button" aria-pressed={calques.satellites} onClick={() => basculer("satellites")}>🛰 Stations</button>
        <button type="button" aria-pressed={calques.astres} onClick={() => basculer("astres")}>🪐 Lune et planètes</button>
      </div>
      {!moi && <p className="ciel-message">Position inconnue : autorise la localisation.</p>}
      {message && <p className="ciel-message">{message}</p>}
      {vise && (
        <button type="button" className="ciel-fiche" onClick={() => surChoix(vise.avion.hex)}>
          <strong>✈ {vise.avion.indicatif || vise.avion.immatriculation || vise.avion.hex}{vise.avion.type ? ` · ${vise.avion.type}` : ""}</strong>
          <span>
            {typeof vise.avion.altitude === "number" ? `${Math.round(vise.avion.altitude * 0.3048).toLocaleString("fr-FR")} m d'altitude · ` : ""}
            à {vise.distanceKm.toFixed(1).replace(".", ",")} km · toucher pour la fiche
          </span>
        </button>
      )}
      {autreVise && (
        <div className="ciel-fiche">
          <strong>{autreVise.emoji} {autreVise.nom}{autreVise.elevation < 0 ? " (sous l'horizon)" : ""}</strong>
          <span>{autreVise.detail} · {Math.round(autreVise.elevation)}° de hauteur</span>
        </div>
      )}
      {regard && moi && vus.length === 0 && autres.length === 0 && <p className="ciel-message">Rien dans cette direction. Tourne-toi doucement.</p>}
    </div>
  );
}
