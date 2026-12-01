import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import { getPgPool } from "@/lib/db";
import { erpStore } from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    assertPermission(actor.role, "canViewAuditLogs");
    const pool = getPgPool();
    if (!pool) {
      return NextResponse.json({ auditLogs: erpStore.auditLogs.slice(0, 500) });
    }

    const result = await pool.query(
      `SELECT a.id::text AS id, a.table_name AS "tableName",
              a.record_id AS "recordRef", a.action,
              COALESCE(u.full_name, 'System') AS "actorName",
              u.role AS "actorRole", a.created_at AS "createdAt"
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 500`
    );
    return NextResponse.json({
      auditLogs: result.rows.map((row) => ({
        ...row,
        summary: `Database ${String(row.action).toLowerCase()} recorded.`,
        createdAt: new Date(row.createdAt).toISOString(),
      })),
    });
  } catch (error) {
    return jsonError(error, "Failed to load audit logs");
  }
}
