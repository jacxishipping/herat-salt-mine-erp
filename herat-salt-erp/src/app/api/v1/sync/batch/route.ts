import { NextResponse } from "next/server";
import { jsonError, requireActor } from "@/lib/api-auth";
import { ensureStoreHydrated, syncBatchServer } from "@/lib/server-store";

export async function POST(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const result = await syncBatchServer(body, actor);
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err, "Batch sync failed");
  }
}
