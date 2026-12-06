"use client";
// Barre de recherche : trouver un vol par son indicatif (ex. AFR1234).
import { useState, type FormEvent } from "react";
import type { Avion } from "@/lib/avions.ts";

type Props = {
  surAvionTrouve: (avion: Avion) => void;
};

export default function RechercheVol({ surAvionTrouve }: Props) {
  const [texte, setTexte] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function chercher(e: FormEvent) {
    e.preventDefault(); // Empêche le rechargement de la page.
    if (!texte.trim()) return;
    setEnCours(true);
    setMessage(null);
    try {
      const reponse = await fetch(`/api/aircraft?callsign=${encodeURIComponent(texte)}`);
      const donnees = await reponse.json();
      if (!reponse.ok) throw new Error(donnees.erreur);
      const avion: Avion | undefined = donnees.avions[0];
      if (avion) surAvionTrouve(avion);
      else setMessage("Aucun vol en l'air avec cet indicatif.");
    } catch (e) {
      setMessage(e instanceof Error && e.message ? e.message : "La recherche a échoué.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <form className="recherche" onSubmit={chercher} role="search">
      <input
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        placeholder="Indicatif de vol (ex. AFR1234)"
        aria-label="Indicatif de vol"
      />
      <button type="submit" disabled={enCours}>{enCours ? "…" : "Chercher"}</button>
      {message && <p className="recherche-message">{message}</p>}
    </form>
  );
}
