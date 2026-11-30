import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import {
  addFinancialEntryServer,
  ensureStoreHydrated,
  erpStore,
  updateRoyaltyStatusServer,
} from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    assertPermission(actor.role, "canViewFinancials");
    await ensureStoreHydrated();
    return NextResponse.json({
      customers: erpStore.customers,
      financialLedger: erpStore.financialLedger,
      mompRoyalties: erpStore.mompRoyalties,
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
    const entry = await addFinancialEntryServer(body.entry, actor);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Finance entry failed");
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const royalty = await updateRoyaltyStatusServer(body.royaltyId, body.status, actor);
    return NextResponse.json({ royalty });
  } catch (err) {
    return jsonError(err, "Royalty update failed");
  }
}
