// /api/etat : le voyant de panne de chaque source de données.
import { NextResponse } from "next/server";
import { tableauSources } from "@/lib/etat-sources.ts";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ sources: tableauSources(), maintenant: Date.now() });
}
