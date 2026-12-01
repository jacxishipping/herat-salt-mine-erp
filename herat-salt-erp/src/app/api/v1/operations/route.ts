import { NextResponse } from "next/server";
import { assertPermission, HttpError, jsonError, requireActor } from "@/lib/api-auth";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { runOperation } from "@/lib/operations-store";
import { ensureStoreHydrated } from "@/lib/server-store";

const FINANCE = new Set([
  "sale",
  "customer",
  "contract",
  "expense",
  "bill",
  "pay-bill",
  "journal",
  "gov",
  "gov-pay",
]);
const PROCESS = new Set(["qc"]);
const INVENTORY = new Set(["consumable", "consumable-adjust"]);
const EXPORTS = new Set(["export", "export-advance"]);
const PAYROLL = new Set(["labor", "advance", "pay-salary", "pay-all"]);

export async function POST(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    if (FINANCE.has(action)) assertPermission(actor.role, "canManageFinance");
    else if (PROCESS.has(action)) assertPermission(actor.role, "canManageProcessing");
    else if (INVENTORY.has(action)) assertPermission(actor.role, "canManageInventory");
    else if (EXPORTS.has(action)) {
      const perms = ROLE_PERMISSIONS[actor.role];
      if (!perms.canCreateWeighbridge && !perms.canManageFinance) {
        throw new HttpError(403, "RBAC: This role cannot perform that action.");
      }
    }
    else if (PAYROLL.has(action)) {
      assertPermission(actor.role, "canManagePayroll");
      if (action !== "labor") assertPermission(actor.role, "canManageFinance");
    } else {
      return NextResponse.json({ error: "Unknown operation." }, { status: 400 });
    }
    const message = await runOperation(actor, body);
    return NextResponse.json({ ok: true, message });
  } catch (err) {
    return jsonError(err, "The operation could not be saved.");
  }
}
