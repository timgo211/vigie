"use client";
// Installe le service worker dès l'ouverture de l'appli (en ligne seulement,
// pas pendant le développement, pour ne pas garder d'anciennes pages en cache).
import { useEffect } from "react";

export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((e) => console.error("Service worker :", e));
  }, []);
  return null;
}
