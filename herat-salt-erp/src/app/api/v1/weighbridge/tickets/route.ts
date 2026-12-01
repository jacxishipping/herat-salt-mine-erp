import { NextResponse } from "next/server";
import { HttpError, jsonError, requireActor } from "@/lib/api-auth";
import { addWeighbridgeTicketServer, ensureStoreHydrated, erpStore } from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    if (actor.role === "HSE_COMPLIANCE_OFFICER") {
      throw new HttpError(403, "RBAC: This role cannot view weighbridge tickets.");
    }
    await ensureStoreHydrated();
    return NextResponse.json({ tickets: erpStore.weighbridgeTickets });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const ticket = await addWeighbridgeTicketServer(body.ticket, actor);
    return NextResponse.json({ ticket }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Invalid ticket payload");
  }
}
