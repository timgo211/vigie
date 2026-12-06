"use client";
// La fiche d'un port : où il est, et les navires autour
// (à quai ou au mouillage, en approche, au départ).
import type { Bateau } from "@/lib/bateaux.ts";
import { formaterDistance } from "@/lib/distance.ts";
import { naviresPresDe, nomPays, type Port } from "@/lib/lieux.ts";
import FicheRepliee, { BoutonReduire } from "./FicheRepliee";
import Webcams from "./Webcams";

type Props = {
  port: Port;
  /** Les bateaux chargés sur la carte (zone visible). */
  bateaux: Bateau[];
  surBateau: (mmsi: number) => void;
  surFermer: () => void;
  replie: boolean;
  surReduire: () => void;
  surDeplier: () => void;
};

export default function FichePort({ port: p, bateaux, surBateau, surFermer, replie, surReduire, surDeplier }: Props) {
  const proches = naviresPresDe(p, bateaux);
  const aQuai = proches.filter((n) => n.mouvement === "à quai ou au mouillage").length;
  const approche = proches.filter((n) => n.mouvement === "en approche").length;
  if (replie) {
    return <FicheRepliee titre={`⚓ ${p.nom}`} resume={`${proches.length} navire${proches.length > 1 ? "s" : ""} autour`} surDeplier={surDeplier} surFermer={surFermer} />;
  }
  return (
    <aside className="fiche fiche-gare" aria-label="Fiche du port">
      <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      <BoutonReduire surReduire={surReduire} />
      <h2>⚓ {p.nom}</h2>
      <dl>
        <dt>Pays</dt><dd>{nomPays(p.pays)}</dd>
        <dt>Code</dt><dd>{p.id} (UN/LOCODE)</dd>
        {p.aussi.length > 0 && (<><dt>Aussi</dt><dd>{p.aussi.join(", ")}</dd></>)}
        <dt>Navires</dt><dd>{aQuai} à quai ou au mouillage · {approche} en approche</dd>
      </dl>
      <h3 className="fiche-sous-titre">Navires autour (8 km)</h3>
      {proches.length === 0 ? (
        <p className="fiche-note">Aucun navire visible près du port pour l&apos;instant. Rapproche la carte pour charger ceux du coin.</p>
      ) : (
        <table className="gare-departs">
          <thead><tr><th>Navire</th><th>Situation</th><th>Distance</th></tr></thead>
          <tbody>
            {proches.slice(0, 30).map(({ bateau, distance, mouvement }) => (
              <tr key={bateau.mmsi} className="ligne-cliquable" onClick={() => surBateau(bateau.mmsi)}>
                <td>{bateau.nom ?? bateau.mmsi}{bateau.type ? ` (${bateau.type})` : ""}</td>
                <td>{mouvement}</td>
                <td>{formaterDistance(distance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="fiche-note fiche-petit">Liste des ports : UN/LOCODE (Nations unies). Position du port à environ 2 km près.</p>
      <Webcams latitude={p.latitude} longitude={p.longitude} />
    </aside>
  );
}
