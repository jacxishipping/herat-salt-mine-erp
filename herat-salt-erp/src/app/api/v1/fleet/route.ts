import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { ensureStoreHydrated, erpStore, logFleetMaintenanceServer } from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    if (actor.role === "WEIGHBRIDGE_CLERK") {
      return NextResponse.json({ fleetAssets: [] });
    }
    await ensureStoreHydrated();
    return NextResponse.json({ fleetAssets: erpStore.fleetAssets });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const asset = await logFleetMaintenanceServer(
      body.assetId,
      body.action,
      Number(body.downtimeDeltaHrs || 0),
      body.note || "",
      actor
    );
    return NextResponse.json({ asset });
  } catch (err) {
    return jsonError(err, "Fleet update failed");
  }
}
