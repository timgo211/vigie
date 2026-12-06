"use client";
// Installe le service worker dès l'ouverture de l'appli (en ligne seulement,
// pas pendant le développement, pour ne pas garder d'anciennes pages en cache).
// Quand une nouvelle version de l'appli arrive (nouveau service worker), on
// recharge la page une fois pour l'afficher tout de suite.
import { useEffect } from "react";

export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const avaitUnServiceWorker = !!navigator.serviceWorker.controller;
    let recharge = false;
    const nouvelleVersion = () => {
      if (!avaitUnServiceWorker || recharge) return;
      recharge = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", nouvelleVersion);
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then((r) => r.update().catch(() => {}))
      .catch((e) => console.error("Service worker :", e));
    return () => navigator.serviceWorker.removeEventListener("controllerchange", nouvelleVersion);
  }, []);
  return null;
}
