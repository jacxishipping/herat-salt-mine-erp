import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);

export const owner = { id: "test-owner", email: "owner@example.test", name: "Test Owner", role: "MINE_OWNER" };

export function fixture() {
  const state = Object.fromEntries([
    "zones", "fleetAssets", "extractionLogs", "weighbridgeTickets", "auditLogs", "weeklySeries", "warehouses",
    "warehouseStock", "inventoryTransfers", "processingBatches", "customers", "contracts", "invoices",
    "financialLedger", "mompRoyalties", "payrollRecords", "attendanceRecords", "ppeIssuances", "hseIncidents",
    "mineExpenses", "operators", "glAccounts", "journals", "supplierBills", "qcLabTests", "exportShipments",
    "consumables", "governmentObligations",
  ].map((key) => [key, []]));
  state.usdToAfn = 71.5;
  state.appSettings = {};
  state.translationCatalog = { en: {}, fa: {}, ps: {} };
  state.zones.push({ id: "zone-1", code: "GHR-PIT-01", todayExtractedMt: 0 });
  state.warehouses.push({ id: "wh-1", code: "WH-GHR-SITE" });
  state.warehouseStock.push(
    { warehouseId: "wh-1", warehouseCode: "WH-GHR-SITE", saltGrade: "INDUSTRIAL_RAW_ROCK", quantityMt: 100 },
    { warehouseId: "wh-1", warehouseCode: "WH-GHR-SITE", saltGrade: "REFINED_IODIZED_25KG", quantityMt: 5 },
  );
  state.customers.push({ id: "buyer-1", code: "CUS-HRT-0001", companyName: "Test Wholesaler", outstandingAfn: 100 });
  state.invoices.push({ id: "invoice-1", invoiceNumber: "INV-TEST-1", customerName: "Test Wholesaler", ticketNumber: "", quantityMt: 1, totalAfn: 100, paidAfn: 0, lockedUsdToAfn: 71.5, status: "ISSUED" });
  state.supplierBills.push({ billNumber: "AP-TEST-1", supplierName: "Test Supplier", category: "OTHER", amountAfn: 100, status: "UNPAID", dueDate: "2026-11-30", paymentRef: "" });
  state.payrollRecords.push({ employeeCode: "EMP-TEST-1", fullName: "Test Worker", salaryStatus: "UNPAID", daysWorked: 10, dailyWageAfn: 500, tonBonusAfn: 0, overtimeAfn: 0, advancesDeductionAfn: 0, netPayableAfn: 5000 });
  state.governmentObligations.push({ obligationCode: "GOV-TEST-1", title: "Test obligation", paidOrSpentAfn: 0, budgetOrDueAfn: 1000, status: "PENDING" });
  state.exportShipments.push({ shipmentCode: "EXP-TEST-1", status: "IN_TRANSIT", freightAfn: 100, customsDeclNo: "TEST-CUSTOMS" });
  state.consumables.push({ skuCode: "STR-TEST-1", itemName: "Test Bags", unit: "Bags", category: "PACKAGING_BAGS", stockQty: 1000, unitCostAfn: 2 });
  for (const code of ["1000", "1010", "1020", "1200", "1300", "2000", "2100", "2200", "3000", "4000", "5000", "5100", "5200"]) {
    state.glAccounts.push({ code, debitAfn: 0, creditAfn: 0 });
  }
  return state;
}

export function loadSources({ state = fixture(), pool = null, mocks = {}, realMirror = false, readError, env = {} } = {}) {
  const writes = [];
  const errors = [];
  const reads = [];
  const cache = new Map();
  const overrides = {
    fs: {
      readFileSync: (file) => {
        reads.push(String(file));
        if (readError) throw readError;
        return JSON.stringify(state);
      },
      mkdirSync: () => {},
      writeFileSync: (_file, content) => writes.push(JSON.parse(content)),
      renameSync: () => {},
    },
    ...(!realMirror ? { "@/lib/pg-mirror": { reconcileStore: async () => false, schedulePgPush: async () => {} } } : {}),
    ...mocks,
  };
  const context = vm.createContext({
    console: { ...console, error: (...args) => errors.push(args.map(String).join(" ")) },
    Buffer, Error, TypeError, SyntaxError, structuredClone, URL, Request, Response, Headers, setTimeout, clearTimeout,
    process: {
      env: {
        NODE_ENV: "test",
        DATABASE_URL: pool ? "postgresql://isolated-test-only" : "",
        JWT_SECRET: "isolated-regression-test-secret-at-least-32-characters",
        ...env,
      },
      cwd: () => projectRoot,
    },
    ...(pool ? { pgPool: pool } : {}),
  });
  function load(relative) {
    const filename = path.resolve(projectRoot, "src", relative);
    if (cache.has(filename)) return cache.get(filename).exports;
    const loaded = { exports: {} };
    cache.set(filename, loaded);
    const source = fs.readFileSync(filename, "utf8");
    const { outputText } = ts.transpileModule(source, {
      fileName: filename,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const localRequire = (specifier) => {
      if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
      if (specifier.startsWith("@/")) {
        const relative = specifier.slice(2);
        const extension = [".ts", ".tsx"].find((suffix) => fs.existsSync(path.join(projectRoot, "src", relative + suffix)));
        if (!extension) throw new Error(`Source module not found: ${specifier}`);
        return load(relative + extension);
      }
      return require(specifier);
    };
    const wrapper = vm.runInContext(`(function(exports, require, module, __filename, __dirname) {${outputText}\n})`, context, { filename });
    wrapper(loaded.exports, localRequire, loaded, filename, path.dirname(filename));
    return loaded.exports;
  }
  return { load, writes, errors, reads };
}

export function fakePool({ failOn, respond, alreadyPaid = false, invoicePaid = 0, invoiceStatus = "ISSUED" } = {}) {
  const calls = [];
  let released = 0;
  const query = (scope) => async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, " ").trim();
    calls.push({ scope, sql: normalized, params });
    if (failOn?.test(normalized)) throw new Error("Injected database failure");
    const custom = respond?.(normalized, params);
    if (custom) return custom;
    let rows = [];
    if (normalized.includes("FROM users")) rows = [{ id: "00000000-0000-4000-8000-000000000001" }];
    else if (normalized.includes("FROM customers WHERE code")) rows = [{ id: "00000000-0000-4000-8000-000000000002" }];
    else if (normalized.startsWith("SELECT i.subtotal_amount")) rows = [{ subtotal_amount: 100, paid_afn: invoicePaid, locked_usd_to_afn: 71.5, status: invoiceStatus, customer_id: "db-buyer", code: "CUS-HRT-0001", company_name: "Test Wholesaler", outstanding_afn: 100 - invoicePaid }];
    else if (normalized.includes("FROM exchange_rates")) rows = [{ id: "fx-1", usd_to_afn: 71.5 }];
    else if (normalized.startsWith("INSERT INTO journal_entries")) rows = [{ id: "journal-1", entry_date: "2026-11-30T12:00:00Z" }];
    else if (normalized.startsWith("UPDATE customers") && normalized.includes("RETURNING")) rows = [{ outstanding_afn: Math.max(0, 100 - invoicePaid - Number(params[1])), company_name: "Test Wholesaler" }];
    else if (normalized.startsWith("UPDATE supplier_bills")) rows = alreadyPaid ? [] : [{ supplier_name: "Test Supplier", category: "OTHER", amount_afn: 100, due_date: "2026-11-30" }];
    else if (normalized.startsWith("UPDATE government_obligations")) rows = [{ paid_or_spent_afn: params[1], status: "IN_PROGRESS" }];
    else if (normalized.startsWith("UPDATE employees") && normalized.includes("advances_deduction_afn =")) rows = [{ advances_deduction_afn: 2000 }];
    else if (normalized.startsWith("UPDATE employees")) rows = alreadyPaid ? [] : [{ employee_code: "EMP-TEST-1", full_name: "Test Worker", days_worked: 10, daily_wage_afn: 500, ton_bonus_afn: 0, advances_deduction_afn: 0 }];
    else if (normalized.startsWith("SELECT status, freight_afn")) rows = [{ status: "IN_TRANSIT", freight_afn: 100 }];
    else if (normalized.startsWith("SELECT stock_qty")) rows = [{ stock_qty: 1000 }];
    else if (normalized.startsWith("SELECT quantity_mt")) rows = [{ quantity_mt: 100 }];
    else if (normalized.startsWith("UPDATE warehouse_stock") && normalized.includes("RETURNING")) rows = [{ quantity_mt: 100 - Number(params[2]) }];
    else if (normalized.startsWith("INSERT INTO warehouse_stock")) rows = [{ quantity_mt: 5 + Number(params[2]) }];
    else if (normalized.startsWith("INSERT INTO extraction_logs")) rows = [{ client_sync_id: params[0] }];
    else if (normalized.startsWith("SELECT id FROM mine_zones")) rows = [{ id: "db-zone" }];
    else if (normalized.startsWith("INSERT INTO processing_batches") || normalized.startsWith("INSERT INTO hse_incidents")) rows = [{ id: "db-record" }];
    return { rows, rowCount: rows.length };
  };
  return { calls, query: query("pool"), connect: async () => ({ query: query("client"), release: () => { released += 1; } }), get released() { return released; } };
}

export function ticket(overrides = {}) {
  return { clientSyncId: "11111111-1111-4111-8111-111111111111", ticketNumber: "TEST-SCALE-001", direction: "OUTBOUND_DISPATCH", status: "ACTIVE", truckPlate: "TEST-001", driverName: "Test Driver", driverTazkira: "TEST-ID", counterpartyName: "Test Wholesaler", saltGrade: "INDUSTRIAL_RAW_ROCK", destinationType: "HERAT_LOCAL", destinationDetail: "Test destination", grossWeightKg: 35000, tareWeightKg: 12000, unitPriceAfnPerMt: 3200, lockedUsdToAfn: 71.5, scaleDeviceId: "TEST-SCALE", weighOutAt: "2026-11-30T12:00:00Z", offlineCreatedAt: "2026-11-30T12:00:00Z", ...overrides };
}
