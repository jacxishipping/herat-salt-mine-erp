import { NextResponse } from "next/server";
import { checkPostgresHealth } from "@/lib/db";
import { getPgSyncStatus } from "@/lib/pg-mirror";

export async function GET() {
  const db = await checkPostgresHealth();
  const synchronization = getPgSyncStatus();
  return NextResponse.json({
    status: synchronization.lastError ? "DEGRADED" : "OK",
    service: "herat-salt-erp",
    database: db,
    synchronization,
    timestamp: new Date().toISOString(),
  });
}
