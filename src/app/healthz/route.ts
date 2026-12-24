import { NextResponse } from "next/server";
import { getDb } from "../../shared/db/instance";

export const dynamic = "force-dynamic";

/** For the external availability check: «ok» and the database state only, no data and no error details. */
export async function GET() {
  try {
    getDb().$client.prepare("SELECT 1").get();
    return NextResponse.json({ status: "ok", db: "ok" });
  } catch {
    return NextResponse.json({ status: "error", db: "unavailable" }, { status: 503 });
  }
}
