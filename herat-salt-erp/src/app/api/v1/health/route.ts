import { NextResponse } from "next/server";
import { checkPostgresHealth } from "@/lib/db";

export async function GET() {
  const db = await checkPostgresHealth();
  // A health check that always says OK is worse than none: the container stays
  // "healthy" while every write fails. Report degraded when the database the
  // app depends on is unreachable.
  const healthy = db.connected;
  return NextResponse.json(
    {
      status: healthy ? "OK" : "DEGRADED",
      service: "herat-salt-erp",
      database: db,
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 }
  );
}
