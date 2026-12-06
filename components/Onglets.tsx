"use client";
// Deux onglets dans la fiche d'un appareil : « Infos » (le contenu habituel)
// et « Historique » (ses trajets passés).
import { useState, type ReactNode } from "react";

type Props = { historique?: ReactNode; children: ReactNode };

export default function Onglets({ historique, children }: Props) {
  const [onglet, setOnglet] = useState<"infos" | "historique">("infos");
  if (!historique) return <>{children}</>;
  return (
    <>
      <div className="onglets" role="tablist">
        <button role="tab" aria-selected={onglet === "infos"} className={onglet === "infos" ? "actif" : ""} onClick={() => setOnglet("infos")}>Infos</button>
        <button role="tab" aria-selected={onglet === "historique"} className={onglet === "historique" ? "actif" : ""} onClick={() => setOnglet("historique")}>🕘 Historique</button>
      </div>
      {onglet === "infos" ? children : historique}
    </>
  );
}
