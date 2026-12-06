// Fonction Netlify : inscrire ou désinscrire un téléphone à la veille
// (alertes appli fermée). Adresse : /.netlify/functions/inscription-veille
// (adresse par défaut de Netlify, que le serveur Next.js n'intercepte jamais).
import { inscriptionVeille } from "../../lib/inscription-veille.ts";

export default async (requete: Request) => inscriptionVeille(requete);
