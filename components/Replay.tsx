"use client";
// Replay des 24 dernières heures autour du lieu de veille (une photo toutes les 5 min).
import { useEffect, useRef, useState } from "react";
import type { Instantane } from "@/lib/replay.ts";
import { ecrire, lire } from "@/lib/memoire-appareil.ts";

type Lieu = { latitude: number; longitude: number };

type Props = {
  /** Le lieu de veille du site (enregistré automatiquement), ou null. */
  lieuVeille: Lieu | null;
  /** Le centre de la carte, pour enregistrer un nouveau lieu. */
  centreCarte: () => Lieu | null;
  /** La photo à dessiner sur la carte (null = replay fermé). */
  surInstantane: (i: Instantane | null) => void;
  surFermer: () => void;
};

export default function Replay({ lieuVeille, centreCarte, surInstantane, surFermer }: Props) {
  // Le lieu choisi pour le replay (gardé sur le téléphone), sinon celui de la veille.
  const [lieuChoisi, setLieuChoisi] = useState<Lieu | null>(() => lire<Lieu | null>("vigie-replay-lieu", null));
  const lieu = lieuChoisi ?? lieuVeille;
  const [note, setNote] = useState<string | null>(null);
  const [liste, setListe] = useState<Instantane[] | null>(null);
  const [index, setIndex] = useState(0);
  const [lecture, setLecture] = useState(false);
  const surInstantaneRef = useRef(surInstantane);
  surInstantaneRef.current = surInstantane;

  const enregistrerIci = async () => {
    const c = centreCarte();
    if (!c) return;
    const nouveau = { latitude: Number(c.latitude.toFixed(2)), longitude: Number(c.longitude.toFixed(2)) };
    setNote("Enregistrement…");
    const r = await fetch("/api/replay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...nouveau, rayonKm: 30 }) }).catch(() => null);
    if (!r?.ok) return setNote("Impossible d'enregistrer ce lieu pour l'instant.");
    if (lieuChoisi && (lieuChoisi.latitude !== nouveau.latitude || lieuChoisi.longitude !== nouveau.longitude)) {
      fetch(`/api/replay?lat=${lieuChoisi.latitude}&lon=${lieuChoisi.longitude}`, { method: "DELETE" }).catch(() => {});
    }
    ecrire("vigie-replay-lieu", nouveau);
    setLieuChoisi(nouveau);
    setListe(null);
    setNote("C'est noté : une photo de ce lieu (30 km autour) sera prise toutes les 5 minutes. Reviens dans quelques heures !");
  };

  const latLieu = lieu?.latitude, lonLieu = lieu?.longitude;
  useEffect(() => {
    if (latLieu === undefined || lonLieu === undefined) return;
    const lieu = { latitude: latLieu, longitude: lonLieu };
    fetch(`/api/replay?lat=${lieu.latitude}&lon=${lieu.longitude}`).then((r) => r.json())
      .then((d: { instantanes?: Instantane[] }) => { const l = d.instantanes ?? []; setListe(l); setIndex(Math.max(0, l.length - 1)); })
      .catch(() => setListe([]));
  }, [latLieu, lonLieu]);

  // Dessiner la photo choisie ; tout effacer en fermant.
  useEffect(() => { surInstantaneRef.current(liste?.[index] ?? null); }, [liste, index]);
  useEffect(() => () => surInstantaneRef.current(null), []);

  // Lecture : une photo (5 min) toutes les 0,4 s, soit 24 h en 2 minutes environ.
  useEffect(() => {
    if (!lecture || !liste) return;
    const minuteur = setInterval(() => setIndex((i) => {
      if (i >= liste.length - 1) { setLecture(false); return i; }
      return i + 1;
    }), 400);
    return () => clearInterval(minuteur);
  }, [lecture, liste]);

  const photo = liste?.[index];
  return (
    <section className="filtres-plus replay" aria-label="Replay 24 heures">
      <div className="autour-entete">
        <h2>⏪ Replay 24 h</h2>
        <button className="fiche-fermer" onClick={surFermer} aria-label="Fermer">×</button>
      </div>
      <p className="autour-note">
        {lieu
          ? `Lieu enregistré : ${lieu.latitude.toFixed(2)}, ${lieu.longitude.toFixed(2)} (${lieuChoisi ? "choisi par toi" : "ton lieu de veille"}).`
          : "Aucun lieu enregistré. Vigie ne peut pas remonter le temps : elle prend une photo toutes les 5 minutes d'un lieu que tu choisis."}
      </p>
      <button type="button" className="filtre" onClick={enregistrerIci}>📍 Enregistrer le centre de la carte{lieu ? " à la place" : ""}</button>
      {note && <p className="autour-note">{note}</p>}
      {lieu && liste === null && <p className="autour-note">Chargement…</p>}
      {lieu && liste?.length === 0 && <p className="autour-note">Rien d&apos;enregistré pour l&apos;instant : une photo est prise toutes les 5 minutes tant que la veille est active.</p>}
      {photo && liste && (
        <>
          <p className="replay-heure">
            {new Date(photo.t).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" })}
            <small> · {photo.a.length} avions, {photo.b.length} bateaux, {photo.tr.length} trains</small>
          </p>
          <input type="range" min={0} max={liste.length - 1} value={index} onChange={(e) => { setLecture(false); setIndex(Number(e.target.value)); }} aria-label="Moment" className="replay-curseur" />
          <div className="spotter-actions">
            <button type="button" className="filtre actif" onClick={() => { if (index >= liste.length - 1) setIndex(0); setLecture((x) => !x); }}>{lecture ? "⏸ Pause" : "▶ Lecture"}</button>
            <button type="button" className="filtre" onClick={() => setIndex((i) => Math.max(0, i - 12))}>−1 h</button>
            <button type="button" className="filtre" onClick={() => setIndex((i) => Math.min(liste.length - 1, i + 12))}>+1 h</button>
          </div>
          <p className="autour-note">Les points violets sont la position enregistrée à ce moment-là (une photo toutes les 5 minutes, 30 km autour du lieu enregistré).</p>
        </>
      )}
    </section>
  );
}
