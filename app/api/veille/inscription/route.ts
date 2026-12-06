// /api/veille/inscription : allumer (POST) ou arrêter (DELETE) la veille d'un téléphone.
import { inscriptionVeille } from "@/lib/inscription-veille.ts";

export const dynamic = "force-dynamic";

export const POST = (requete: Request) => inscriptionVeille(requete);
export const DELETE = (requete: Request) => inscriptionVeille(requete);
