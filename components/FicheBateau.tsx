// La fiche d'un bateau, affichée quand on clique dessus.
import EscalesGfw from "./EscalesGfw";
import type { Bateau } from "@/lib/bateaux.ts";
import type { InfosNavire } from "@/lib/navire.ts";
import FicheRepliee, { BoutonPartager, BoutonReduire, BoutonsVue } from "./FicheRepliee";
import Onglets from "./Onglets";
import type { ReactNode } from "react";

type Props = {
  bateau: Bateau;
  /** Détails Open Waters (null tant qu'ils chargent ou s'ils sont introuvables). */
  infos: InfosNavire | null;
  surFermer: () => void;
  /** Est-ce un favori ? (étoile pleine) */
  favori: boolean;
  surFavori: () => void;
  /** Fiche réduite en petit bandeau (pendant qu'on bouge la carte) ? */
  replie: boolean;
  /** Vue spéciale en cours : 3D de l'extérieur ou cockpit (à bord). */
  vue?: "3d" | "cockpit" | null;
  surVue?: (v: "3d" | "cockpit") => void;
  /** Contenu de l'onglet « Historique » (trajets passés). */
  historique?: ReactNode;
  surReduire: () => void;
  surDeplier: () => void;
};

/** Affiche une valeur, ou un tiret si elle est inconnue. */
function ou(valeur: string | number | null, unite = ""): string {
  if (valeur === null || valeur === "") return "—";
  return typeof valeur === "number" ? `${valeur.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${unite}` : valeur;
}

/** "demain 08:00", "aujourd'hui 14:30" ou "12/12 08:00". */
function quand(ms: number): string {
  const d = new Date(ms);
  const heure = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const jours = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  if (jours === 0) return `aujourd'hui ${heure}`;
  if (jours === 1) return `demain ${heure}`;
  return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} ${heure}`;
}

export default function FicheBateau({ bateau, infos, surFermer, favori, surFavori, replie, surReduire, surDeplier, vue, surVue, historique }: Props) {
  const titre = bateau.nom ?? "Nom inconnu";

  // Fiche réduite : juste l'essentiel, pour laisser la place à la carte.
  if (replie) {
    const destination = bateau.destination ? ` · vers ${bateau.destination}` : "";
    return (
      <FicheRepliee
        titre={titre}
        resume={`${ou(bateau.vitesse, " nœuds")}${destination}`}
        surDeplier={surDeplier}
        surFermer={surFermer}
      />
    );
  }

  return (
    <aside className="fiche fiche-avion" aria-label="Fiche du bateau">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <BoutonPartager
        titre={bateau.nom ?? String(bateau.mmsi)}
        parametres={{ bateau: bateau.mmsi, lat: bateau.latitude.toFixed(3), lon: bateau.longitude.toFixed(3) }}
      />
      <button
        className={`fiche-etoile ${favori ? "actif" : ""}`}
        onClick={surFavori}
        aria-pressed={favori}
        aria-label={favori ? "Retirer des favoris" : "Ajouter aux favoris"}
        title={favori ? "Retirer des favoris" : "Ajouter aux favoris (alerte quand il approche)"}
      >
        {favori ? "★" : "☆"}
      </button>
      <h2>{titre}</h2>
      <Onglets historique={historique}>
      {infos?.pres && <p className="fiche-note">Près de {infos.pres}</p>}

      {infos?.photo && (
        <a className="vol-photo" href={infos.photo} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={infos.photo} alt={`Photo de ${titre}`} loading="lazy" />
          <span>Photo : Wikimedia Commons</span>
        </a>
      )}

      {(infos?.destination ?? bateau.destination) && (
        <div className="vol-route">
          <div className="vol-escale">
            <span className="vol-code">⚓</span>
            <span className="vol-ville">Destination</span>
          </div>
          <div className="vol-escale navire-destination">
            <span className="vol-code">{infos?.destination ?? bateau.destination}</span>
            <span className="vol-ville">{infos?.eta ? `Arrivée annoncée ${quand(infos.eta)}` : "Heure d'arrivée inconnue"}</span>
          </div>
        </div>
      )}

      <dl>
        {infos?.statut && (<><dt>Statut</dt><dd>{infos.statut}</dd></>)}
        <dt>Type</dt><dd>{ou(bateau.type)}</dd>
        <dt>Vitesse</dt><dd>{ou(bateau.vitesse, " nœuds")}{bateau.vitesse ? ` (${ou(bateau.vitesse * 1.852, " km/h")})` : ""}</dd>
        <dt>Cap</dt><dd>{ou(bateau.cap, "°")}</dd>
        {infos?.pavillon && (<><dt>Pavillon</dt><dd>{infos.pavillon}</dd></>)}
        {(infos?.longueur || infos?.largeur) && (
          <><dt>Dimensions</dt><dd>{ou(infos.longueur, " m")} × {ou(infos.largeur, " m")}</dd></>
        )}
        {infos?.tirantEau && (<><dt>Tirant d'eau</dt><dd>{ou(infos.tirantEau, " m")}</dd></>)}
        {infos?.anneeConstruction && (<><dt>Construit en</dt><dd>{infos.anneeConstruction}</dd></>)}
        {infos?.jauge && (<><dt>Jauge brute</dt><dd>{ou(infos.jauge, " t")}</dd></>)}
        {infos?.portEnLourd && (<><dt>Port en lourd</dt><dd>{ou(infos.portEnLourd, " t")}</dd></>)}
        {infos?.constructeur && (<><dt>Chantier</dt><dd>{infos.constructeur}</dd></>)}
        {infos?.proprietaire && (<><dt>Propriétaire</dt><dd>{infos.proprietaire}</dd></>)}
        {infos?.exploitant && infos.exploitant !== infos.proprietaire && (<><dt>Exploitant</dt><dd>{infos.exploitant}</dd></>)}
        {infos && infos.anciensNoms.length > 0 && (<><dt>Anciens noms</dt><dd>{infos.anciensNoms.join(", ")}</dd></>)}
        {infos?.portAttache && (<><dt>Port d'attache</dt><dd>{infos.portAttache}</dd></>)}
        {infos?.indicatifRadio && (<><dt>Indicatif radio</dt><dd>{infos.indicatifRadio}</dd></>)}
        {infos?.imo && (<><dt>IMO</dt><dd>{infos.imo}</dd></>)}
        <dt>MMSI</dt><dd>{bateau.mmsi}</dd>
        {infos?.vuLe && (<><dt>Dernier signal</dt><dd>il y a {Math.max(0, Math.round((Date.now() - infos.vuLe) / 60_000))} min</dd></>)}
        {infos?.premiereFois && (<><dt>Suivi depuis</dt><dd>{new Date(infos.premiereFois).toLocaleDateString("fr-FR")}</dd></>)}
      </dl>
      {infos?.wikipedia && (
        <p className="fiche-note"><a href={infos.wikipedia} target="_blank" rel="noreferrer">Article Wikipédia</a></p>
      )}
      <EscalesGfw mmsi={bateau.mmsi} />
      <p className="fiche-note fiche-petit">
        Trait plein : trajet réel des dernières 24 h. Destination et heure d'arrivée : annoncées par l'équipage.
      </p>
      </Onglets>
      {surVue && <BoutonsVue vue={vue ?? null} surVue={surVue} />}
    </aside>
  );
}
