import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { addHseIncidentServer, ensureStoreHydrated, erpStore } from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    const perms = ROLE_PERMISSIONS[actor.role];
    if (!perms.canLogHse && !perms.canManagePayroll) {
      assertPermission(actor.role, "canLogHse");
    }
    await ensureStoreHydrated();
    return NextResponse.json({
      payrollRecords: perms.canManagePayroll ? erpStore.payrollRecords : [],
      hseIncidents: perms.canLogHse ? erpStore.hseIncidents : [],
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
    const incident = await addHseIncidentServer(body.incident, actor);
    return NextResponse.json({ incident }, { status: 201 });
  } catch (err) {
    return jsonError(err, "HSE incident failed");
  }
}
