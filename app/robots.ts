// /robots.txt : les outils de lecture automatique peuvent lire le site (rien de privé ici).
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/" }] };
}
