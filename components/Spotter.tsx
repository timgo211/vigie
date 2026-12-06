"use client";
// Mode Spotter : noter ce qu'on a vu (avec photo), et retrouver son carnet.
import { badges } from "@/lib/badges.ts";
import { useEffect, useMemo, useState } from "react";
import { effacerObservation, enregistrerObservation, lireObservations, nouvelId, reduirePhoto, type Observation } from "@/lib/spotter.ts";

/** Ce qui est choisi sur la carte en ce moment (pour préremplir). */
export type ObjetCourant = { genre: Observation["genre"]; objet: string; libelle: string; details: string } | null;

type Props = {
  courant: ObjetCourant;
  moi: { latitude: number; longitude: number } | null;
  /** Le carnet a changé (pour mettre à jour les points sur la carte). */
  surChangement: (liste: Observation[]) => void;
  surVoir: (o: Observation) => void;
  surFermer: () => void;
};

const GENRES: [Observation["genre"], string][] = [["avion", "✈️ Avion"], ["bateau", "🚢 Bateau"], ["train", "🚆 Train"], ["autre", "✨ Autre"]];

function Vignette({ photo }: { photo: Blob }) {
  const url = useMemo(() => URL.createObjectURL(photo), [photo]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className="spotter-photo" />;
}

export default function Spotter({ courant, moi, surChangement, surVoir, surFermer }: Props) {
  const [liste, setListe] = useState<Observation[] | null>(null);
  const [edition, setEdition] = useState<Observation | null>(null);
  const [occupe, setOccupe] = useState(false);

  const recharger = () => lireObservations().then((l) => { setListe(l); surChangement(l); }).catch(() => setListe([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { recharger(); }, []);

  const nouvelle = () => setEdition({
    id: nouvelId(), date: Date.now(), genre: courant?.genre ?? "avion", objet: courant?.objet ?? null,
    libelle: courant?.libelle ?? "", details: courant?.details ?? "",
    latitude: moi?.latitude ?? null, longitude: moi?.longitude ?? null, note: "", photo: null,
  });

  const enregistrer = async () => {
    if (!edition) return;
    setOccupe(true);
    await enregistrerObservation({ ...edition, libelle: edition.libelle.trim() || "Sans nom" }).catch(() => {});
    setOccupe(false);
    setEdition(null);
    recharger();
  };

  return (
    <section className="filtres-plus spotter" aria-label="Carnet Spotter">
      <div className="autour-entete">
        <h2>📒 Carnet Spotter</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>

      {!edition && (
        <>
          <button type="button" className="filtre actif" onClick={nouvelle}>
            ＋ J&apos;ai vu {courant ? courant.libelle : "quelque chose"}
          </button>
          <p className="autour-note">Astuce : touche d&apos;abord un avion, un bateau ou un train sur la carte, son nom et ses infos seront déjà remplis. Tout reste sur ton téléphone.</p>
          {liste === null && <p className="autour-note">Chargement…</p>}
          {liste?.length === 0 && <p className="autour-note">Aucune observation pour l&apos;instant.</p>}
          <ul className="spotter-liste">
            {liste?.map((o) => (
              <li key={o.id}>
                {o.photo && <Vignette photo={o.photo} />}
                <div>
                  <strong>{GENRES.find(([g]) => g === o.genre)?.[1].split(" ")[0]} {o.libelle}</strong>
                  <small>{new Date(o.date).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}</small>
                  {o.details && <small>{o.details}</small>}
                  {o.note && <p>{o.note}</p>}
                  <div className="spotter-actions">
                    {o.latitude !== null && <button type="button" className="filtre" onClick={() => surVoir(o)}>📍 Voir sur la carte</button>}
                    <button type="button" className="filtre" onClick={() => setEdition(o)}>✏️</button>
                    <button type="button" className="filtre" onClick={() => effacerObservation(o.id).then(recharger)} aria-label="Effacer">🗑</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {liste && liste.length > 0 && <p className="autour-note">{liste.length} observation(s) · {new Set(liste.map((o) => o.libelle)).size} différentes</p>}
          {liste && (() => {
            const b = badges(liste);
            return (
              <details className="spotter-badges" open={liste.length === 0 ? undefined : true}>
                <summary>🏆 Défis et badges ({b.filter((x) => x.obtenu).length}/{b.length})</summary>
                <ul>
                  {b.map((x) => (
                    <li key={x.id} className={x.obtenu ? "obtenu" : ""} title={x.description}>
                      <span className="badge-emoji">{x.emoji}</span>
                      <span className="badge-texte">
                        <strong>{x.nom}</strong>
                        <small>{x.description}</small>
                        {!x.obtenu && <progress value={x.progres} max={x.objectif} aria-label={`${x.progres} sur ${x.objectif}`} />}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })()}
        </>
      )}

      {edition && (
        <div className="spotter-edition">
          <div className="autour-rayons" role="group" aria-label="Genre">
            {GENRES.map(([g, nom]) => (
              <button key={g} type="button" className={`filtre ${edition.genre === g ? "actif" : ""}`} onClick={() => setEdition({ ...edition, genre: g })}>{nom}</button>
            ))}
          </div>
          <label>Nom (vol, bateau, train…)
            <input type="text" value={edition.libelle} onChange={(e) => setEdition({ ...edition, libelle: e.target.value })} placeholder="ex. AFR1234" />
          </label>
          {edition.details && <p className="autour-note">{edition.details}</p>}
          <label>Note
            <textarea value={edition.note} onChange={(e) => setEdition({ ...edition, note: e.target.value })} rows={2} placeholder="Temps, lieu exact, souvenirs…" />
          </label>
          <label className="spotter-bouton-photo">
            📷 {edition.photo ? "Changer la photo" : "Ajouter une photo"}
            <input type="file" accept="image/*" capture="environment" hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setOccupe(true);
                const photo = await reduirePhoto(f).catch(() => null);
                setOccupe(false);
                if (photo) setEdition((x) => (x ? { ...x, photo } : x));
              }} />
          </label>
          {edition.photo && <Vignette photo={edition.photo} />}
          <p className="autour-note">
            {edition.latitude !== null ? `📍 Lieu : ${edition.latitude.toFixed(4)}, ${edition.longitude?.toFixed(4)}` : "Lieu inconnu (localisation non autorisée)."}
          </p>
          <div className="spotter-actions">
            <button type="button" className="filtre actif" disabled={occupe} onClick={enregistrer}>{occupe ? "…" : "Enregistrer"}</button>
            <button type="button" className="filtre" onClick={() => setEdition(null)}>Annuler</button>
          </div>
        </div>
      )}
    </section>
  );
}
