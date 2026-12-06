// /api/veille/cle : la clé publique dont le navigateur a besoin pour s'abonner.
import { NextResponse } from "next/server";
import { clesVapid, veilleConfiguree } from "@/lib/push.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await veilleConfiguree())) {
    return NextResponse.json({ erreur: "Les alertes appli fermée ne sont pas encore configurées sur le serveur." }, { status: 503 });
  }
  return NextResponse.json({ cle: (await clesVapid())!.publicKey });
}
