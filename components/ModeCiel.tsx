"use client";
// Mode « ce que je vois » : pointe le téléphone vers le ciel, Vigie montre
// les avions dans cette direction (sur l'image de l'appareil photo si possible).
import { useEffect, useRef, useState } from "react";
import type { Avion } from "@/lib/avions.ts";
import { avionsDansLeChamp, directionTelephone } from "@/lib/ciel.ts";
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

export default function ModeCiel({ moi, avions, surChoix, surFermer }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [regard, setRegard] = useState<{ azimut: number; elevation: number } | null>(null);
  const [message, setMessage] = useState<string | null>("Lève le téléphone vers le ciel…");
  const lisse = useRef<{ x: number; y: number; e: number } | null>(null);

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

  const vus = moi && regard ? avionsDansLeChamp(moi, avions, regard, CHAMP) : [];
  const vise = vus[0] && vus[0].ecart < 8 ? vus[0] : null;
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
        <div className="ciel-viseur" aria-hidden="true" />
      </div>
      <div className="ciel-haut">
        <span>
          {regard ? `${pointsCardinaux[Math.round(regard.azimut / 45) % 8]} ${Math.round(regard.azimut)}° · ${Math.round(regard.elevation)}° au-dessus de l'horizon` : "Ce que je vois"}
        </span>
        <button type="button" className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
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
      {regard && moi && vus.length === 0 && <p className="ciel-message">Aucun avion dans cette direction. Tourne-toi doucement.</p>}
    </div>
  );
}
