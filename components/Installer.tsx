"use client";
// Bouton "Installer" : apparaît seulement quand le navigateur propose
// d'installer Vigie (Chrome sur Android et ordinateur). Sur iPhone, il n'y a
// pas de bouton possible : on passe par Partager → « Sur l'écran d'accueil ».
import { useEffect, useState } from "react";
import { dansLAppli } from "@/lib/appli.ts";

/** L'événement que Chrome envoie quand l'appli peut être installée. */
type DemandeInstallation = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export default function Installer() {
  const [demande, setDemande] = useState<DemandeInstallation | null>(null);

  useEffect(() => {
    const surProposition = (e: Event) => {
      e.preventDefault(); // On garde la proposition pour notre propre bouton.
      setDemande(e as DemandeInstallation);
    };
    const surInstallee = () => setDemande(null);
    window.addEventListener("beforeinstallprompt", surProposition);
    window.addEventListener("appinstalled", surInstallee);
    return () => {
      window.removeEventListener("beforeinstallprompt", surProposition);
      window.removeEventListener("appinstalled", surInstallee);
    };
  }, []);

  // Déjà dans l'appli Android : rien à installer.
  if (!demande || dansLAppli()) return null;
  return (
    <button
      type="button"
      className="filtre"
      onClick={async () => {
        await demande.prompt();
        await demande.userChoice;
        setDemande(null); // Une proposition ne sert qu'une fois.
      }}
    >
      📲 Installer
    </button>
  );
}
