import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { ensureStoreHydrated } from "@/lib/server-store";
import {
  refreshSettingsStore,
  saveCompanySettings,
  saveCustomerSettings,
  saveOperatorSettings,
  saveTranslationSettings,
  saveWarehouseSettings,
  saveZoneSettings,
  settingsSnapshot,
} from "@/lib/settings-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    if (actor.role !== "MINE_OWNER") {
      return NextResponse.json({ error: "RBAC: Only the mine owner can open settings." }, { status: 403 });
    }
    await ensureStoreHydrated();
    await refreshSettingsStore();
    return NextResponse.json(settingsSnapshot());
  } catch (err) {
    return jsonError(err, "Failed to load settings");
  }
}

export async function POST(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const section = String(body.section || "");
    if (section === "company") {
      const saved = await saveCompanySettings(actor, body);
      return NextResponse.json(saved);
    }
    if (section === "translations") {
      return NextResponse.json({ translationCatalog: await saveTranslationSettings(actor, body.catalog) });
    }
    if (section === "zone") return NextResponse.json({ zone: await saveZoneSettings(actor, body) });
    if (section === "warehouse") {
      return NextResponse.json({ warehouse: await saveWarehouseSettings(actor, body) });
    }
    if (section === "customer") {
      return NextResponse.json({ customer: await saveCustomerSettings(actor, body) });
    }
    if (section === "operator") {
      return NextResponse.json({ operator: await saveOperatorSettings(actor, body) });
    }
    return NextResponse.json({ error: "Unknown settings section." }, { status: 400 });
  } catch (err) {
    return jsonError(err, "Settings update failed");
  }
}
