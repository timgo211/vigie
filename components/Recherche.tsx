"use client";
// Barre de recherche : un vol par son indicatif (ex. AFR1234),
// ou un bateau par son nom (ex. BELLE ILE) ou son numéro MMSI (9 chiffres).
import { useState, type FormEvent } from "react";
import type { Avion } from "@/lib/avions.ts";
import type { Bateau } from "@/lib/bateaux.ts";

/** Un résultat de recherche : un avion ou un bateau. */
export type Resultat = { genre: "avion"; avion: Avion } | { genre: "bateau"; bateau: Bateau };

type Props = {
  surChoix: (resultat: Resultat) => void;
};

/** Charge une adresse ; renvoie null si elle échoue (on ignore la source en panne). */
async function essayer<T>(adresse: string, cle: string): Promise<T[] | null> {
  try {
    const reponse = await fetch(adresse);
    if (!reponse.ok) return null;
    return (await reponse.json())[cle] ?? [];
  } catch {
    return null;
  }
}

export default function Recherche({ surChoix }: Props) {
  const [texte, setTexte] = useState("");
  const [resultats, setResultats] = useState<Resultat[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  function choisir(resultat: Resultat) {
    setResultats([]);
    surChoix(resultat);
  }

  async function chercher(e: FormEvent) {
    e.preventDefault(); // Empêche le rechargement de la page.
    const recherche = texte.trim();
    if (recherche.length < 2) return;
    setEnCours(true);
    setMessage(null);
    setResultats([]);

    // 9 chiffres = un MMSI, donc un bateau. Sinon on cherche des deux côtés.
    const estMMSI = /^\d{9}$/.test(recherche);
    const estIndicatif = /^[A-Za-z0-9 ]{2,10}$/.test(recherche) && !estMMSI;
    const [avions, bateaux] = await Promise.all([
      estIndicatif ? essayer<Avion>(`/api/aircraft?callsign=${encodeURIComponent(recherche)}`, "avions") : [],
      essayer<Bateau>(`/api/vessels?q=${encodeURIComponent(recherche)}`, "bateaux"),
    ]);
    setEnCours(false);

    const trouves: Resultat[] = [
      ...(avions ?? []).map((avion) => ({ genre: "avion" as const, avion })),
      ...(bateaux ?? []).map((bateau) => ({ genre: "bateau" as const, bateau })),
    ];
    if (trouves.length === 1) return choisir(trouves[0]);
    if (trouves.length > 1) return setResultats(trouves);
    if (avions === null && bateaux === null) setMessage("La recherche a échoué. Réessaie dans un instant.");
    else setMessage("Aucun avion ni bateau trouvé.");
  }

  return (
    <form className="recherche" onSubmit={chercher} role="search">
      <input
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        placeholder="Vol, nom de bateau ou MMSI"
        aria-label="Rechercher un vol ou un bateau"
      />
      <button type="submit" disabled={enCours}>{enCours ? "…" : "Chercher"}</button>
      {message && <p className="recherche-message">{message}</p>}
      {resultats.length > 0 && (
        <ul className="recherche-resultats">
          {resultats.map((r) => (
            <li key={r.genre === "avion" ? `a-${r.avion.hex}` : `b-${r.bateau.mmsi}`}>
              <button type="button" onClick={() => choisir(r)}>
                {r.genre === "avion"
                  ? `✈ ${r.avion.indicatif || r.avion.hex} · ${r.avion.type ?? "avion"}`
                  : `⛴ ${r.bateau.nom ?? r.bateau.mmsi} · ${r.bateau.type ?? "bateau"}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
