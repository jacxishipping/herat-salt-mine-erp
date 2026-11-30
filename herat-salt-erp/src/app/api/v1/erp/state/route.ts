import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { projectStateForRole } from "@/lib/project-state";
import {
  ensureStoreHydrated,
  erpStore,
  setExchangeRateServer,
} from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    return NextResponse.json(projectStateForRole(erpStore, actor.role));
  } catch (err) {
    return jsonError(err, "Failed to load ERP state");
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = requireActor(request);
    const body = await request.json();
    const usdToAfn = await setExchangeRateServer(Number(body.usdToAfn), actor);
    return NextResponse.json({ usdToAfn });
  } catch (err) {
    return jsonError(err, "FX update failed");
  }
}
