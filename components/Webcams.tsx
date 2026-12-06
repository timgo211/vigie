"use client";
// Webcams publiques en direct autour d'un lieu (aéroport, port, gare).
// Rien n'est affiché s'il n'y a pas de webcam (ou pas encore de clé Windy).
// Chaque image renvoie vers sa page Windy (obligatoire pour l'offre gratuite).
import { pageVisible } from "@/lib/economie.ts";
import { useEffect, useState } from "react";
import type { Webcam } from "@/lib/webcams.ts";

type Props = { latitude: number; longitude: number; rayonKm?: number };

export default function Webcams({ latitude, longitude, rayonKm = 10 }: Props) {
  const [webcams, setWebcams] = useState<Webcam[]>([]);

  useEffect(() => {
    let actif = true;
    setWebcams([]);
    async function charger() {
      try {
        const r = await fetch(`/api/webcams?lat=${latitude}&lon=${longitude}&rayon=${rayonKm}`);
        const json = await r.json();
        if (actif && Array.isArray(json.webcams)) setWebcams(json.webcams);
      } catch {
        /* pas de webcams, tant pis */
      }
    }
    charger();
    // Les images expirent après 10 min : on recharge toutes les 5 min.
    const minuteur = setInterval(() => { if (pageVisible()) charger(); }, 5 * 60_000);
    return () => { actif = false; clearInterval(minuteur); };
  }, [latitude, longitude, rayonKm]);

  if (webcams.length === 0) return null;
  return (
    <section className="webcams">
      <h3>📷 Webcams en direct</h3>
      <div className="webcams-liste">
        {webcams.map((w) => (
          <a key={w.id} href={w.page} target="_blank" rel="noreferrer" className="webcam">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.image} alt={w.titre} loading="lazy" />
            <span>{w.titre}{w.ville ? ` · ${w.ville}` : ""}</span>
          </a>
        ))}
      </div>
      <p className="fiche-note">
        Webcams : <a href="https://www.windy.com/webcams" target="_blank" rel="noreferrer">Windy.com</a>
      </p>
    </section>
  );
}
