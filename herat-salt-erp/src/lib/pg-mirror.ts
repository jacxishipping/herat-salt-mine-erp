import crypto from "crypto";
import { getSecret } from "@/lib/auth";
import { getPgPool } from "@/lib/db";
import {
  fetchMirroredLedgers,
  persistExtractionLogPg,
  persistFinancialEntryPg,
  persistWeighbridgeTicketPg,
  voidWeighbridgeTicketPg,
} from "@/lib/db";
import { readAppSettings, readOperators } from "@/lib/settings-db";
import type { ErpServerState } from "@/lib/server-store";
import type {
  ExtractionLog,
  FinancialEntry,
  HseIncident,
  WeighbridgeTicket,
} from "@/types/erp";

const TICKET_IDS: Record<string, string> = {
  "KNT-2026-001842": "d2010000-0000-4000-8000-000000000201",
  "KNT-2026-001843": "d2010000-0000-4000-8000-000000000202",
  "KNT-2026-001844": "d2010000-0000-4000-8000-000000000203",
};

const OPERATOR = "owner@heratsalt.af";

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function stableUuid(key: string): string {
  const bytes = crypto.createHash("sha256").update(key).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function financeId(entry: FinancialEntry): string {
  if (entry.clientSyncId) return entry.clientSyncId;
  const ref = `${entry.hawalaCode || ""} ${entry.bankRef || ""}`;
  if (ref.includes("HW-9921")) return "a1000000-0000-4000-8000-000000000011";
  if (ref.includes("884120")) return "a1000000-0000-4000-8000-000000000012";
  return stableUuid(`finance:${entry.id}:${ref}:${entry.amount}`);
}

function hseId(incident: HseIncident): string {
  if (incident.clientSyncId) return incident.clientSyncId;
  if (incident.description.includes("PM10")) return "b2010000-0000-4000-8000-000000000301";
  if (incident.description.toLowerCase().includes("reversing")) return "b2010000-0000-4000-8000-000000000302";
  return stableUuid(`hse:${incident.zoneCode}:${incident.incidentType}:${incident.description}`);
}

function extractionId(log: ExtractionLog): string {
  if (log.crewLeadName.startsWith("Eng. Ahmadullah")) return "c1010000-0000-4000-8000-000000000101";
  if (log.crewLeadName.startsWith("Zabihullah")) return "c1010000-0000-4000-8000-000000000102";
  if (log.crewLeadName.startsWith("Haji Gulabuddin")) return "c1010000-0000-4000-8000-000000000103";
  return log.clientSyncId;
}

async function run(sql: string, params: unknown[] = []): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  try {
    await pool.query(sql, params);
  } catch (err) {
    console.error("pg-mirror", err instanceof Error ? err.message : err);
    throw err;
  }
}

async function userId(email = OPERATOR): Promise<string | null> {
  const pool = getPgPool();
  if (!pool) return null;
  const res = await pool.query(
    "SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1",
    [email]
  );
  if (res.rows[0]?.id) return String(res.rows[0].id);
  const owner = await pool.query("SELECT id FROM users WHERE role = 'MINE_OWNER' LIMIT 1");
  return owner.rows[0]?.id ? String(owner.rows[0].id) : null;
}

function assignIdentities(store: ErpServerState) {
  for (const ticket of store.weighbridgeTickets) {
    const canonical = TICKET_IDS[ticket.ticketNumber];
    if (canonical) ticket.clientSyncId = canonical;
    const net = ticket.grossWeightKg - ticket.tareWeightKg;
    const when = new Date(ticket.weighOutAt).toISOString();
    if (ticket.qrPayloadHash.length !== 64 && Number.isFinite(net)) {
      ticket.qrPayloadHash = crypto
        .createHmac("sha256", getSecret())
        .update(`${ticket.ticketNumber}|${ticket.truckPlate}|${net}|${when}`)
        .digest("hex")
        .toUpperCase();
      ticket.weighOutAt = when;
    }
  }
  for (const log of store.extractionLogs) log.clientSyncId = extractionId(log);
  for (const entry of store.financialLedger) entry.clientSyncId = financeId(entry);
  for (const incident of store.hseIncidents) incident.clientSyncId = hseId(incident);
}

function collapseTickets(store: ErpServerState, remote: WeighbridgeTicket[]) {
  const byNumber = new Map<string, WeighbridgeTicket>();
  for (const ticket of store.weighbridgeTickets) {
    const prev = byNumber.get(ticket.ticketNumber);
    if (!prev || (ticket.unitPriceAfnPerMt > 0 && prev.unitPriceAfnPerMt <= 0)) {
      if (prev) copyTicketMoney(ticket, prev);
      byNumber.set(ticket.ticketNumber, ticket);
    } else {
      copyTicketMoney(prev, ticket);
    }
  }
  for (const ticket of remote) {
    const local =
      byNumber.get(ticket.ticketNumber) ||
      [...byNumber.values()].find((item) => item.clientSyncId === ticket.clientSyncId);
    if (!local) {
      byNumber.set(ticket.ticketNumber, ticket);
      continue;
    }
    if (local.ticketNumber !== ticket.ticketNumber) {
      byNumber.delete(local.ticketNumber);
      local.ticketNumber = ticket.ticketNumber;
      byNumber.set(ticket.ticketNumber, local);
    }
    local.clientSyncId = ticket.clientSyncId || local.clientSyncId;
    local.saltGrade = ticket.saltGrade;
    local.paymentMethod = ticket.paymentMethod;
    local.status = ticket.status;
    local.voidReason = ticket.voidReason || local.voidReason;
    local.voidApprovedBy = ticket.voidApprovedBy || local.voidApprovedBy;
    local.grossWeightKg = ticket.grossWeightKg || local.grossWeightKg;
    local.tareWeightKg = ticket.tareWeightKg || local.tareWeightKg;
    local.netWeightKg = ticket.netWeightKg || local.netWeightKg;
    if (ticket.qrPayloadHash.length === 64) local.qrPayloadHash = ticket.qrPayloadHash;
    if (ticket.counterpartyName) local.counterpartyName = ticket.counterpartyName;
    if (ticket.unitPriceAfnPerMt) local.unitPriceAfnPerMt = ticket.unitPriceAfnPerMt;
    if (ticket.lockedUsdToAfn) local.lockedUsdToAfn = ticket.lockedUsdToAfn;
    if (ticket.paymentMethod) local.paymentMethod = ticket.paymentMethod;
    if (ticket.hawalaRef) local.hawalaRef = ticket.hawalaRef;
    if (ticket.destinationDetail) local.destinationDetail = ticket.destinationDetail;
    local.syncState = "SYNCED";
  }
  store.weighbridgeTickets = [...byNumber.values()];
}

function copyTicketMoney(target: WeighbridgeTicket, source: WeighbridgeTicket) {
  if (!target.counterpartyName) target.counterpartyName = source.counterpartyName;
  if (!target.unitPriceAfnPerMt) target.unitPriceAfnPerMt = source.unitPriceAfnPerMt;
  if (!target.hawalaRef) target.hawalaRef = source.hawalaRef;
  if (!target.destinationDetail) target.destinationDetail = source.destinationDetail;
  if (!target.lockedUsdToAfn) target.lockedUsdToAfn = source.lockedUsdToAfn;
}

function collapseExtractions(store: ErpServerState, remote: ExtractionLog[]) {
  const byKey = new Map<string, ExtractionLog>();
  const keyOf = (log: ExtractionLog) =>
    `${log.zoneCode}|${log.crewLeadName}|${log.rawTonnageMt}`;
  for (const log of store.extractionLogs) {
    log.clientSyncId = extractionId(log);
    if (!byKey.has(keyOf(log))) byKey.set(keyOf(log), log);
  }
  for (const log of remote) {
    const local = byKey.get(keyOf(log)) || [...byKey.values()].find((item) => item.clientSyncId === log.clientSyncId);
    if (!local) byKey.set(keyOf(log), log);
    else {
      local.clientSyncId = log.clientSyncId;
      local.rawTonnageMt = log.rawTonnageMt;
      local.syncState = "SYNCED";
    }
  }
  store.extractionLogs = [...byKey.values()];
}

export async function reconcileStore(store: ErpServerState): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) return false;
  assignIdentities(store);
  const before = JSON.stringify(store.weighbridgeTickets.map((t) => [t.ticketNumber, t.status, t.clientSyncId]));
  const mirrored = await fetchMirroredLedgers();
  if (mirrored) {
    collapseTickets(store, mirrored.tickets);
    collapseExtractions(store, mirrored.extractions);
  }
  await pullOperations(store);
  await pushStore(store);
  const after = JSON.stringify(store.weighbridgeTickets.map((t) => [t.ticketNumber, t.status, t.clientSyncId]));
  return before !== after;
}

async function pullOperations(store: ErpServerState) {
  const pool = getPgPool();
  if (!pool) return;
  const [zones, rate, stock, finance, hse, customers, invoices, payroll, expenses] = await Promise.all([
    pool.query("SELECT code, gps_coords, today_extracted_mt, estimated_reserves_mt, daily_target_mt FROM mine_zones"),
    pool.query("SELECT usd_to_afn FROM exchange_rates ORDER BY rate_date DESC LIMIT 1"),
    pool.query("SELECT warehouse_code, salt_grade, quantity_mt, capacity_mt FROM warehouse_stock"),
    pool.query(
      `SELECT client_sync_id::text, entry_type, counterparty, currency::text, amount, locked_usd_to_afn,
              amount_afn_equiv, method::text, hawala_saraf_name, hawala_code, bank_ref, recorded_at
       FROM financial_ledger ORDER BY recorded_at DESC`
    ),
    pool.query(
      `SELECT h.client_sync_id::text, z.code, h.incident_type, h.severity::text, h.description,
              h.ppe_compliant, h.reported_at
       FROM hse_incidents h LEFT JOIN mine_zones z ON z.id = h.zone_id`
    ),
    pool.query(
      `SELECT code, company_name, customer_type, COALESCE(phone, ''), credit_limit_afn, outstanding_afn, preferred_currency::text
       FROM customers`
    ),
    pool.query(
      `SELECT i.invoice_number, COALESCE(t.ticket_number, ''), c.company_name, i.quantity_mt, i.subtotal_amount,
              i.paid_afn, i.locked_usd_to_afn, i.status, i.issued_at
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       LEFT JOIN weighbridge_tickets t ON t.id = i.ticket_id`
    ),
    pool.query(
      `SELECT employee_code, full_name, tazkira_no, role_title, days_worked, daily_wage_afn, ton_bonus_afn,
              advances_deduction_afn, salary_status
       FROM employees`
    ),
    pool.query(
      `SELECT expense_code, category, description, payee, amount_afn, payment_account_code,
              COALESCE(receipt_ref, '') AS receipt_ref, created_at
       FROM mine_expenses
       ORDER BY created_at DESC`
    ),
  ]);

  try {
    const settings = await readAppSettings();
    if (settings) store.appSettings = settings;
    const operators = await readOperators();
    if (operators.length > 0) store.operators = operators;
  } catch (err) {
    console.error("pg-mirror settings", err instanceof Error ? err.message : err);
  }
  store.mineExpenses = expenses.rows.map((row) => ({
    expenseCode: String(row.expense_code),
    category: String(row.category),
    description: String(row.description || ""),
    payee: String(row.payee || ""),
    amountAfn: num(row.amount_afn),
    paymentAccountCode: String(row.payment_account_code || ""),
    receiptRef: String(row.receipt_ref || ""),
    recordedAt: new Date(String(row.created_at)).toISOString(),
  }));
  if (rate.rows[0]) store.usdToAfn = num(rate.rows[0].usd_to_afn);
  for (const row of zones.rows) {
    const zone = store.zones.find((item) => item.code === row.code);
    if (!zone) continue;
    if (row.gps_coords) zone.gpsCoords = String(row.gps_coords);
    zone.todayExtractedMt = num(row.today_extracted_mt) || zone.todayExtractedMt;
    zone.estimatedReservesMt = num(row.estimated_reserves_mt);
    zone.dailyTargetMt = num(row.daily_target_mt);
  }
  for (const row of stock.rows) {
    const item = store.warehouseStock.find(
      (stockItem) => stockItem.warehouseCode === row.warehouse_code && stockItem.saltGrade === row.salt_grade
    );
    if (item) item.quantityMt = num(row.quantity_mt);
  }
  for (const row of finance.rows) {
    const syncId = String(row.client_sync_id || "");
    if (!syncId) continue;
    const existing = store.financialLedger.find((entry) => entry.clientSyncId === syncId);
    if (existing) {
      existing.counterparty = String(row.counterparty || existing.counterparty);
      existing.hawalaSarafName = row.hawala_saraf_name || undefined;
      existing.hawalaCode = row.hawala_code || undefined;
      existing.bankRef = row.bank_ref || existing.bankRef;
      existing.recordedAt = new Date(String(row.recorded_at)).toISOString();
      continue;
    }
    store.financialLedger.push({
      id: `fin-${syncId.slice(0, 8)}`,
      clientSyncId: syncId,
      entryType: row.entry_type,
      counterparty: String(row.counterparty || ""),
      currency: row.currency,
      amount: num(row.amount),
      lockedUsdToAfn: num(row.locked_usd_to_afn),
      amountAfnEquiv: num(row.amount_afn_equiv),
      method: row.method,
      hawalaSarafName: row.hawala_saraf_name || undefined,
      hawalaCode: row.hawala_code || undefined,
      bankRef: row.bank_ref || undefined,
      recordedBy: "PostgreSQL",
      recordedAt: new Date(String(row.recorded_at)).toISOString(),
    });
  }
  for (const row of hse.rows) {
    const syncId = String(row.client_sync_id || "");
    if (!syncId || store.hseIncidents.some((incident) => incident.clientSyncId === syncId)) continue;
    store.hseIncidents.push({
      id: `hse-${syncId.slice(0, 8)}`,
      clientSyncId: syncId,
      zoneCode: String(row.code || ""),
      incidentType: row.incident_type,
      severity: row.severity,
      description: String(row.description),
      ppeCompliant: Boolean(row.ppe_compliant),
      reportedBy: "PostgreSQL",
      reportedAt: new Date(String(row.reported_at)).toISOString(),
      syncState: "SYNCED",
    });
  }
  const customerCodes = new Set(customers.rows.map((row) => String(row.code)));
  store.customers = store.customers.filter(
    (customer) => !customer.code.startsWith("CUS-W-") || customerCodes.has(customer.code)
  );
  for (const row of customers.rows) {
    const code = String(row.code);
    const allowedTypes = ["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"] as const;
    const customerType = allowedTypes.find((item) => item === row.customer_type) ?? "WHOLESALER";
    const existing = store.customers.find((customer) => customer.code === code);
    if (existing) {
      existing.companyName = String(row.company_name);
      existing.customerType = customerType;
      existing.phone = String(row.phone || "");
      existing.creditLimitAfn = num(row.credit_limit_afn);
      existing.outstandingAfn = num(row.outstanding_afn);
      existing.preferredCurrency = row.preferred_currency === "USD" ? "USD" : "AFN";
      continue;
    }
    store.customers.push({
      id: `cust-${code}`,
      code,
      companyName: String(row.company_name),
      customerType,
      phone: String(row.phone || ""),
      creditLimitAfn: num(row.credit_limit_afn),
      outstandingAfn: num(row.outstanding_afn),
      preferredCurrency: row.preferred_currency === "USD" ? "USD" : "AFN",
    });
  }
  for (const row of invoices.rows) {
    const invoiceNumber = String(row.invoice_number);
    const existing = store.invoices.find((invoice) => invoice.invoiceNumber === invoiceNumber);
    if (existing) {
      existing.ticketNumber = String(row.ticket_number || existing.ticketNumber);
      existing.customerName = String(row.company_name);
      existing.quantityMt = num(row.quantity_mt);
      existing.totalAfn = num(row.subtotal_amount);
      existing.paidAfn = num(row.paid_afn);
      existing.lockedUsdToAfn = num(row.locked_usd_to_afn);
      existing.status = row.status === "PAID" || row.status === "PARTIAL" ? row.status : "ISSUED";
      existing.issuedAt = new Date(String(row.issued_at)).toISOString();
      continue;
    }
    const status = String(row.status);
    store.invoices.push({
      id: `inv-${invoiceNumber}`,
      invoiceNumber,
      ticketNumber: String(row.ticket_number || ""),
      customerName: String(row.company_name),
      quantityMt: num(row.quantity_mt),
      totalAfn: num(row.subtotal_amount),
      paidAfn: num(row.paid_afn),
      lockedUsdToAfn: num(row.locked_usd_to_afn),
      status: status === "PAID" || status === "PARTIAL" ? status : "ISSUED",
      issuedAt: new Date(String(row.issued_at)).toISOString(),
    });
  }
  for (const row of payroll.rows) {
    const employeeCode = String(row.employee_code);
    const days = Number(row.days_worked) || 0;
    const daily = num(row.daily_wage_afn);
    const bonus = num(row.ton_bonus_afn);
    const advances = num(row.advances_deduction_afn);
    const salaryStatus = row.salary_status === "PAID" ? "PAID" : "UNPAID";
    const earned = Math.max(0, Math.round((days * daily + bonus - advances) * 100) / 100);
    const existing = store.payrollRecords.find((employee) => employee.employeeCode === employeeCode);
    const next = {
      fullName: String(row.full_name),
      tazkiraNo: String(row.tazkira_no),
      roleTitle: String(row.role_title),
      daysWorked: days,
      dailyWageAfn: daily,
      tonBonusAfn: bonus,
      overtimeAfn: 0,
      advancesDeductionAfn: advances,
      salaryStatus: salaryStatus as "PAID" | "UNPAID",
      netPayableAfn: salaryStatus === "PAID" ? 0 : earned,
    };
    if (existing) {
      Object.assign(existing, next);
      continue;
    }
    store.payrollRecords.push({
      id: `emp-${employeeCode}`,
      employeeCode,
      ...next,
    });
  }
  try {
    await pullDesktopModules(store);
  } catch (err) {
    console.error("pg-mirror desktop modules", err instanceof Error ? err.message : err);
  }
}

const SALT_GRADES = new Set([
  "INDUSTRIAL_RAW_ROCK",
  "REFINED_IODIZED_25KG",
  "REFINED_IODIZED_50KG",
  "REFINED_IODIZED_1KG",
  "LIVESTOCK_SALT_BLOCK",
  "DEICING_CHEMICAL",
]);

async function pullDesktopModules(store: ErpServerState) {
  const pool = getPgPool();
  if (!pool) return;
  const [accounts, journals, bills, tests, shipments, items, obligations, contracts] = await Promise.all([
    pool.query(
      `SELECT c.code, c.name, c.account_type,
              COALESCE(SUM(l.debit_afn), 0) AS debit_afn,
              COALESCE(SUM(l.credit_afn), 0) AS credit_afn
       FROM chart_of_accounts c
       LEFT JOIN journal_lines l ON l.account_code = c.code
       GROUP BY c.code, c.name, c.account_type
       ORDER BY c.code`
    ),
    pool.query(
      `SELECT e.entry_number, e.entry_date, e.memo,
              d.account_code AS debit_code, c.account_code AS credit_code, d.debit_afn AS amount
       FROM journal_entries e
       JOIN LATERAL (
         SELECT account_code, debit_afn FROM journal_lines
         WHERE journal_id = e.id AND debit_afn > 0 ORDER BY id LIMIT 1
       ) d ON TRUE
       JOIN LATERAL (
         SELECT account_code FROM journal_lines
         WHERE journal_id = e.id AND credit_afn > 0 ORDER BY id LIMIT 1
       ) c ON TRUE
       ORDER BY e.entry_date DESC`
    ),
    pool.query(
      `SELECT bill_number, supplier_name, category, amount_afn, due_date, status, COALESCE(payment_ref, '') AS payment_ref
       FROM supplier_bills ORDER BY created_at DESC`
    ),
    pool.query(
      `SELECT test_code, batch_code, salt_grade, nacl_purity_pct, moisture_pct, iodine_ppm, insoluble_pct, status, tested_by, tested_at
       FROM qc_lab_tests ORDER BY tested_at DESC`
    ),
    pool.query(
      `SELECT shipment_code, customs_decl_no, border_post, buyer_name, truck_plate, tonnage_mt, freight_afn, status, updated_at
       FROM export_shipments ORDER BY updated_at DESC`
    ),
    pool.query(
      `SELECT sku_code, item_name, category, unit, stock_qty, reorder_level, unit_cost_afn
       FROM consumable_items ORDER BY sku_code`
    ),
    pool.query(
      `SELECT obligation_code, title, obligation_type, category, ministry_or_agency, budget_or_due_afn,
              paid_or_spent_afn, due_date, status, COALESCE(reference_doc, '') AS reference_doc
       FROM government_obligations ORDER BY due_date`
    ),
    pool.query(
      `SELECT contract_code, customer_name, salt_grade, contracted_mt, delivered_mt, tier_price_afn_per_mt,
              currency, valid_until, status
       FROM tonnage_contracts`
    ),
  ]);
  const accountTypes = new Set(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]);
  store.glAccounts = accounts.rows
    .filter((row) => accountTypes.has(String(row.account_type)))
    .map((row) => ({
      code: String(row.code),
      name: String(row.name),
      accountType: String(row.account_type) as "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE",
      debitAfn: num(row.debit_afn),
      creditAfn: num(row.credit_afn),
    }));
  store.journals = journals.rows.map((row) => ({
    entryNumber: String(row.entry_number),
    entryDate: new Date(String(row.entry_date)).toISOString(),
    memo: String(row.memo || ""),
    debitAccountCode: String(row.debit_code),
    creditAccountCode: String(row.credit_code),
    amountAfn: num(row.amount),
  }));
  store.supplierBills = bills.rows.map((row) => ({
    billNumber: String(row.bill_number),
    supplierName: String(row.supplier_name),
    category: String(row.category),
    amountAfn: num(row.amount_afn),
    dueDate: String(row.due_date).slice(0, 10),
    status: row.status === "PAID" ? "PAID" as const : "UNPAID" as const,
    paymentRef: String(row.payment_ref || ""),
  }));
  store.qcLabTests = tests.rows.map((row) => ({
    testCode: String(row.test_code),
    batchCode: String(row.batch_code),
    saltGrade: String(row.salt_grade),
    naClPurityPct: num(row.nacl_purity_pct),
    moisturePct: num(row.moisture_pct),
    iodinePpm: num(row.iodine_ppm),
    insolublePct: num(row.insoluble_pct),
    status: String(row.status),
    testedBy: String(row.tested_by),
    testedAt: new Date(String(row.tested_at)).toISOString(),
  }));
  const shipmentStatus = new Set(["AT_MINE", "IN_TRANSIT", "BORDER_CLEARED", "DELIVERED"]);
  store.exportShipments = shipments.rows.map((row) => ({
    shipmentCode: String(row.shipment_code),
    customsDeclNo: String(row.customs_decl_no),
    borderPost: String(row.border_post),
    buyerName: String(row.buyer_name),
    truckPlate: String(row.truck_plate),
    tonnageMt: num(row.tonnage_mt),
    freightAfn: num(row.freight_afn),
    status: (shipmentStatus.has(String(row.status)) ? String(row.status) : "AT_MINE") as
      "AT_MINE" | "IN_TRANSIT" | "BORDER_CLEARED" | "DELIVERED",
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  }));
  store.consumables = items.rows.map((row) => ({
    skuCode: String(row.sku_code),
    itemName: String(row.item_name),
    category: String(row.category),
    unit: String(row.unit),
    stockQty: num(row.stock_qty),
    reorderLevel: num(row.reorder_level),
    unitCostAfn: num(row.unit_cost_afn),
  }));
  const govTypes = new Set(["CASH_PAYMENT", "BUILD_PROJECT"]);
  const govStatus = new Set(["PENDING", "IN_PROGRESS", "COMPLETED"]);
  store.governmentObligations = obligations.rows.map((row) => ({
    obligationCode: String(row.obligation_code),
    title: String(row.title),
    obligationType: (govTypes.has(String(row.obligation_type)) ? String(row.obligation_type) : "CASH_PAYMENT") as
      "CASH_PAYMENT" | "BUILD_PROJECT",
    category: String(row.category),
    ministryOrAgency: String(row.ministry_or_agency),
    budgetOrDueAfn: num(row.budget_or_due_afn),
    paidOrSpentAfn: num(row.paid_or_spent_afn),
    dueDate: String(row.due_date).slice(0, 10),
    status: (govStatus.has(String(row.status)) ? String(row.status) : "PENDING") as
      "PENDING" | "IN_PROGRESS" | "COMPLETED",
    referenceDoc: String(row.reference_doc || ""),
  }));
  store.contracts = contracts.rows
    .filter((row) => SALT_GRADES.has(String(row.salt_grade)))
    .map((row) => ({
      id: `ctr-${row.contract_code}`,
      contractCode: String(row.contract_code),
      customerName: String(row.customer_name),
      saltGrade: String(row.salt_grade) as ErpServerState["contracts"][number]["saltGrade"],
      contractedMt: num(row.contracted_mt),
      deliveredMt: num(row.delivered_mt),
      tierPriceAfnPerMt: num(row.tier_price_afn_per_mt),
      currency: row.currency === "USD" ? "USD" as const : "AFN" as const,
      validUntil: row.valid_until ? String(row.valid_until).slice(0, 10) : "",
      status: row.status === "COMPLETED" ? "COMPLETED" as const : "ACTIVE" as const,
    }));
}

export async function pushStore(store: ErpServerState): Promise<void> {
  if (!getPgPool()) return;
  assignIdentities(store);
  const actor = (await userId()) || "";
  if (!actor) throw new Error("A PostgreSQL operator is required to synchronize the ERP ledger.");

  for (const zone of store.zones) {
    await run(
      `UPDATE mine_zones
       SET gps_coords = COALESCE($2, gps_coords),
           today_extracted_mt = $3,
           estimated_reserves_mt = $4,
           daily_target_mt = $5
       WHERE code = $1`,
      [zone.code, zone.gpsCoords || null, zone.todayExtractedMt, zone.estimatedReservesMt, zone.dailyTargetMt]
    );
  }

  await run(
    `INSERT INTO exchange_rates (rate_date, usd_to_afn, source)
     VALUES (CURRENT_DATE, $1, 'ERP')
     ON CONFLICT (rate_date) DO UPDATE SET usd_to_afn = EXCLUDED.usd_to_afn`,
    [store.usdToAfn]
  );

  for (const asset of store.fleetAssets) {
    await run(
      `INSERT INTO equipment_fleet (asset_code, name, category, engine_hours, status, last_service_date, next_service_hours, downtime_hours_month)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (asset_code) DO UPDATE SET
         engine_hours = EXCLUDED.engine_hours,
         status = EXCLUDED.status,
         next_service_hours = EXCLUDED.next_service_hours,
         downtime_hours_month = EXCLUDED.downtime_hours_month`,
      [
        asset.assetCode,
        asset.name,
        asset.category,
        asset.engineHours,
        asset.status,
        asset.lastServiceDate || null,
        asset.nextServiceHours,
        asset.downtimeHoursMonth,
      ]
    );
  }

  for (const ticket of store.weighbridgeTickets) {
    const status = ticket.status === "VOIDED" ? "VOID_PENDING" : ticket.status;
    try {
      await persistWeighbridgeTicketPg({
        clientSyncId: ticket.clientSyncId,
        ticketNumber: ticket.ticketNumber,
        direction: ticket.direction,
        truckPlate: ticket.truckPlate,
        driverName: ticket.driverName,
        driverTazkira: ticket.driverTazkira,
        saltGrade: ticket.saltGrade,
        destinationType: ticket.destinationType,
        destinationDetail: ticket.destinationDetail,
        grossWeightKg: ticket.grossWeightKg,
        tareWeightKg: ticket.tareWeightKg,
        scaleDeviceId: ticket.scaleDeviceId || "KANTA-GHR-01",
        qrPayloadHash: ticket.qrPayloadHash,
        weighOutAt: new Date(ticket.weighOutAt).toISOString(),
        offlineCreatedAt: ticket.offlineCreatedAt || ticket.weighOutAt,
        zoneCode: ticket.zoneCode,
        operatorEmail: OPERATOR,
        counterpartyName: ticket.counterpartyName,
        paymentMethod: ticket.paymentMethod,
        hawalaRef: ticket.hawalaRef,
        unitPriceAfnPerMt: ticket.unitPriceAfnPerMt,
        lockedUsdToAfn: ticket.lockedUsdToAfn,
        status,
      });
      if (ticket.status === "VOID_PENDING" || ticket.status === "VOIDED") {
        await voidWeighbridgeTicketPg({
          ticketNumber: ticket.ticketNumber,
          status: ticket.status,
          reason: ticket.voidReason || "Void recorded in the ERP ledger",
          approverEmail: ticket.status === "VOIDED" ? OPERATOR : undefined,
        });
      }
    } catch (err) {
      console.error("pg-mirror ticket", err instanceof Error ? err.message : err);
      throw err;
    }
  }

  for (const log of store.extractionLogs) {
    try {
      await persistExtractionLogPg({
        clientSyncId: log.clientSyncId,
        zoneCode: log.zoneCode,
        shiftCode: log.shiftCode,
        logDate: log.logDate || new Date(log.offlineCreatedAt).toISOString().slice(0, 10),
        method: log.method,
        rawTonnageMt: log.rawTonnageMt,
        crewLeadName: log.crewLeadName,
        fuelUsedL: log.fuelUsedL,
        engineHoursDelta: log.engineHoursDelta,
        moisturePct: log.moisturePct,
        offlineCreatedAt: log.offlineCreatedAt,
        operatorEmail: OPERATOR,
      });
    } catch (err) {
      console.error("pg-mirror extraction", err instanceof Error ? err.message : err);
      throw err;
    }
  }

  for (const item of store.warehouseStock) {
    await run(
      `INSERT INTO warehouse_stock (warehouse_code, salt_grade, quantity_mt, capacity_mt)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (warehouse_code, salt_grade) DO NOTHING`,
      [item.warehouseCode, item.saltGrade, item.quantityMt, null]
    );
  }

  for (const transfer of store.inventoryTransfers) {
    await run(
      `INSERT INTO inventory_transfers (transfer_code, transfer_type, from_warehouse, to_warehouse, salt_grade, quantity_mt, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (transfer_code) DO NOTHING`,
      [
        transfer.transferCode,
        transfer.type,
        transfer.fromWarehouseCode,
        transfer.toWarehouseCode || null,
        transfer.saltGrade,
        transfer.quantityMt,
        transfer.reason,
      ]
    );
  }

  for (const batch of store.processingBatches) {
    await run(
      `INSERT INTO processing_batches (
         batch_code, intake_tonnage_mt, output_tonnage_mt, salt_grade, iodine_ppm, moisture_after_pct, warehouse_id, supervisor_id
       )
       SELECT $1,$2,$3,$4::salt_grade,$5,$6, w.id, $7::uuid
       FROM warehouses w WHERE w.code = $8
       ON CONFLICT (batch_code) DO NOTHING`,
      [
        batch.batchCode,
        batch.intakeTonnageMt,
        batch.outputTonnageMt,
        batch.saltGrade,
        batch.iodinePpm,
        batch.moistureAfterPct,
        actor,
        batch.warehouseCode,
      ]
    );
  }

  for (const customer of store.customers) {
    await run(
      `INSERT INTO customers (code, company_name, customer_type, credit_limit_usd, credit_limit_afn, outstanding_afn, preferred_currency, phone)
       VALUES ($1,$2,$3,$4,$5,$6,'AFN',$7)
       ON CONFLICT (code) DO UPDATE SET
         credit_limit_afn = EXCLUDED.credit_limit_afn`,
      [
        customer.code,
        customer.companyName,
        customer.customerType,
        Math.round((customer.creditLimitAfn / Math.max(store.usdToAfn, 1)) * 100) / 100,
        customer.creditLimitAfn,
        customer.outstandingAfn,
        customer.phone || null,
      ]
    );
  }

  for (const contract of store.contracts) {
    await run(
      `INSERT INTO tonnage_contracts (contract_code, customer_name, salt_grade, contracted_mt, delivered_mt, tier_price_afn_per_mt, currency, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (contract_code) DO UPDATE SET
         delivered_mt = GREATEST(tonnage_contracts.delivered_mt, EXCLUDED.delivered_mt),
         status = EXCLUDED.status`,
      [
        contract.contractCode,
        contract.customerName,
        contract.saltGrade,
        contract.contractedMt,
        contract.deliveredMt,
        contract.tierPriceAfnPerMt,
        contract.currency,
        contract.status,
      ]
    );
  }

  const rate = await getPgPool()!.query("SELECT id FROM exchange_rates ORDER BY rate_date DESC LIMIT 1");
  const rateId = rate.rows[0]?.id ? String(rate.rows[0].id) : null;
  for (const invoice of store.invoices) {
    if (!rateId || invoice.quantityMt <= 0) continue;
    await run(
      `INSERT INTO invoices (
         invoice_number, customer_id, ticket_id, currency, exchange_rate_id, locked_usd_to_afn,
         unit_price, quantity_mt, subtotal_amount, status, issued_by, paid_afn
       )
       SELECT $1, c.id, t.id, 'AFN', $2::uuid, $3, $4, $5, $6, $7, $8::uuid, $9
       FROM customers c
       LEFT JOIN weighbridge_tickets t ON t.ticket_number = $10
       WHERE c.company_name = $11
       ON CONFLICT (invoice_number) DO UPDATE SET
         paid_afn = GREATEST(invoices.paid_afn, EXCLUDED.paid_afn),
         status = CASE
           WHEN invoices.status = 'VOIDED' THEN invoices.status
           WHEN GREATEST(invoices.paid_afn, EXCLUDED.paid_afn) >= invoices.subtotal_amount THEN 'PAID'
           WHEN GREATEST(invoices.paid_afn, EXCLUDED.paid_afn) > 0 THEN 'PARTIAL'
           ELSE EXCLUDED.status END`,
      [
        invoice.invoiceNumber,
        rateId,
        invoice.lockedUsdToAfn || store.usdToAfn,
        invoice.totalAfn / invoice.quantityMt,
        invoice.quantityMt,
        invoice.totalAfn,
        invoice.status,
        actor,
        invoice.paidAfn,
        invoice.ticketNumber,
        invoice.customerName,
      ]
    );
  }

  for (const entry of store.financialLedger) {
    try {
      await persistFinancialEntryPg({ ...entry, clientSyncId: entry.clientSyncId }, OPERATOR);
    } catch (err) {
      console.error("pg-mirror finance", err instanceof Error ? err.message : err);
      throw err;
    }
  }

  for (const royalty of store.mompRoyalties) {
    const match = /^(\d{4})-(\d{2})/.exec(royalty.periodLabel);
    const start = match ? `${match[1]}-${match[2]}-01` : new Date().toISOString().slice(0, 10);
    const end = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).toISOString().slice(0, 10) : start;
    await run(
      `INSERT INTO momp_royalty_assessments (
         period_label, period_start, period_end, extracted_mt, exported_mt, royalty_rate_afn_mt, total_royalty_afn, customs_border_ref, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (period_label) DO UPDATE SET status = EXCLUDED.status`,
      [
        royalty.periodLabel,
        start,
        end,
        royalty.extractedMt,
        royalty.exportedMt,
        royalty.royaltyRateAfnPerMt,
        royalty.totalRoyaltyAfn,
        royalty.customsBorderRef,
        royalty.status,
      ]
    );
  }

  for (const employee of store.payrollRecords) {
    await run(
      `INSERT INTO employees (
         employee_code, full_name, tazkira_no, role_title, daily_wage_afn, ton_bonus_afn,
         days_worked, advances_deduction_afn
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (employee_code) DO UPDATE SET
         days_worked = EXCLUDED.days_worked,
         daily_wage_afn = EXCLUDED.daily_wage_afn,
         ton_bonus_afn = EXCLUDED.ton_bonus_afn,
         advances_deduction_afn = EXCLUDED.advances_deduction_afn`,
      [
        employee.employeeCode,
        employee.fullName,
        employee.tazkiraNo || employee.employeeCode,
        employee.roleTitle,
        employee.dailyWageAfn,
        employee.tonBonusAfn,
        employee.daysWorked,
        employee.advancesDeductionAfn,
      ]
    );
  }

  for (const row of store.attendanceRecords) {
    await run(
      `INSERT INTO attendance_records (client_sync_id, employee_code, full_name, shift_code, method, check_in_at, status, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (client_sync_id) DO NOTHING`,
      [row.clientSyncId, row.employeeCode, row.fullName, row.shiftCode, row.method, row.checkInAt, row.status, actor]
    );
  }

  for (const ppe of store.ppeIssuances) {
    await run(
      `INSERT INTO ppe_issuances (employee_code, full_name, items, issued_date, inspector)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (employee_code, issued_date, items) DO NOTHING`,
      [ppe.employeeCode, ppe.fullName, ppe.items, ppe.issuedDate, ppe.inspector]
    );
  }

  for (const incident of store.hseIncidents) {
    await run(
      `INSERT INTO hse_incidents (client_sync_id, zone_id, incident_type, severity, description, ppe_compliant, reported_by, reported_at)
       SELECT $1, z.id, $3, $4::hse_severity, $5, $6, $7, $8
       FROM mine_zones z WHERE z.code = $2
       ON CONFLICT (client_sync_id) DO NOTHING`,
      [
        incident.clientSyncId,
        incident.zoneCode,
        incident.incidentType,
        incident.severity,
        incident.description,
        incident.ppeCompliant,
        actor,
        incident.reportedAt,
      ]
    );
  }
}

let pushChain: Promise<void> = Promise.resolve();
let lastPushError: string | null = null;

export function getPgSyncStatus() {
  return { lastError: lastPushError };
}

export function schedulePgPush(store: ErpServerState): Promise<void> {
  const push = pushChain.then(() => pushStore(store)).then(() => {
    lastPushError = null;
  });
  pushChain = push.catch((error) => {
    lastPushError = error instanceof Error ? error.message : "PostgreSQL synchronization failed.";
    console.error("ERP PostgreSQL synchronization failed", error);
  });
  return push;
}
