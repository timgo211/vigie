// Photo libre (Wikimedia Commons) d'un bateau ou d'un train, avec son auteur et sa licence.
"use client";
import { useEffect, useState } from "react";
import type { PhotoLibre as Photo } from "@/lib/photos-libres.ts";

type Props = {
  /** Adresse /api/photo?… (null : rien à chercher pour l'instant). */
  adresse: string | null;
  alt: string;
  /** Photo de secours sans auteur connu (ex. celle d'Open Waters), affichée si Commons n'a rien. */
  secours?: string | null;
  /** Texte ajouté au crédit (« photo du type de train, pas de ce train précis »). */
  note?: string;
};

export default function PhotoLibre({ adresse, alt, secours, note }: Props) {
  const [photo, setPhoto] = useState<{ adresse: string; photo: Photo | null } | null>(null);

  useEffect(() => {
    if (!adresse) return;
    let annule = false;
    fetch(adresse)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { photo?: Photo | null } | null) => { if (!annule) setPhoto({ adresse, photo: d?.photo ?? null }); })
      .catch(() => { if (!annule) setPhoto({ adresse, photo: null }); });
    return () => { annule = true; };
  }, [adresse]);

  const p = photo?.adresse === adresse ? photo.photo : null;
  if (p) {
    const credit = [p.auteur ? `© ${p.auteur}` : null, p.licence, "Wikimedia Commons"].filter(Boolean).join(" · ");
    return (
      <a className="vol-photo" href={p.page} target="_blank" rel="noreferrer" title={`Photo choisie d'après : ${p.sujet}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.url} alt={alt} loading="lazy" />
        <span>{credit}{note ? ` · ${note}` : ""}</span>
      </a>
    );
  }
  // Pas (encore) de photo Commons : celle de secours, une fois la recherche terminée.
  if (secours && (!adresse || photo?.adresse === adresse)) {
    return (
      <a className="vol-photo" href={secours} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={secours} alt={alt} loading="lazy" />
        <span>Photo : Wikimedia Commons</span>
      </a>
    );
  }
  return null;
}
