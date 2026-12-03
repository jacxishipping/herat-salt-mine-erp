import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSources } from "./helpers/source-loader.mjs";
import { tableFixture } from "./helpers/table-fixture.mjs";

const source = loadSources();
const { selectTableRows, paginateTableRows, tableExportData, tableCsv, tableNumber, normalizeTableText, activeTableFilters } = source.load("lib/data-table.ts");
const columns = [
  { id: "name", label: "Name", kind: "text", action: false },
  { id: "amount", label: "Amount", kind: "number", action: false },
  { id: "date", label: "Date", kind: "date", action: false },
  { id: "status", label: "Status", kind: "text", action: false },
  { id: "actions", label: "Actions", kind: "text", action: true },
];
const cell = (value) => ({ value, text: value === null ? "" : String(value), exportValue: value });
const row = (id, amount, date = "2026-11-30T12:00:00Z", status = "UNPAID") => ({ id, cells: [cell(id), cell(amount), cell(date), cell(status), cell("Pay supplier")] });
const view = (overrides = {}) => ({ search: "", filters: {}, sort: null, ...overrides });

test("numeric sorting orders numbers instead of formatted text and keeps missing values last", () => {
  const rows = [row("a", 100), row("b", 2), row("c", 10), row("d", -5), row("e", 0), row("f", null)];
  assert.equal(selectTableRows(rows, columns, view({ sort: { columnId: "amount", direction: "asc" } })).map((item) => item.id).join(), "d,e,b,c,a,f");
  assert.equal(selectTableRows(rows, columns, view({ sort: { columnId: "amount", direction: "desc" } })).map((item) => item.id).join(), "a,c,b,e,d,f");
});

test("sorting remains stable and never mutates the incoming business records", () => {
  const rows = [row("QA-10", 10), row("QA-2", 10), row("QA-1", 10)];
  const original = JSON.stringify(rows);
  assert.equal(selectTableRows(rows, columns, view({ sort: { columnId: "amount", direction: "asc" } })).map((item) => item.id).join(), "QA-10,QA-2,QA-1");
  assert.equal(selectTableRows(rows, columns, view({ sort: { columnId: "name", direction: "asc" } })).map((item) => item.id).join(), "QA-1,QA-2,QA-10");
  assert.equal(JSON.stringify(rows), original);
});

test("search handles accents, Dari letter variants, and Persian/Arabic digits", () => {
  const rows = [row("Café Buyer 10", 100), row("مشتري ۱۲", 200)];
  assert.equal(selectTableRows(rows, columns, view({ search: "cafe 10" })).length, 1);
  assert.equal(selectTableRows(rows, columns, view({ search: "مشتری 12" })).length, 1);
  assert.equal(normalizeTableText("كی ١٢"), "کی 12");
});

test("search includes explicitly searchable receipts but excludes action button text", () => {
  const rows = [{ ...row("Buyer", 100), searchText: "RECEIPT-001" }];
  assert.equal(selectTableRows(rows, columns, view({ search: "receipt-001" })).length, 1);
  assert.equal(selectTableRows(rows, columns, view({ search: "Pay supplier" })).length, 0);
});

test("column filters combine with global search and preserve zero-valued bounds", () => {
  const rows = [row("Buyer A", 0), row("Buyer B", 10), row("Buyer C", 0, undefined, "PAID")];
  const filtered = selectTableRows(rows, columns, view({ search: "buyer", filters: { amount: { min: "0", max: "0" }, status: { text: "UNPAID", exact: true } } }));
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, "Buyer A");
  assert.equal(activeTableFilters({ amount: { max: "0" }, status: { text: "" } }), 1);
});

test("date filters include the entire final day and exclude invalid dates", () => {
  const rows = [row("before", 1, "2026-11-28T23:59:00Z"), row("inside", 1, "2026-11-29T00:00:00Z"), row("last", 1, "2026-11-30T23:59:59Z"), row("after", 1, "2026-12-01T00:00:00Z"), row("invalid", 1, "unknown")];
  const filtered = selectTableRows(rows, columns, view({ filters: { date: { from: "2026-11-29", to: "2026-11-30" } } }));
  assert.equal(filtered.map((item) => item.id).join(), "inside,last");
});

test("pagination exposes records beyond old cutoffs and clamps pages after filtering", () => {
  const rows = Array.from({ length: 115 }, (_, index) => row(String(index + 1), index));
  const last = paginateTableRows(rows, 4, 25);
  assert.equal(last.rows.length, 15);
  assert.equal(last.rows.at(-1).id, "115");
  assert.equal(paginateTableRows(rows.slice(0, 2), 4, 25).page, 0);
  assert.equal(paginateTableRows([], 8, 25).start, 0);
  assert.equal(paginateTableRows([], 8, 25).pageCount, 1);
});

test("numeric values retain signs, fractions, currency grouping, and non-Latin digits", () => {
  assert.equal(tableNumber("-1,250.75 ؋"), -1250.75);
  assert.equal(tableNumber("۲۳٫۵ MT"), 23.5);
  assert.equal(tableNumber("1,000 Bags"), 1000);
  assert.equal(tableNumber("RBAC Restricted"), null);
  assert.equal(tableNumber(Infinity), null);
});

test("export includes every matching row, skips hidden/action columns, and preserves numeric types", () => {
  const rows = Array.from({ length: 115 }, (_, index) => row(String(index), index));
  const data = tableExportData(rows, columns, new Set(["date", "status"]));
  assert.equal(data.length, 116);
  assert.equal(data[0].join(), "Name,Amount");
  assert.equal(typeof data[1][1], "number");
  assert.equal(data.at(-1)[1], 114);
});

test("CSV protects spreadsheet formulas, quotes multiline text, and preserves actual negative numbers", () => {
  const csv = tableCsv([["=SUM(A1:A2)", " \t@cmd", -5, 'Buyer "A"\nHerat', "مشتری"]]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
  assert.ok(csv.includes('"\' \t@cmd"'));
  assert.ok(csv.includes('"-5"'));
  assert.ok(csv.includes('"Buyer ""A""\nHerat"'));
  assert.ok(csv.includes("مشتری"));
});

const { DataTable, DataTableLocale, DataTableTranslationOverrides } = source.load("components/DataTable.tsx");
function sampleTable(count = 115) {
  return React.createElement(DataTable, { tableId: "test-table", name: "Test table", numericColumns: [1], actionColumns: [2] },
    React.createElement("thead", null, React.createElement("tr", null, ...["Buyer", "Amount", "Actions"].map((label) => React.createElement("th", { key: label }, label)))),
    React.createElement("tbody", null, ...Array.from({ length: count }, (_, index) => React.createElement("tr", { key: `buyer-${index}` }, React.createElement("td", null, `Buyer ${index}`), React.createElement("td", { "data-value": index }, `${index} AFN`), React.createElement("td", null, React.createElement("button", { type: "button" }, "View waybill"))))));
}

test("native table composition preserves row actions and renders accessible bounded pages", () => {
  const html = renderToStaticMarkup(sampleTable());
  assert.ok(html.includes('<caption class="sr-only">Test table</caption>'));
  assert.ok(html.includes('aria-sort="none"'));
  assert.ok(html.includes("1-25 of 115 rows"));
  assert.equal((html.match(/>View waybill<\/button>/g) || []).length, 25);
  assert.equal((html.match(/aria-label="Select row:/g) || []).length, 25);
  assert.ok(!html.includes("Buyer 114</td>"));
});

test("empty tables keep native headers and show an explicit accessible empty state", () => {
  const html = renderToStaticMarkup(sampleTable(0));
  assert.ok(html.includes("No records yet."));
  assert.ok(html.includes('colSpan="4"'));
});

test("table controls use the selected Dari and Pashto locale", () => {
  for (const lang of ["fa", "ps"]) {
    const html = renderToStaticMarkup(React.createElement(DataTableLocale.Provider, { value: lang }, sampleTable()));
    assert.ok(html.includes(lang === "fa" ? "فیلترها" : "چاڼونه"));
    assert.match(html, /class="[^"]*\bdt-rtl-icon\b/);
  }
});

test("owner translation overrides update shared table search and filter controls", () => {
  const html = renderToStaticMarkup(
    React.createElement(
      DataTableTranslationOverrides.Provider,
      { value: { searchHint: "Find in ledger", filters: "Refine" } },
      sampleTable(0)
    )
  );
  assert.ok(html.includes('placeholder="Find in ledger"'));
  assert.ok(html.includes(">Refine</button>"));
});

test("all ERP web tables render through the shared system without losing their business cells", () => {
  const state = tableFixture();
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const common = { t: TRANSLATIONS.en, t2: PHASE2_TRANSLATIONS.en, lang: "en", role: "MINE_OWNER", currency: "AFN", usdToAfn: 71.5, zones: state.zones };
  const parity = { ...state, t: TRANSLATIONS.en, t2: PHASE2_TRANSLATIONS.en, canFinance: true, canProcess: true, canInventory: true, canExport: true, onRun: async () => {} };
  const { ParityPage, LaborDesk, PARITY_TABS } = source.load("components/ParityModules.tsx");
  const components = PARITY_TABS.map((tab) => React.createElement(ParityPage, { ...parity, tab }));
  components.push(React.createElement(LaborDesk, { t2: PHASE2_TRANSLATIONS.en, records: state.payrollRecords, zones: state.zones, canPayroll: true, canFinance: true, onRun: async () => {} }));
  components.push(React.createElement(source.load("components/WeighbridgeModule.tsx").WeighbridgeModule, { ...common, tickets: state.weighbridgeTickets, customers: state.customers }));
  components.push(React.createElement(source.load("components/ExtractionModule.tsx").ExtractionModule, { ...common, fleetAssets: state.fleetAssets, extractionLogs: state.extractionLogs }));
  components.push(React.createElement(source.load("components/ProcessingInventoryModule.tsx").ProcessingInventoryModule, { ...common, ...state, tickets: state.weighbridgeTickets }));
  components.push(React.createElement(source.load("components/FinanceSalesModule.tsx").FinanceSalesModule, { ...common, ...state }));
  components.push(React.createElement(source.load("components/HrHseModule.tsx").HrHseModule, { ...common, ...state }));
  components.push(React.createElement(source.load("components/ReportsModule.tsx").ReportsModule, { ...common, tickets: state.weighbridgeTickets, customers: state.customers, mineExpenses: state.mineExpenses }));
  const html = components.map((component) => renderToStaticMarkup(component)).join("");
  assert.equal((html.match(/data-table="/g) || []).length, 22);
  assert.ok(html.includes("QA-KNT-0001"));
  assert.ok(html.includes("QA-AP-0001"));
  assert.ok(html.includes("Record spend"));
  assert.ok(html.includes("Restock"));
});

test("clerk table columns and exports cannot expose the owner-only weighbridge value", () => {
  const state = tableFixture(1);
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { WeighbridgeModule } = source.load("components/WeighbridgeModule.tsx");
  const html = renderToStaticMarkup(React.createElement(WeighbridgeModule, { t: TRANSLATIONS.en, role: "WEIGHBRIDGE_CLERK", tickets: state.weighbridgeTickets, customers: state.customers, currency: "AFN", usdToAfn: 71.5 }));
  assert.ok(!html.includes("Value: Sort ascending"));
  assert.ok(!html.includes('data-value="230"'));
  assert.ok(html.includes(TRANSLATIONS.en.weighbridge.viewWaybill));
});

test("fleet status codes render as editable catalog labels", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { ExtractionModule } = source.load("components/ExtractionModule.tsx");
  const labels = {
    OPERATIONAL: "Ready for use",
    SERVICE_DUE: "Service required",
    MAINTENANCE: "Under maintenance",
    DOWN: "Out of service",
  };
  const t = {
    ...TRANSLATIONS.en,
    extraction: { ...TRANSLATIONS.en.extraction, operational: labels.OPERATIONAL, serviceDue: labels.SERVICE_DUE, maintenance: labels.MAINTENANCE, down: labels.DOWN },
  };
  const fleetAssets = Object.keys(labels).map((status, index) => ({
    id: `asset-${index}`,
    assetCode: `QA-ASSET-${index}`,
    name: `Asset ${index}`,
    category: "EXCAVATOR",
    engineHours: 120,
    nextServiceHours: 500,
    status,
    lastServiceDate: "2026-01-01",
    downtimeHoursMonth: 0,
  }));
  const html = renderToStaticMarkup(React.createElement(ExtractionModule, {
    t, lang: "en", role: "MINE_OWNER", zones: [], fleetAssets, extractionLogs: [],
    onCreateExtraction: async () => {}, onFleetMaintenance: async () => {},
  }));

  for (const [status, label] of Object.entries(labels)) {
    assert.ok(html.includes(label));
    assert.ok(!html.includes(status));
  }
});

test("inventory transfer controls expose localized accessible names", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const { ProcessingInventoryModule } = source.load("components/ProcessingInventoryModule.tsx");
  const warehouse = { id: "wh-1", code: "WH-1", nameEn: "Main", nameFa: "Main", namePs: "Main", locationType: "ON_SITE_STOCKPILE", capacityMt: 1000 };
  const html = renderToStaticMarkup(React.createElement(ProcessingInventoryModule, {
    t: TRANSLATIONS.en, t2: PHASE2_TRANSLATIONS.en, lang: "en", role: "MINE_OWNER",
    warehouses: [warehouse], warehouseStock: [], tickets: [], processingBatches: [],
    onCreateBatch: async () => {}, onCreateTransfer: async () => {},
  }));

  for (const label of ["Transfer type", "Source warehouse", "Destination warehouse", "Salt Grade / SKU", "Quantity (MT)"]) {
    assert.ok(html.includes(`aria-label="${label}"`), `missing accessible name: ${label}`);
  }
});

test("finance status and report category labels honor runtime translation overrides", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const { FinanceSalesModule } = source.load("components/FinanceSalesModule.tsx");
  const { ReportsModule } = source.load("components/ReportsModule.tsx");
  const base = PHASE2_TRANSLATIONS.en;
  const t2 = {
    ...base,
    finance: {
      ...base.finance,
      customerTypes: { ...base.finance.customerTypes, WHOLESALER: "Wholesale account" },
      entryTypes: { ...base.finance.entryTypes, RECEIVABLE_PAYMENT: "Buyer settlement" },
      statuses: { ...base.finance.statuses, PAID: "Settled", PARTIAL: "Part-paid" },
      cashDeskFallback: "Cash office",
    },
    reports: {
      ...base.reports,
      expenseCategories: { ...base.reports.expenseCategories, EQUIPMENT_REPAIR: "Machine repair" },
    },
  };
  const customer = { id: "c1", code: "BUY-1", companyName: "Buyer", customerType: "WHOLESALER", phone: "", creditLimitAfn: 1000, outstandingAfn: 100, preferredCurrency: "AFN" };
  const financeHtml = renderToStaticMarkup(React.createElement(FinanceSalesModule, {
    t: TRANSLATIONS.en, t2, role: "MINE_OWNER", currency: "AFN", usdToAfn: 70,
    customers: [customer], contracts: [],
    financialLedger: [{ id: "f1", entryType: "RECEIVABLE_PAYMENT", counterparty: "Buyer", currency: "AFN", amount: 100, lockedUsdToAfn: 70, amountAfnEquiv: 100, method: "HAWALA", recordedBy: "Owner", recordedAt: "2026-01-01" }],
    mompRoyalties: [{ id: "r1", periodLabel: "2026-01", extractedMt: 1, exportedMt: 1, royaltyRateAfnPerMt: 350, totalRoyaltyAfn: 350, customsBorderRef: "REF-1", status: "PAID" }],
    invoices: [{ id: "i1", invoiceNumber: "INV-1", ticketNumber: "TKT-1", customerName: "Buyer", quantityMt: 1, totalAfn: 100, paidAfn: 50, lockedUsdToAfn: 70, status: "PARTIAL", issuedAt: "2026-01-01" }],
    onCreateEntry: async () => {}, onUpdateRoyaltyStatus: async () => {}, onExportCsv: () => {},
  }));
  const reportHtml = renderToStaticMarkup(React.createElement(ReportsModule, {
    t: TRANSLATIONS.en, t2, role: "MINE_OWNER", tickets: [], customers: [customer],
    mineExpenses: [{ expenseCode: "EXP-1", category: "EQUIPMENT_REPAIR", description: "Repair", payee: "Supplier", amountAfn: 50, paymentAccountCode: "1000", receiptRef: "", recordedAt: "2026-01-01T00:00:00Z" }],
  }));

  for (const label of ["Wholesale account", "Buyer settlement", "Settled", "Part-paid", "Cash office"]) {
    assert.ok(financeHtml.includes(label), `missing finance override: ${label}`);
  }
  assert.ok(reportHtml.includes("Machine repair"));
  assert.ok(!reportHtml.includes("EQUIPMENT_REPAIR"));
});

test("sales and customer labels honor overrides while localized options keep their stored codes", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const { ParityPage } = source.load("components/ParityModules.tsx");
  const base = PHASE2_TRANSLATIONS.en;
  const t = {
    ...TRANSLATIONS.en,
    grades: { ...TRANSLATIONS.en.grades, INDUSTRIAL_RAW_ROCK: "Localized raw salt" },
  };
  const t2 = {
    ...base,
    finance: {
      ...base.finance,
      customerTypes: { ...base.finance.customerTypes, WHOLESALER: "Wholesale account" },
    },
    parity: {
      ...base.parity,
      statuses: { ...base.parity.statuses, PAID: "Settled" },
      sales: { ...base.parity.sales, title: "Sales page override" },
      customers: { ...base.parity.customers, title: "Customer page override" },
    },
  };
  const props = {
    t, t2, canFinance: true, canProcess: false, canInventory: false, canExport: false,
    customers: [{ id: "c1", code: "BUY-1", companyName: "Buyer", customerType: "WHOLESALER", phone: "", creditLimitAfn: 1000, outstandingAfn: 100, preferredCurrency: "AFN" }],
    contracts: [], invoices: [{ id: "i1", invoiceNumber: "INV-1", ticketNumber: "TKT-1", customerName: "Buyer", quantityMt: 1, totalAfn: 100, paidAfn: 100, lockedUsdToAfn: 70, status: "PAID", issuedAt: "2026-01-01" }],
    tickets: [], zones: [], glAccounts: [], journals: [], supplierBills: [], qcLabTests: [],
    exportShipments: [], consumables: [], governmentObligations: [], mineExpenses: [], onRun: async () => {},
  };
  const salesHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "sales" }));
  const customersHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "customers" }));

  assert.ok(salesHtml.includes("Sales page override"));
  assert.ok(salesHtml.includes("Settled"));
  assert.ok(salesHtml.includes("Localized raw salt"));
  assert.ok(salesHtml.includes('value="INDUSTRIAL_RAW_ROCK"'));
  assert.ok(customersHtml.includes("Customer page override"));
  assert.ok(customersHtml.includes("Wholesale account"));
  assert.ok(customersHtml.includes('value="WHOLESALER"'));
});

test("QC, stores, and export options localize display values without changing saved codes", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const { ParityPage } = source.load("components/ParityModules.tsx");
  const base = PHASE2_TRANSLATIONS.en;
  const t2 = {
    ...base,
    parity: {
      ...base.parity,
      qc: { ...base.parity.qc, title: "Quality override" },
      statuses: { ...base.parity.statuses, PASS: "Meets specification", DELIVERED: "Arrived" },
      consumableCategories: { ...base.parity.consumableCategories, PACKAGING_BAGS: "Bag inventory" },
      borderPosts: { ...base.parity.borderPosts, ISLAM_QALA: "Islam Qala port" },
    },
  };
  const props = {
    t: TRANSLATIONS.en, t2, canFinance: true, canProcess: true, canInventory: true, canExport: true,
    customers: [], contracts: [], invoices: [], tickets: [], zones: [], glAccounts: [], journals: [],
    supplierBills: [], qcLabTests: [{ testCode: "QC-1", batchCode: "B-1", saltGrade: "INDUSTRIAL_RAW_ROCK", naClPurityPct: 95, moisturePct: 2, iodinePpm: 0, insolublePct: 1 }],
    exportShipments: [{ shipmentCode: "EXP-1", buyerName: "Buyer", customsDeclNo: "C-1", truckPlate: "ABC", borderPost: "ISLAM_QALA", tonnageMt: 1, freightAfn: 100, status: "DELIVERED" }],
    consumables: [], governmentObligations: [], mineExpenses: [], onRun: async () => {},
  };
  const qcHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "qc" }));
  const storesHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "stores" }));
  const exportsHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "exports" }));

  assert.ok(qcHtml.includes("Quality override"));
  assert.ok(qcHtml.includes("Meets specification"));
  assert.ok(storesHtml.includes("Bag inventory"));
  assert.ok(storesHtml.includes('value="PACKAGING_BAGS"'));
  assert.ok(exportsHtml.includes("Islam Qala port"));
  assert.ok(exportsHtml.includes("Arrived"));
});

test("accounting, expenses, suppliers, and obligations use editable labels", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const { ParityPage } = source.load("components/ParityModules.tsx");
  const base = PHASE2_TRANSLATIONS.en;
  const t2 = {
    ...base,
    reports: {
      ...base.reports,
      expenseCategories: { ...base.reports.expenseCategories, EQUIPMENT_REPAIR: "Machine service" },
    },
    parity: {
      ...base.parity,
      accounting: { ...base.parity.accounting, title: "Ledger override" },
      accountTypes: { ...base.parity.accountTypes, ASSET: "Asset account" },
      statuses: { ...base.parity.statuses, UNPAID: "Awaiting payment", PENDING: "Needs review" },
    },
  };
  const props = {
    t: TRANSLATIONS.en, t2, canFinance: true, canProcess: false, canInventory: false, canExport: false,
    customers: [], contracts: [], invoices: [], tickets: [], zones: [],
    glAccounts: [{ code: "1000", name: "Cash", accountType: "ASSET", debitAfn: 100, creditAfn: 0 }],
    journals: [], supplierBills: [{ billNumber: "B-1", supplierName: "Supplier", category: "SPARE_PARTS", amountAfn: 25, dueDate: "2026-01-01", status: "UNPAID", paymentRef: "" }],
    qcLabTests: [], exportShipments: [], consumables: [],
    governmentObligations: [{ obligationCode: "G-1", title: "Road", obligationType: "CASH_PAYMENT", category: "ROAD", ministryOrAgency: "MoMP", budgetOrDueAfn: 100, paidOrSpentAfn: 0, dueDate: "2026-01-01", status: "PENDING" }],
    mineExpenses: [{ expenseCode: "E-1", category: "EQUIPMENT_REPAIR", description: "Repair", payee: "Supplier", amountAfn: 50, paymentAccountCode: "1000", receiptRef: "", recordedAt: "2026-01-01T00:00:00Z" }],
    onRun: async () => {},
  };
  const accountingHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "accounting" }));
  const expenseHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "expenses" }));
  const supplierHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "suppliers" }));
  const obligationHtml = renderToStaticMarkup(React.createElement(ParityPage, { ...props, tab: "obligations" }));

  assert.ok(accountingHtml.includes("Ledger override"));
  assert.ok(accountingHtml.includes("Asset account"));
  assert.ok(expenseHtml.includes("Machine service"));
  assert.ok(supplierHtml.includes("Awaiting payment"));
  assert.ok(obligationHtml.includes("Needs review"));
  assert.ok(obligationHtml.includes('value="CASH_PAYMENT"'));
});

test("HR and labor labels honor overrides while persisted status codes stay unchanged", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const base = PHASE2_TRANSLATIONS.en;
  const t2 = {
    ...base,
    hrHse: {
      ...base.hrHse,
      incidentTypes: { ...base.hrHse.incidentTypes, DUST_EXCEEDANCE: "Dust inspection" },
      severities: { ...base.hrHse.severities, LOW: "Routine" },
      salaryStatuses: { ...base.hrHse.salaryStatuses, PAID: "Settled" },
      attendanceStatuses: { ...base.hrHse.attendanceStatuses, PRESENT: "On site" },
      attendanceMethods: { ...base.hrHse.attendanceMethods, BIOMETRIC_FINGERPRINT: "Fingerprint scan" },
      syncStates: { ...base.hrHse.syncStates, PENDING_SYNC: "Waiting to sync" },
      laborTitle: "Worker registration override",
      laborRoleSuggestions: { ...base.hrHse.laborRoleSuggestions, "Pit Laborer": "Quarry worker" },
    },
  };
  const payrollRecord = {
    id: "pay-1", employeeCode: "EMP-1", fullName: "Worker One", tazkiraNo: "TK-1",
    roleTitle: "Worker", daysWorked: 5, dailyWageAfn: 500, tonBonusAfn: 100,
    overtimeAfn: 0, advancesDeductionAfn: 0, netPayableAfn: 2600, salaryStatus: "PAID",
  };
  const { HrHseModule } = source.load("components/HrHseModule.tsx");
  const { LaborDesk } = source.load("components/ParityModules.tsx");
  const hrHtml = renderToStaticMarkup(React.createElement(HrHseModule, {
    t: TRANSLATIONS.en, t2, currency: "AFN", usdToAfn: 71.5, role: "MINE_OWNER",
    zones: [{ id: "z1", code: "GHR-PIT-01", region: "Ghoryan", nameEn: "Zone", nameFa: "زون", namePs: "زون", zoneType: "PIT", gpsCoords: "", estimatedReservesMt: 100, dailyTargetMt: 1, todayExtractedMt: 0, isActive: true }],
    payrollRecords: [payrollRecord],
    attendanceRecords: [{ id: "a1", clientSyncId: "sync-1", employeeCode: "EMP-1", fullName: "Worker One", shiftCode: "SHIFT_A_DAY", method: "BIOMETRIC_FINGERPRINT", checkInAt: "2026-01-01T08:00:00Z", status: "PRESENT", syncState: "PENDING_SYNC" }],
    ppeIssuances: [],
    hseIncidents: [{ id: "h1", zoneCode: "GHR-PIT-01", incidentType: "DUST_EXCEEDANCE", severity: "LOW", description: "Inspection", ppeCompliant: true, reportedBy: "Owner", reportedAt: "2026-01-01T08:00:00Z" }],
    onCreateIncident: async () => {}, onCheckInAttendance: async () => {}, onIssuePpe: async () => {},
  }));
  const laborHtml = renderToStaticMarkup(React.createElement(LaborDesk, {
    t2, records: [payrollRecord], zones: [], canPayroll: true, canFinance: true, onRun: async () => {},
  }));

  for (const label of ["Dust inspection", "Routine", "Settled", "On site", "Fingerprint scan", "Waiting to sync"]) {
    assert.ok(hrHtml.includes(label), `missing HR override: ${label}`);
  }
  assert.ok(!hrHtml.includes("DUST_EXCEEDANCE"));
  assert.ok(!hrHtml.includes("PRESENT"));
  assert.ok(laborHtml.includes("Worker registration override"));
  assert.ok(laborHtml.includes("Quarry worker"));
  assert.ok(laborHtml.includes('value="Pit Laborer"'));
  assert.ok(laborHtml.includes("Settled"));
  assert.equal(payrollRecord.salaryStatus, "PAID");
});

test("audit activity uses editable action and entity labels and an empty state", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { AuditLogModule } = source.load("components/AuditLogModule.tsx");
  const t = {
    ...TRANSLATIONS.en,
    audit: {
      ...TRANSLATIONS.en.audit,
      noEntries: "No audit activity",
      actions: { ...TRANSLATIONS.en.audit.actions, VOID_APPROVE: "Void accepted" },
      tables: { ...TRANSLATIONS.en.audit.tables, weighbridge_tickets: "Scale records" },
    },
  };
  const props = { t, role: "MINE_OWNER", logs: [] };
  const emptyHtml = renderToStaticMarkup(React.createElement(AuditLogModule, props));
  const logHtml = renderToStaticMarkup(React.createElement(AuditLogModule, {
    ...props,
    logs: [{ id: "audit-1", tableName: "weighbridge_tickets", recordRef: "TKT-1", action: "VOID_APPROVE", summary: "Approved", actorName: "Owner", actorRole: "MINE_OWNER", createdAt: "2026-01-01T00:00:00Z" }],
  }));

  assert.ok(emptyHtml.includes("No audit activity"));
  assert.ok(logHtml.includes("Void accepted"));
  assert.ok(logHtml.includes("Scale records"));
  assert.ok(!logHtml.includes("VOID_APPROVE"));
  assert.ok(!logHtml.includes("weighbridge_tickets"));
});

test("settings owner restriction remains in place and its UI labels are editable", () => {
  const { TRANSLATIONS } = source.load("lib/i18n.ts");
  const { PHASE2_TRANSLATIONS } = source.load("lib/i18n-phase2.ts");
  const { SettingsModule } = source.load("components/SettingsModule.tsx");
  const t2 = {
    ...PHASE2_TRANSLATIONS.en,
    settings: {
      ...PHASE2_TRANSLATIONS.en.settings,
      title: "Configuration override",
      restrictedDescription: "Only the owner can manage company settings.",
      languageSection: "Language override",
    },
  };
  const html = renderToStaticMarkup(React.createElement(SettingsModule, {
    t: TRANSLATIONS.en, t2, role: "FINANCE_OFFICER", lang: "en", onLanguageChange: () => {},
    loadSettings: async () => { throw new Error("should not load owner settings"); },
    saveSettings: async () => null, onChanged: async () => {},
  }));

  assert.ok(html.includes("Configuration override"));
  assert.ok(html.includes("Only the owner can manage company settings."));
  assert.ok(html.includes("Language override"));
  assert.ok(!html.includes("Company name"));
});
