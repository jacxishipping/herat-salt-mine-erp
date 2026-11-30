import test from "node:test";
import assert from "node:assert/strict";
import { fakePool, fixture, loadSources, owner, ticket } from "./helpers/source-loader.mjs";

const operations = [
  ["credit sale", { action: "sale", customerName: "Test Wholesaler", saltGrade: "INDUSTRIAL_RAW_ROCK", quantityMt: 1, unitPriceAfn: 100, payment: "CREDIT" }],
  ["cash sale", { action: "sale", customerName: "Test Wholesaler", saltGrade: "INDUSTRIAL_RAW_ROCK", quantityMt: 1, unitPriceAfn: 100, payment: "CASH" }],
  ["supplier bill", { action: "bill", supplierName: "Test Supplier", amountAfn: 100 }],
  ["bill settlement", { action: "pay-bill", billNumber: "AP-TEST-1", paymentRef: "HW-TEST" }],
  ["mine expense", { action: "expense", amountAfn: 100 }],
  ["manual journal", { action: "journal", debitAccountCode: "5000", creditAccountCode: "1000", amountAfn: 100, memo: "Test journal" }],
  ["government payment", { action: "gov-pay", obligationCode: "GOV-TEST-1", amountAfn: 100 }],
  ["salary advance", { action: "advance", employeeCode: "EMP-TEST-1" }],
  ["salary payment", { action: "pay-salary", employeeCode: "EMP-TEST-1" }],
  ["bulk payroll", { action: "pay-all" }],
  ["export freight", { action: "export-advance", shipmentCode: "EXP-TEST-1" }],
  ["store restock", { action: "consumable-adjust", skuCode: "STR-TEST-1", direction: "restock" }],
];

for (const [name, body] of operations) {
  test(`${name}: journal failure rolls back database and leaves local state untouched`, async () => {
    const pool = fakePool({ failOn: /INSERT INTO journal_lines/ });
    const source = loadSources({ pool });
    const { erpStore } = source.load("lib/server-store.ts");
    const before = JSON.stringify(erpStore);
    const { runOperation } = source.load("lib/operations-store.ts");
    await assert.rejects(runOperation(owner, body), /Injected database failure/);
    assert.equal(JSON.stringify(erpStore), before);
    assert.equal(source.writes.length, 0);
    assert.ok(pool.calls.some((call) => call.sql === "BEGIN"));
    assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
    assert.equal(pool.released, 1);
    assert.ok(!pool.calls.some((call) => call.sql === "COMMIT"));
    assert.ok(!pool.calls.some((call) => call.scope === "pool" && /^INSERT INTO (?!chart_of_accounts)/.test(call.sql)));
  });

  test(`${name}: commits balanced accounting before publishing local state`, async () => {
    const pool = fakePool();
    const source = loadSources({ pool });
    const { erpStore } = source.load("lib/server-store.ts");
    const { runOperation } = source.load("lib/operations-store.ts");
    const message = await runOperation(owner, body);
    assert.ok(message.length > 0);
    assert.equal(pool.calls.at(-1).sql, "COMMIT");
    assert.equal(pool.released, 1);
    assert.equal(erpStore.journals.length, 1);
    assert.equal(erpStore.glAccounts.reduce((sum, account) => sum + account.debitAfn - account.creditAfn, 0), 0);
    assert.equal(source.writes.length, 1);
  });
}

for (const action of ["pay-bill", "pay-salary", "pay-all"]) {
  test(`${action}: a stale local unpaid record cannot be paid twice`, async () => {
    const pool = fakePool({ alreadyPaid: true });
    const source = loadSources({ pool });
    const { runOperation } = source.load("lib/operations-store.ts");
    await assert.rejects(runOperation(owner, { action, billNumber: "AP-TEST-1", paymentRef: "HW-TEST", employeeCode: "EMP-TEST-1" }), /already paid/);
    assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
    assert.ok(!pool.calls.some((call) => call.sql.startsWith("INSERT INTO financial_ledger")));
  });
}

test("an expense ledger failure rolls back the already inserted expense and journal", async () => {
  const pool = fakePool({ failOn: /INSERT INTO financial_ledger/ });
  const source = loadSources({ pool });
  const { erpStore } = source.load("lib/server-store.ts");
  const before = JSON.stringify(erpStore);
  await assert.rejects(source.load("lib/operations-store.ts").runOperation(owner, { action: "expense", amountAfn: 100 }), /Injected database failure/);
  assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
  assert.equal(JSON.stringify(erpStore), before);
});

test("invoice settlement records only the database outstanding amount and refreshes stale local totals", async () => {
  const pool = fakePool({ invoicePaid: 60 });
  const source = loadSources({ pool });
  const store = source.load("lib/server-store.ts");
  const invoice = await store.recordInvoicePaymentServer("invoice-1", 100, owner);
  assert.equal(invoice.paidAfn, 100);
  assert.equal(invoice.status, "PAID");
  assert.equal(store.erpStore.financialLedger[0].amount, 40);
  assert.equal(store.erpStore.journals[0].amountAfn, 40);
  assert.equal(store.erpStore.customers[0].outstandingAfn, 0);
  assert.equal(pool.calls.at(-1).sql, "COMMIT");
  assert.ok(pool.calls.some((call) => call.sql.includes("FOR UPDATE")));
});

for (const failOn of [/INSERT INTO financial_ledger/, /INSERT INTO journal_lines/, /^COMMIT$/]) {
  test(`invoice settlement rolls back without changing local balances on ${failOn}`, async () => {
    const pool = fakePool({ failOn });
    const source = loadSources({ pool });
    const store = source.load("lib/server-store.ts");
    const before = JSON.stringify(store.erpStore);
    await assert.rejects(store.recordInvoicePaymentServer("invoice-1", 100, owner), /Injected database failure/);
    assert.equal(JSON.stringify(store.erpStore), before);
    assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
    assert.equal(source.writes.length, 0);
  });
}

test("paid and voided database invoices cannot receive another payment", async () => {
  for (const options of [{ invoicePaid: 100 }, { invoiceStatus: "VOIDED" }]) {
    const pool = fakePool(options);
    const source = loadSources({ pool });
    const store = source.load("lib/server-store.ts");
    await assert.rejects(store.recordInvoicePaymentServer("invoice-1", 100, owner), /already paid|voided/);
    assert.ok(!pool.calls.some((call) => call.sql.startsWith("INSERT INTO financial_ledger")));
  }
});

test("local invoice settlement caps an overpayment and rejects a repeat", async () => {
  const source = loadSources();
  const store = source.load("lib/server-store.ts");
  await store.recordInvoicePaymentServer("invoice-1", 150, owner);
  assert.equal(store.erpStore.financialLedger[0].amount, 100);
  await assert.rejects(store.recordInvoicePaymentServer("invoice-1", 1, owner), /already paid/);
  assert.equal(store.erpStore.financialLedger.length, 1);
  assert.equal(store.erpStore.financialLedger[0].method, "CASH");
  assert.equal(store.erpStore.journals[0].debitAccountCode, "1000");
});

for (const [method, account, field] of [["BANK_TRANSFER", "1010", "bankRef"], ["HAWALA", "1020", "hawalaCode"]]) {
  test(`invoice settlement records the selected ${method} account and reference`, async () => {
    const store = loadSources({ pool: fakePool() }).load("lib/server-store.ts");
    await assert.rejects(store.recordInvoicePaymentServer("invoice-1", 100, owner, { method }), /Payment reference/);
    await store.recordInvoicePaymentServer("invoice-1", 100, owner, { method, reference: "TEST-PAYMENT-REF" });
    assert.equal(store.erpStore.financialLedger[0].method, method);
    assert.equal(store.erpStore.financialLedger[0][field], "TEST-PAYMENT-REF");
    assert.equal(store.erpStore.journals[0].debitAccountCode, account);
  });
}

const processing = { intakeTonnageMt: 10, outputTonnageMt: 8, saltGrade: "REFINED_IODIZED_25KG", iodinePpm: 40, moistureAfterPct: 0.5, warehouseId: "wh-1" };

test("processing consumes raw salt and adds finished output without creating mass", async () => {
  const store = loadSources().load("lib/server-store.ts");
  const batch = await store.addProcessingBatchServer(processing, owner);
  assert.equal(batch.shrinkageMt, 2);
  assert.equal(store.erpStore.warehouseStock[0].quantityMt, 90);
  assert.equal(store.erpStore.warehouseStock[1].quantityMt, 13);
});

test("processing rejects insufficient raw stock without changing any records", async () => {
  const store = loadSources().load("lib/server-store.ts");
  const before = JSON.stringify(store.erpStore);
  await assert.rejects(store.addProcessingBatchServer({ ...processing, intakeTonnageMt: 101 }, owner), /Insufficient raw stock/);
  assert.equal(JSON.stringify(store.erpStore), before);
});

test("processing database failure rolls back stock movements and the batch", async () => {
  const pool = fakePool({ failOn: /INSERT INTO processing_batches/ });
  const source = loadSources({ pool });
  const store = source.load("lib/server-store.ts");
  const before = JSON.stringify(store.erpStore);
  await assert.rejects(store.addProcessingBatchServer(processing, owner), /Injected database failure/);
  assert.equal(JSON.stringify(store.erpStore), before);
  assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
});

test("processing refreshes cached quantities from the committed database stock", async () => {
  const pool = fakePool({ respond: (sql) => {
    if (sql.startsWith("SELECT quantity_mt")) return { rows: [{ quantity_mt: 60 }] };
    if (sql.startsWith("INSERT INTO warehouse_stock")) return { rows: [{ quantity_mt: 20 }] };
  } });
  const store = loadSources({ pool }).load("lib/server-store.ts");
  await store.addProcessingBatchServer(processing, owner);
  assert.equal(store.erpStore.warehouseStock[0].quantityMt, 50);
  assert.equal(store.erpStore.warehouseStock[1].quantityMt, 20);
});

test("a warehouse transfer failure rolls back both stock movements without publishing", async () => {
  const state = fixture();
  state.warehouses.push({ id: "wh-2", code: "WH-HRT-CITY" });
  const pool = fakePool({ failOn: /INSERT INTO inventory_transfers/ });
  const store = loadSources({ state, pool }).load("lib/server-store.ts");
  const before = JSON.stringify(store.erpStore);
  await assert.rejects(store.addInventoryTransferServer({ type: "TRANSFER", quantityMt: 10, fromWarehouseCode: "WH-GHR-SITE", toWarehouseCode: "WH-HRT-CITY", saltGrade: "INDUSTRIAL_RAW_ROCK", reason: "Test transfer" }, owner), /Injected database failure/);
  assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
  assert.equal(JSON.stringify(store.erpStore), before);
});

test("invalid warehouse transfers leave source stock untouched", async () => {
  for (const toWarehouseCode of [undefined, "UNKNOWN", "WH-GHR-SITE"]) {
    const store = loadSources().load("lib/server-store.ts");
    const before = JSON.stringify(store.erpStore);
    await assert.rejects(store.addInventoryTransferServer({ type: "TRANSFER", quantityMt: 10, fromWarehouseCode: "WH-GHR-SITE", toWarehouseCode, saltGrade: "INDUSTRIAL_RAW_ROCK" }, owner));
    assert.equal(JSON.stringify(store.erpStore), before);
  }
});

test("outbound weighbridge tickets require a registered buyer and cannot forge void status", async () => {
  const source = loadSources();
  const store = source.load("lib/server-store.ts");
  await assert.rejects(store.addWeighbridgeTicketServer(ticket({ counterpartyName: "Unknown Buyer" }), owner), /Add the buyer/);
  await assert.rejects(store.addWeighbridgeTicketServer(ticket({ status: "VOIDED" }), owner), /must be active/);
  const saved = await store.addWeighbridgeTicketServer(ticket({ counterpartyName: "test wholesaler" }), owner);
  assert.equal(saved.counterpartyName, "Test Wholesaler");
});

test("a generic finance entry cannot impersonate a supplier bill", async () => {
  const store = loadSources().load("lib/server-store.ts");
  await assert.rejects(store.addFinancialEntryServer({ entryType: "SUPPLIER_BILL" }, owner), /Suppliers and AP Bills/);
  assert.equal(store.erpStore.financialLedger.length, 0);
});

test("an invalid later offline ticket leaves the entire local batch unpublished", async () => {
  const source = loadSources();
  const store = source.load("lib/server-store.ts");
  const before = JSON.stringify(store.erpStore);
  await assert.rejects(store.syncBatchServer({ tickets: [ticket(), ticket({ clientSyncId: "second", grossWeightKg: 1 })] }, owner), /Gross weight/);
  assert.equal(JSON.stringify(store.erpStore), before);
  assert.equal(source.writes.length, 0);
});

test("a late offline attendance failure rolls back tickets on the same connection", async () => {
  const pool = fakePool({ failOn: /INSERT INTO attendance_records/ });
  const source = loadSources({ pool });
  const store = source.load("lib/server-store.ts");
  const before = JSON.stringify(store.erpStore);
  await assert.rejects(store.syncBatchServer({ tickets: [ticket()], attendance: [{ clientSyncId: "attendance-1", employeeCode: "EMP-TEST-1", fullName: "Test Worker", checkInAt: "2026-11-30T12:00:00Z" }] }, owner), /Injected database failure/);
  assert.equal(pool.calls.at(-1).sql, "ROLLBACK");
  assert.ok(pool.calls.filter((call) => call.sql.startsWith("INSERT")).every((call) => call.scope === "client"));
  assert.equal(JSON.stringify(store.erpStore), before);
});

test("offline batches are idempotent and acknowledge only permitted records", async () => {
  const source = loadSources();
  const store = source.load("lib/server-store.ts");
  const body = { tickets: [ticket()], hse: [{ clientSyncId: "hse-1", zoneCode: "GHR-PIT-01", incidentType: "NEAR_MISS", severity: "LOW", description: "Test incident", ppeCompliant: true }] };
  await store.syncBatchServer(body, owner);
  await store.syncBatchServer(body, owner);
  assert.equal(store.erpStore.weighbridgeTickets.length, 1);
  assert.equal(store.erpStore.hseIncidents.length, 1);
  const result = await store.syncBatchServer({ tickets: [ticket({ clientSyncId: "another-ticket" })] }, { ...owner, role: "HSE_COMPLIANCE_OFFICER" });
  assert.equal(result.syncedTicketSyncIds.length, 0);
  assert.equal(result.skipped[0], "tickets");
});

test("offline batches reject malformed record arrays before writing", async () => {
  const source = loadSources();
  const store = source.load("lib/server-store.ts");
  await assert.rejects(store.syncBatchServer({ tickets: {} }, owner), /array of records/);
  assert.equal(source.writes.length, 0);
});

test("concurrent offline retries count an extraction only once", async () => {
  const store = loadSources().load("lib/server-store.ts");
  const log = { clientSyncId: "extraction-1", zoneCode: "GHR-PIT-01", rawTonnageMt: 5, crewLeadName: "Test Crew", engineHoursDelta: 0 };
  await Promise.all([store.syncBatchServer({ extractions: [log] }, owner), store.syncBatchServer({ extractions: [log] }, owner)]);
  assert.equal(store.erpStore.extractionLogs.length, 1);
  assert.equal(store.erpStore.zones[0].todayExtractedMt, 5);
});

test("an extraction already stored by another instance is acknowledged without incrementing PostgreSQL totals", async () => {
  const pool = fakePool({ respond: (sql) => {
    if (sql.startsWith("INSERT INTO extraction_logs")) return { rows: [] };
    if (sql.startsWith("SELECT e.*, z.id")) return { rows: [{ client_sync_id: "extraction-1", zone_id: "db-zone", zone_code: "GHR-PIT-01", raw_tonnage_mt: 5, crew_lead_name: "Original Crew", log_date: "2026-11-30", offline_created_at: "2026-11-30T12:00:00Z", engine_hours_delta: 0, fuel_used_l: 0, moisture_pct: 0 }] };
  } });
  const store = loadSources({ pool }).load("lib/server-store.ts");
  const result = await store.syncBatchServer({ extractions: [{ clientSyncId: "extraction-1", zoneCode: "GHR-PIT-01", rawTonnageMt: 50, crewLeadName: "Changed Crew" }] }, owner);
  assert.equal(result.syncedExtractionSyncIds[0], "extraction-1");
  assert.equal(store.erpStore.extractionLogs[0].rawTonnageMt, 5);
  assert.ok(!pool.calls.some((call) => call.sql.startsWith("UPDATE mine_zones")));
});

test("a rejected batch releases the queue for a valid retry", async () => {
  const store = loadSources().load("lib/server-store.ts");
  await assert.rejects(store.syncBatchServer({ tickets: [ticket({ grossWeightKg: 1 })] }, owner));
  await store.syncBatchServer({ tickets: [ticket()] }, owner);
  assert.equal(store.erpStore.weighbridgeTickets.length, 1);
});

test("startup preserves saved business records even when their numbers resemble demo data", () => {
  const state = fixture();
  state.weighbridgeTickets.push(ticket({ id: "existing", ticketNumber: "KNT-2026-009999" }));
  const store = loadSources({ state }).load("lib/server-store.ts");
  assert.equal(JSON.stringify(store.erpStore), JSON.stringify(state));
});

test("the PostgreSQL push queue reports a failure and allows a later retry", async () => {
  let fail = true;
  const pool = fakePool({ respond: (sql) => {
    if (fail && sql.startsWith("UPDATE mine_zones")) throw new Error("Mirror unavailable");
  } });
  const source = loadSources({ pool, realMirror: true });
  const mirror = source.load("lib/pg-mirror.ts");
  await assert.rejects(mirror.schedulePgPush(fixture()), /Mirror unavailable/);
  assert.match(mirror.getPgSyncStatus().lastError, /Mirror unavailable/);
  fail = false;
  await mirror.schedulePgPush(fixture());
  assert.equal(mirror.getPgSyncStatus().lastError, null);
});

test("a failed hydration can be retried instead of caching a failed read forever", async () => {
  let reads = 0;
  const source = loadSources({ mocks: { "@/lib/pg-mirror": { schedulePgPush: async () => {}, reconcileStore: async () => { if (++reads === 1) throw new Error("Temporary outage"); return false; } } } });
  const store = source.load("lib/server-store.ts");
  await assert.rejects(store.ensureStoreHydrated(), /Temporary outage/);
  await store.ensureStoreHydrated();
  assert.equal(reads, 2);
});

for (const [route, method, handler, body] of [
  ["contracts", "PATCH", "recordInvoicePaymentServer", { invoiceId: "invoice-1", paymentAfn: 100 }],
  ["contracts", "POST", "addContractServer", { contract: {} }],
  ["processing", "POST", "addProcessingBatchServer", { batch: {} }],
  ["attendance", "POST", "addAttendanceServer", { attendance: {} }],
  ["attendance", "POST", "addPpeIssuanceServer", { ppe: {} }],
  ["inventory/transfer", "POST", "addInventoryTransferServer", { transfer: {} }],
  ["hse", "POST", "addHseIncidentServer", { incident: {} }],
  ["fleet", "POST", "logFleetMaintenanceServer", {}],
  ["finance", "PATCH", "updateRoyaltyStatusServer", {}],
  ["erp/state", "PATCH", "setExchangeRateServer", { usdToAfn: 71.5 }],
  ["sync/batch", "POST", "syncBatchServer", {}],
]) {
  test(`${method} ${route}: waits for persistence and returns asynchronous errors`, async () => {
    let reject;
    const pending = new Promise((_resolve, rejectPromise) => { reject = rejectPromise; });
    const source = loadSources({ mocks: { "@/lib/server-store": { ensureStoreHydrated: async () => {}, [handler]: () => pending } } });
    const { signJwt } = source.load("lib/auth.ts");
    const token = signJwt({ sub: owner.id, email: owner.email, fullName: owner.name, role: owner.role });
    const request = new Request(`http://localhost/api/v1/${route}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let settled = false;
    const response = source.load(`app/api/v1/${route}/route.ts`)[method](request).then((value) => { settled = true; return value; });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false);
    reject(new Error("Persistence rejected"));
    const result = await response;
    assert.equal(result.status, 400);
    assert.equal((await result.json()).error, "Persistence rejected");
  });
}
