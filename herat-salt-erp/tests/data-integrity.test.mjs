import test from "node:test";
import assert from "node:assert/strict";
import { loadSources, fakePool, ticket } from "./helpers/source-loader.mjs";

// Regression coverage for the data-loss and ledger bugs found in the audit.
// Each test fails against the pre-fix code.

const owner = { id: "test-owner", email: "owner@example.test", name: "Test Owner", role: "MINE_OWNER" };

function store(options = {}) {
  return loadSources(options).load("lib/server-store.ts");
}

test("a missing store file bootstraps reference data with no fabricated transactions", () => {
  const sources = loadSources({ readError: Object.assign(new Error("missing"), { code: "ENOENT" }) });
  const { erpStore } = sources.load("lib/server-store.ts");

  assert.equal(erpStore.weighbridgeTickets.length, 0);
  assert.equal(erpStore.extractionLogs.length, 0);
  assert.equal(erpStore.invoices.length, 0);
  assert.equal(erpStore.financialLedger.length, 0);
  assert.equal(erpStore.warehouseStock.length, 0);
  assert.equal(erpStore.customers.length, 0);
  assert.equal(erpStore.payrollRecords.length, 0);
  assert.ok(erpStore.zones.length > 0, "zones are reference data and must survive");
  assert.ok(erpStore.warehouses.length > 0, "warehouses are reference data and must survive");
  assert.ok(erpStore.zones.every((zone) => zone.todayExtractedMt === 0));
});

test("an unreadable store file fails loudly instead of being replaced with bootstrap data", () => {
  const corrupt = Object.assign(new Error("Unexpected token"), { code: "EACCES" });
  const sources = loadSources({ readError: corrupt });

  assert.throws(() => sources.load("lib/server-store.ts"), /Cannot read the ERP store/);
  assert.equal(sources.writes.length, 0, "a failed load must never write over the snapshot");
});

test("a snapshot that is valid JSON but not an ERP store is rejected", () => {
  const sources = loadSources({ state: { hello: "world" } });
  assert.throws(() => sources.load("lib/server-store.ts"), /not a valid ERP store snapshot/);
});

test("ERP_STORE_PATH decides where the snapshot is read from", () => {
  const custom = "C:\\erp-data\\custom-store.json";
  const sources = loadSources({ env: { ERP_STORE_PATH: custom } });
  sources.load("lib/server-store.ts");

  assert.deepEqual(sources.reads, [custom]);
});

test("real tickets are never stripped on load", () => {
  const state = {
    zones: [{ id: "zone-1", code: "GHR-PIT-01", todayExtractedMt: 0 }],
    warehouses: [{ id: "wh-1", code: "WH-GHR-SITE" }],
    weighbridgeTickets: [
      { id: "t1", clientSyncId: "c1", ticketNumber: "KNT-2026-001845", status: "ACTIVE", netWeightKg: 25000 },
    ],
    extractionLogs: [{ id: "e1", clientSyncId: "c2", zoneCode: "GHR-PIT-01", logDate: "2026-12-04", rawTonnageMt: 148.5 }],
    customers: [{ id: "cust-1", code: "CUS-EXP-001", companyName: "Real Buyer" }],
    fleetAssets: [{ id: "f1", assetCode: "EXC-CAT336-02" }],
    payrollRecords: [{ employeeCode: "EMP-GHR-011", fullName: "Real Worker" }],
  };
  const { erpStore } = loadSources({ state }).load("lib/server-store.ts");

  assert.equal(erpStore.weighbridgeTickets.length, 1);
  assert.equal(erpStore.extractionLogs.length, 1);
  assert.equal(erpStore.customers.length, 1);
  assert.equal(erpStore.fleetAssets.length, 1);
  assert.equal(erpStore.payrollRecords.length, 1);
});

test("a processing batch deducts raw intake and credits only the output grade", () => {
  const { erpStore, addProcessingBatchServer } = store();
  const rawBefore = erpStore.warehouseStock.find((row) => row.saltGrade === "INDUSTRIAL_RAW_ROCK").quantityMt;
  const refinedBefore = erpStore.warehouseStock.find((row) => row.saltGrade === "REFINED_IODIZED_25KG").quantityMt;

  addProcessingBatchServer(
    {
      intakeTonnageMt: 40,
      outputTonnageMt: 34,
      saltGrade: "REFINED_IODIZED_25KG",
      iodinePpm: 42,
      moistureAfterPct: 0.4,
      warehouseId: "wh-1",
      warehouseCode: "WH-GHR-SITE",
      supervisorName: "ignored",
    },
    owner
  );

  const rawAfter = erpStore.warehouseStock.find((row) => row.saltGrade === "INDUSTRIAL_RAW_ROCK").quantityMt;
  const refinedAfter = erpStore.warehouseStock.find((row) => row.saltGrade === "REFINED_IODIZED_25KG").quantityMt;
  assert.equal(rawAfter, rawBefore - 40, "raw rock must be consumed");
  assert.equal(refinedAfter, refinedBefore + 34, "only the output tonnage is credited");
});

test("a processing batch that exceeds available raw stock is refused", () => {
  const { erpStore, addProcessingBatchServer } = store();
  const rawBefore = erpStore.warehouseStock.find((row) => row.saltGrade === "INDUSTRIAL_RAW_ROCK").quantityMt;

  assert.throws(
    () =>
      addProcessingBatchServer(
        {
          intakeTonnageMt: rawBefore + 1,
          outputTonnageMt: 10,
          saltGrade: "REFINED_IODIZED_25KG",
          iodinePpm: 42,
          moistureAfterPct: 0.4,
          warehouseId: "wh-1",
          warehouseCode: "WH-GHR-SITE",
          supervisorName: "ignored",
        },
        owner
      ),
    /Not enough INDUSTRIAL_RAW_ROCK/
  );
  assert.equal(
    erpStore.warehouseStock.find((row) => row.saltGrade === "INDUSTRIAL_RAW_ROCK").quantityMt,
    rawBefore,
    "a refused batch must not move stock"
  );
});

test("batch codes are derived from the highest issued code, not the row count", () => {
  const { erpStore, addProcessingBatchServer } = store();
  const input = {
    intakeTonnageMt: 10,
    outputTonnageMt: 9,
    saltGrade: "REFINED_IODIZED_25KG",
    iodinePpm: 42,
    moistureAfterPct: 0.4,
    warehouseId: "wh-1",
    warehouseCode: "WH-GHR-SITE",
    supervisorName: "ignored",
  };
  const year = new Date().getUTCFullYear();
  for (let serial = 412; serial <= 421; serial += 1) {
    erpStore.processingBatches.push({ batchCode: `PRC-${year}-0${serial}` });
  }

  // Ten rows exist, so a count-based code would jump to 0424 and skip 0422/0423.
  const first = addProcessingBatchServer(input, owner);
  assert.equal(first.batchCode, `PRC-${year}-0422`);

  // Deleting an older row drops the count back to ten; a count-based code would
  // then hand out 0424 again, colliding with the batch just created.
  erpStore.processingBatches = erpStore.processingBatches.filter(
    (row) => row.batchCode !== `PRC-${year}-0412`
  );
  const second = addProcessingBatchServer(input, owner);
  assert.equal(second.batchCode, `PRC-${year}-0423`);
  assert.notEqual(second.batchCode, first.batchCode);
});

test("zone daily totals are recomputed from today's logs instead of accumulating", () => {
  const { erpStore, addExtractionLogServer } = store();
  const today = new Date().toISOString().slice(0, 10);
  erpStore.extractionLogs.push({
    id: "old",
    clientSyncId: "old-sync",
    zoneId: "zone-1",
    zoneCode: "GHR-PIT-01",
    logDate: "2020-01-01",
    rawTonnageMt: 500,
    method: "PIT_EXCAVATION",
    crewLeadName: "Yesterday",
    fuelUsedL: 0,
    engineHoursDelta: 0,
    moisturePct: 0,
    offlineCreatedAt: "2020-01-01T00:00:00Z",
    syncState: "SYNCED",
  });

  return addExtractionLogServer(
    {
      clientSyncId: "new-sync",
      zoneId: "zone-1",
      zoneCode: "GHR-PIT-01",
      shiftCode: "SHIFT_A_DAY",
      logDate: today,
      method: "PIT_EXCAVATION",
      rawTonnageMt: 12,
      crewLeadName: "Today",
      equipmentCode: "",
      fuelUsedL: 0,
      engineHoursDelta: 0,
      moisturePct: 0,
      offlineCreatedAt: new Date().toISOString(),
    },
    owner
  ).then(() => {
    assert.equal(erpStore.zones[0].todayExtractedMt, 12, "yesterday's tonnage must not carry over");
  });
});

test("document codes never collide after a deletion", () => {
  const { nextCode } = loadSources().load("lib/operations-store.ts");
  const year = new Date().getFullYear();

  assert.equal(nextCode("INV", []), `INV-${year}-0001`);
  assert.equal(nextCode("INV", [`INV-${year}-0001`, `INV-${year}-0007`]), `INV-${year}-0008`);
  assert.equal(nextCode("CUS-HRT", ["CUS-HRT-0003"]), "CUS-HRT-0004");
  assert.equal(nextCode("GOV", ["GOV-004"]), "GOV-005");
  assert.equal(nextCode("STR", ["STR-0009"]), "STR-0010");
  // A code from another year must not reset the sequence.
  assert.equal(nextCode("INV", [`INV-${year - 1}-0099`]), `INV-${year}-0001`);
});

test("a void is written inside one transaction so it can never strand at VOID_PENDING", async () => {
  const pool = fakePool();
  const { persistWeighbridgeTicketPg } = loadSources({ pool }).load("lib/db.ts");

  await persistWeighbridgeTicketPg({
    ...ticket(),
    operatorEmail: "clerk@example.test",
    status: "VOIDED",
    voidReason: "Truck axle fault",
    voidApproverEmail: "owner@example.test",
  });

  const clientCalls = pool.calls.filter((call) => call.scope === "client");
  const sql = clientCalls.map((call) => call.sql);
  assert.equal(sql[0], "BEGIN");
  assert.equal(sql.at(-1), "COMMIT");
  assert.ok(!sql.includes("ROLLBACK"), "a successful void must not roll back");

  // fn_protect_weighbridge_weights rejects a VOIDED insert without an approver,
  // so the row must land as VOID_PENDING and be promoted in the same transaction.
  const insert = clientCalls.find((call) => call.sql.startsWith("INSERT INTO weighbridge_tickets"));
  assert.ok(insert, "the ticket must be inserted");
  assert.equal(insert.params[17], "VOID_PENDING", "the insert must not claim VOIDED");

  const update = clientCalls.find((call) => call.sql.startsWith("UPDATE weighbridge_tickets"));
  assert.ok(update, "the void must be applied");
  assert.equal(update.params[0], "VOIDED");
  assert.equal(update.params[1], "Truck axle fault");
  assert.equal(update.params[2], "00000000-0000-4000-8000-000000000001", "the approver must be resolved");
  assert.equal(pool.released, 1, "the client must be returned to the pool");
});

test("a failed void rolls the whole transaction back", async () => {
  const pool = fakePool({ failOn: /^UPDATE weighbridge_tickets/ });
  const { persistWeighbridgeTicketPg } = loadSources({ pool }).load("lib/db.ts");

  await assert.rejects(
    persistWeighbridgeTicketPg({
      ...ticket(),
      operatorEmail: "clerk@example.test",
      status: "VOIDED",
      voidReason: "Truck axle fault",
      voidApproverEmail: "owner@example.test",
    }),
    /Injected database failure/
  );

  const sql = pool.calls.filter((call) => call.scope === "client").map((call) => call.sql);
  assert.ok(sql.includes("ROLLBACK"), "a failed void must roll back the insert");
  assert.ok(!sql.includes("COMMIT"), "a failed void must never commit");
  assert.equal(pool.released, 1);
});
