import { NextResponse } from "next/server";
import { assertPermission, jsonError, requireActor } from "@/lib/api-auth";
import {
  addContractServer,
  ensureStoreHydrated,
  erpStore,
  recordInvoicePaymentServer,
} from "@/lib/server-store";

export async function GET(request: Request) {
  try {
    const actor = requireActor(request);
    assertPermission(actor.role, "canViewFinancials");
    await ensureStoreHydrated();
    return NextResponse.json({
      contracts: erpStore.contracts,
      invoices: erpStore.invoices,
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
    const contract = await addContractServer(body.contract, actor);
    return NextResponse.json({ contract }, { status: 201 });
  } catch (err) {
    return jsonError(err, "Contract creation failed");
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = requireActor(request);
    await ensureStoreHydrated();
    const body = await request.json();
    const invoice = await recordInvoicePaymentServer(body.invoiceId, Number(body.paymentAfn), actor, {
      method: body.paymentMethod,
      reference: body.paymentReference,
    });
    return NextResponse.json({ invoice });
  } catch (err) {
    return jsonError(err, "Invoice payment failed");
  }
}
