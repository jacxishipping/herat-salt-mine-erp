import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import { addExtractionLogServer, ensureStoreHydrated, erpStore } from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    if (actor.role === "WEIGHBRIDGE_CLERK") {
      assertPermission(actor.role, "canCreateExtractionLog");
    }
    await ensureStoreHydrated();
    return NextResponse.json({
      extractionLogs: actor.role === "WEIGHBRIDGE_CLERK" ? [] : erpStore.extractionLogs,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const log = await addExtractionLogServer(body.log, actor);
    return NextResponse.json({ log }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Invalid extraction log");
  }
}
