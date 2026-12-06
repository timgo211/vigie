// Le "manifeste" de l'appli : ce qui permet de l'installer sur le téléphone
// (nom, icône, couleurs, ouverture en plein écran sans barre du navigateur).
// Next.js le sert automatiquement à l'adresse /manifest.webmanifest.
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vigie",
    short_name: "Vigie",
    description: "Les avions, les bateaux et les trains autour de toi, en direct.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#1f2937",
    theme_color: "#1f2937",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // "maskable" : Android peut arrondir ou recadrer l'icône (le dessin reste au centre).
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
