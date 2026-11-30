import { NextResponse } from "next/server";
import { HttpError, jsonError, requireActor } from "@/lib/api-auth";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import {
  addAttendanceServer,
  addPpeIssuanceServer,
  ensureStoreHydrated,
  erpStore,
} from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    const perms = ROLE_PERMISSIONS[actor.role];
    if (!perms.canLogHse && !perms.canManagePayroll && !perms.canCreateExtractionLog) {
      throw new HttpError(403, "RBAC: This role cannot view attendance.");
    }
    await ensureStoreHydrated();
    return NextResponse.json({
      attendanceRecords: erpStore.attendanceRecords,
      ppeIssuances: perms.canLogHse ? erpStore.ppeIssuances : [],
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
    if (body.ppe) {
      const ppe = await addPpeIssuanceServer(body.ppe, actor);
      return NextResponse.json({ ppe }, { status: 201 });
    }
    const attendance = await addAttendanceServer(body.attendance, actor);
    return NextResponse.json({ attendance }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Attendance/PPE failed");
  }
}
