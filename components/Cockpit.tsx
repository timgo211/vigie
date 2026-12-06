"use client";
// Le cadre de la vue cockpit : montants des vitres, toit et tableau de bord,
// dessinés en SVG (pas de photo), avec un style par type d'engin :
// Airbus (mini-manches), Boeing (volants), autre avion de ligne, petit avion,
// hélicoptère, cabine de train, passerelle de navire.
// Les écrans affichent les vraies valeurs reçues (vitesse, altitude, cap).
// C'est une illustration générique : ce n'est pas le vrai cockpit de l'appareil.
import type { StyleCockpit } from "@/lib/maquettes.ts";

export type InfosCockpit = { vitesse: string; altitude?: string; cap: string; extra?: string };

type Props = { style: StyleCockpit; titre: string; infos: InfosCockpit; surQuitter: () => void };

const CADRE = "#1f2937", CADRE_CLAIR = "#374151", TABLEAU = "#111827", VITRE = "rgba(15,23,42,0.18)";

/** Les montants et le toit (dessin étiré sur tout l'écran). */
function Cadre({ style }: { style: StyleCockpit }) {
  const pareSoleil = <path d="M0 660 Q500 610 1000 660 L1000 1000 L0 1000Z" fill={TABLEAU} />;
  let dessin;
  if (style === "airbus" || style === "boeing" || style === "ligne") {
    dessin = (
      <>
        <polygon points="0,0 1000,0 1000,95 800,135 500,125 200,135 0,95" fill={CADRE} />
        <polygon points="0,95 150,125 60,700 0,700" fill={VITRE} />
        <polygon points="150,125 215,134 115,700 60,700" fill={CADRE} />
        <polygon points="850,125 785,134 885,700 940,700" fill={CADRE} />
        <polygon points="1000,95 850,125 940,700 1000,700" fill={VITRE} />
        <polygon points="484,124 516,124 530,700 470,700" fill={CADRE} />
        {pareSoleil}
      </>
    );
  } else if (style === "leger") {
    dessin = (
      <>
        <path d="M0 0 H1000 V170 Q500 70 0 170Z" fill={CADRE} />
        <polygon points="0,170 120,140 70,700 0,700" fill={CADRE_CLAIR} />
        <polygon points="1000,170 880,140 930,700 1000,700" fill={CADRE_CLAIR} />
        <polygon points="494,95 506,95 510,640 490,640" fill={CADRE} />
        {pareSoleil}
      </>
    );
  } else if (style === "helico") {
    // Bulle très vitrée : quelques arceaux fins seulement.
    dessin = (
      <>
        <path d="M0 0 H1000 V60 Q500 -10 0 60Z" fill={CADRE} />
        <path d="M120 40 Q60 400 40 1000" stroke={CADRE} strokeWidth="24" fill="none" />
        <path d="M880 40 Q940 400 960 1000" stroke={CADRE} strokeWidth="24" fill="none" />
        <path d="M500 20 L500 700" stroke={CADRE} strokeWidth="10" />
        <path d="M0 780 Q500 720 1000 780" stroke={CADRE} strokeWidth="16" fill="none" />
        <path d="M300 760 Q500 700 700 760 L720 1000 L280 1000Z" fill={TABLEAU} />
      </>
    );
  } else if (style === "train") {
    dessin = (
      <>
        {/* Cabine : toit fin et montants droits très fins, pour voir toute la largeur. */}
        <rect x="0" y="0" width="1000" height="35" fill={CADRE} />
        <rect x="0" y="35" width="14" height="600" fill={CADRE} />
        <rect x="986" y="35" width="14" height="600" fill={CADRE} />
        <path d="M0 630 L1000 630 L1000 1000 L0 1000Z" fill={TABLEAU} />
        <rect x="440" y="33" width="120" height="8" fill="#0f172a" />
      </>
    );
  } else {
    // Passerelle de navire : grande baie vitrée avec montants réguliers.
    dessin = (
      <>
        <rect x="0" y="0" width="1000" height="40" fill={CADRE} />
        {[0, 1, 2, 3].map((i) => <rect key={i} x={i * 333 - (i === 0 ? 0 : i === 3 ? 12 : 6)} y="40" width="12" height="580" fill={CADRE} />)}
        <path d="M0 620 L1000 620 L1000 1000 L0 1000Z" fill={TABLEAU} />
      </>
    );
  }
  return (
    <svg className="cockpit-cadre" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
      {dessin}
    </svg>
  );
}

/** Un écran sombre avec un titre et une valeur. */
function Ecran({ x, y, l, h, titre, valeur, couleur = "#22c55e" }: { x: number; y: number; l: number; h: number; titre: string; valeur?: string; couleur?: string }) {
  return (
    <g>
      <rect x={x} y={y} width={l} height={h} rx="6" fill="#020617" stroke="#475569" strokeWidth="3" />
      <text x={x + l / 2} y={y + 22} textAnchor="middle" fontSize="16" fill="#94a3b8">{titre}</text>
      {valeur && <text x={x + l / 2} y={y + h / 2 + 16} textAnchor="middle" fontSize="34" fontWeight="700" fill={couleur}>{valeur}</text>}
    </g>
  );
}

/** Écran de pilotage principal : horizon artificiel + vitesse et altitude. */
function Pfd({ x, y, infos }: { x: number; y: number; infos: InfosCockpit }) {
  return (
    <g>
      <rect x={x} y={y} width="150" height="150" rx="6" fill="#020617" stroke="#475569" strokeWidth="3" />
      <rect x={x + 30} y={y + 20} width="90" height="55" fill="#2563eb" />
      <rect x={x + 30} y={y + 75} width="90" height="55" fill="#92400e" />
      <path d={`M${x + 50} ${y + 75} H${x + 100}`} stroke="#facc15" strokeWidth="5" />
      <text x={x + 4} y={y + 80} fontSize="15" fill="#fff">{infos.vitesse}</text>
      <text x={x + 146} y={y + 80} fontSize="15" fill="#fff" textAnchor="end">{infos.altitude ?? ""}</text>
      <text x={x + 75} y={y + 146} fontSize="15" fill="#fff" textAnchor="middle">{infos.cap}</text>
    </g>
  );
}

/** Écran de navigation : arc vert et cap. */
function Nd({ x, y, cap }: { x: number; y: number; cap: string }) {
  return (
    <g>
      <rect x={x} y={y} width="150" height="150" rx="6" fill="#020617" stroke="#475569" strokeWidth="3" />
      <path d={`M${x + 15} ${y + 120} A65 65 0 0 1 ${x + 135} ${y + 120}`} stroke="#e2e8f0" strokeWidth="2" fill="none" />
      <path d={`M${x + 75} ${y + 130} l-8 -14 h16Z`} fill="#facc15" />
      <path d={`M${x + 75} ${y + 116} L${x + 95} ${y + 50}`} stroke="#d946ef" strokeWidth="3" />
      <text x={x + 75} y={y + 30} fontSize="18" fill="#22c55e" textAnchor="middle">CAP {cap}</text>
    </g>
  );
}

/** Un cadran rond (petit avion). */
function Cadran({ cx, cy, titre, valeur }: { cx: number; cy: number; titre: string; valeur?: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r="52" fill="#0b1120" stroke="#64748b" strokeWidth="5" />
      <path d={`M${cx} ${cy} L${cx + 30} ${cy - 30}`} stroke="#f8fafc" strokeWidth="4" />
      <text x={cx} y={cy + 26} textAnchor="middle" fontSize="13" fill="#94a3b8">{titre}</text>
      {valeur && <text x={cx} y={cy - 12} textAnchor="middle" fontSize="15" fill="#f8fafc">{valeur}</text>}
    </g>
  );
}

/** Le tableau de bord. */
function Tableau({ style, infos }: { style: StyleCockpit; infos: InfosCockpit }) {
  let dessin;
  if (style === "airbus" || style === "boeing" || style === "ligne") {
    dessin = (
      <>
        <Pfd x={120} y={40} infos={infos} />
        <Nd x={280} y={40} cap={infos.cap} />
        <Ecran x={440} y={40} l={120} h={70} titre="MOTEURS" valeur="N1 82%" />
        <Ecran x={440} y={120} l={120} h={70} titre="V/S" valeur={infos.extra ?? "—"} couleur="#38bdf8" />
        <Nd x={570} y={40} cap={infos.cap} />
        <Pfd x={730} y={40} infos={infos} />
        {style === "airbus" && (
          <>
            {/* Mini-manches sur les côtés */}
            <rect x="40" y="170" width="26" height="90" rx="12" fill="#0f172a" stroke="#475569" strokeWidth="3" />
            <rect x="934" y="170" width="26" height="90" rx="12" fill="#0f172a" stroke="#475569" strokeWidth="3" />
          </>
        )}
        {style === "boeing" && (
          <>
            {/* Volants devant chaque pilote */}
            <path d="M150 300 V230 Q150 205 175 205 H245 Q270 205 270 230 V300" stroke="#0f172a" strokeWidth="18" fill="none" />
            <path d="M730 300 V230 Q730 205 755 205 H825 Q850 205 850 230 V300" stroke="#0f172a" strokeWidth="18" fill="none" />
          </>
        )}
        <rect x="430" y="210" width="140" height="80" rx="8" fill="#1e293b" />
        <rect x="455" y="220" width="18" height="60" rx="4" fill="#64748b" />
        <rect x="527" y="220" width="18" height="60" rx="4" fill="#64748b" />
      </>
    );
  } else if (style === "leger") {
    dessin = (
      <>
        <Cadran cx={320} cy={90} titre="VITESSE" valeur={infos.vitesse} />
        <Cadran cx={440} cy={90} titre="HORIZON" />
        <Cadran cx={560} cy={90} titre="ALTITUDE" valeur={infos.altitude} />
        <Cadran cx={320} cy={210} titre="VIRAGE" />
        <Cadran cx={440} cy={210} titre="CAP" valeur={infos.cap} />
        <Cadran cx={560} cy={210} titre="VARIO" valeur={infos.extra} />
        <path d="M380 300 V270 Q380 250 400 250 H480 Q500 250 500 270 V300" stroke="#0f172a" strokeWidth="16" fill="none" />
      </>
    );
  } else if (style === "helico") {
    dessin = (
      <>
        <Pfd x={340} y={60} infos={infos} />
        <Nd x={510} y={60} cap={infos.cap} />
        <rect x="490" y="225" width="20" height="75" rx="8" fill="#0f172a" stroke="#475569" strokeWidth="3" />
      </>
    );
  } else if (style === "train") {
    dessin = (
      <>
        <Ecran x={300} y={50} l={190} h={120} titre="VITESSE" valeur={infos.vitesse} />
        <Ecran x={510} y={50} l={190} h={120} titre="CAP" valeur={infos.cap} couleur="#38bdf8" />
        <rect x="740" y="120" width="30" height="110" rx="10" fill="#334155" />
        <circle cx="755" cy="115" r="18" fill="#dc2626" />
        <rect x="200" y="200" width="600" height="20" rx="6" fill="#1e293b" />
      </>
    );
  } else {
    dessin = (
      <>
        {/* Radar */}
        <circle cx="300" cy="140" r="90" fill="#022c22" stroke="#475569" strokeWidth="5" />
        <circle cx="300" cy="140" r="55" fill="none" stroke="#14532d" strokeWidth="2" />
        <path d="M300 140 L360 75" stroke="#4ade80" strokeWidth="3" />
        <Ecran x={430} y={50} l={170} h={110} titre="VITESSE" valeur={infos.vitesse} />
        <Ecran x={430} y={170} l={170} h={80} titre="CAP" valeur={infos.cap} couleur="#38bdf8" />
        {/* Barre (roue) et transmetteur d'ordres */}
        <circle cx="720" cy="190" r="55" fill="none" stroke="#78350f" strokeWidth="12" />
        <circle cx="720" cy="190" r="10" fill="#78350f" />
        <rect x="820" y="90" width="40" height="110" rx="8" fill="#334155" />
      </>
    );
  }
  return (
    <svg className="cockpit-tableau" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMin meet" aria-hidden="true">
      {dessin}
    </svg>
  );
}

export default function Cockpit({ style, titre, infos, surQuitter }: Props) {
  return (
    <div className={`cockpit cockpit-${style}`}>
      <Cadre style={style} />
      <Tableau style={style} infos={infos} />
      <div className="cockpit-titre">
        <span>🧑‍✈️ {titre} · cockpit simulé</span>
        <button onClick={surQuitter}>Quitter</button>
      </div>
    </div>
  );
}
