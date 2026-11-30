import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import {
  addAttendanceServer,
  addExtractionLogServer,
  addHseIncidentServer,
  addWeighbridgeTicketServer,
  ensureStoreHydrated,
} from "@/lib/server-store";
import {
  AttendanceRecord,
  ExtractionLog,
  HseIncident,
  WeighbridgeTicket,
} from "@/types/erp";

export async function POST(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const perms = ROLE_PERMISSIONS[actor.role];
    const skipped: string[] = [];

    const tickets = (body.tickets as WeighbridgeTicket[]) || [];
    const extractions = (body.extractions as ExtractionLog[]) || [];
    const attendance = (body.attendance as AttendanceRecord[]) || [];
    const hse = (body.hse as HseIncident[]) || [];

    if (tickets.length && !perms.canCreateWeighbridge) skipped.push("tickets");
    if (extractions.length && !perms.canCreateExtractionLog) skipped.push("extractions");
    if (
      attendance.length &&
      !perms.canLogHse &&
      !perms.canManagePayroll &&
      !perms.canCreateExtractionLog
    ) {
      skipped.push("attendance");
    }
    if (hse.length && !perms.canLogHse) skipped.push("hse");

    const syncedTicketSyncIds: string[] = [];
    const syncedExtractionSyncIds: string[] = [];
    const syncedAttendanceSyncIds: string[] = [];
    const syncedHseSyncIds: string[] = [];

    if (!skipped.includes("tickets")) {
      for (const ticket of tickets) {
        await addWeighbridgeTicketServer(ticket, actor);
        syncedTicketSyncIds.push(ticket.clientSyncId);
      }
    }
    if (!skipped.includes("extractions")) {
      for (const log of extractions) {
        await addExtractionLogServer(log, actor);
        syncedExtractionSyncIds.push(log.clientSyncId);
      }
    }
    if (!skipped.includes("attendance")) {
      for (const record of attendance) {
        addAttendanceServer(record, actor);
        syncedAttendanceSyncIds.push(record.clientSyncId);
      }
    }
    if (!skipped.includes("hse")) {
      for (const incident of hse) {
        addHseIncidentServer(incident, actor);
        if (incident.clientSyncId) syncedHseSyncIds.push(incident.clientSyncId);
      }
    }

    return NextResponse.json({
      syncedTicketSyncIds,
      syncedExtractionSyncIds,
      syncedAttendanceSyncIds,
      syncedHseSyncIds,
      skipped,
    });
  } catch (err) {
    return jsonError(err, "Batch sync failed");
  }
}
