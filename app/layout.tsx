// Cadre commun à toutes les pages (langue, titre, styles).
import type { Metadata, Viewport } from "next";
import "./globals.css";
import ServiceWorker from "@/components/ServiceWorker";
import { SCRIPT_THEME } from "@/lib/theme.ts";

export const metadata: Metadata = {
  title: "Vigie",
  description: "Les avions, les bateaux et les trains autour de toi, en direct.",
  // Pour l'iPhone : icône de l'écran d'accueil et ouverture en plein écran.
  icons: { icon: "/icone-192.png", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "Vigie", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Couleur de la barre du téléphone quand l'appli est ouverte.
  themeColor: "#1f2937",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning : le script ajoute la classe "sombre" avant React.
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* Thème clair ou sombre appliqué tout de suite (pas d'éclair blanc). */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_THEME }} />
      </head>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
