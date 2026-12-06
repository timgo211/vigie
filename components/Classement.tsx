"use client";
// Classement des aéroports et des ports les plus chargés dans la zone affichée.
import { useState } from "react";
import type { Avion } from "@/lib/avions.ts";
import type { Bateau } from "@/lib/bateaux.ts";
import { classerAeroports, classerPorts } from "@/lib/classement.ts";
import type { Aeroport, Port } from "@/lib/lieux.ts";

type Props = {
  aeroports: Aeroport[];
  ports: Port[];
  avions: Avion[];
  bateaux: Bateau[];
  surAeroport: (a: Aeroport) => void;
  surPort: (p: Port) => void;
  surFermer: () => void;
};

export default function Classement({ aeroports, ports, avions, bateaux, surAeroport, surPort, surFermer }: Props) {
  const [onglet, setOnglet] = useState<"aeroports" | "ports">("aeroports");
  const lignesA = onglet === "aeroports" ? classerAeroports(aeroports, avions) : [];
  const lignesP = onglet === "ports" ? classerPorts(ports, bateaux) : [];
  return (
    <section className="filtres-plus" aria-label="Classement">
      <div className="autour-entete">
        <h2>🏆 Les plus chargés</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <div className="autour-rayons" role="group" aria-label="Classement">
        <button type="button" className={`filtre ${onglet === "aeroports" ? "actif" : ""}`} onClick={() => setOnglet("aeroports")}>✈️ Aéroports</button>
        <button type="button" className={`filtre ${onglet === "ports" ? "actif" : ""}`} onClick={() => setOnglet("ports")}>⚓ Ports</button>
      </div>
      <ol className="classement">
        {lignesA.map((l) => (
          <li key={l.lieu.id}><button type="button" onClick={() => surAeroport(l.lieu)}>
            <strong>{l.lieu.nom}</strong> <span className="classement-nombre">{l.nombre} ✈️</span><small>{l.detail}</small>
          </button></li>
        ))}
        {lignesP.map((l) => (
          <li key={l.lieu.id}><button type="button" onClick={() => surPort(l.lieu)}>
            <strong>{l.lieu.nom}</strong> <span className="classement-nombre">{l.nombre} 🚢</span><small>{l.detail}</small>
          </button></li>
        ))}
      </ol>
      {(onglet === "aeroports" ? lignesA : lignesP).length === 0 && (
        <p className="autour-note">{aeroports.length === 0 ? "Chargement des aéroports et des ports…" : "Rien à classer ici : élargis ou déplace la carte."}</p>
      )}
      <p className="autour-note">
        En ce moment, dans la zone affichée. Aéroport : avions au sol ou sous 3 000 pieds à moins de 15 km.
        Port : bateaux presque arrêtés à moins de 4 km. Déplace la carte pour classer une autre région.
      </p>
    </section>
  );
}
