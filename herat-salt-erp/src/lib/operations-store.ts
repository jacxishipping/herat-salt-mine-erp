import { randomUUID } from "crypto";
import type { Pool } from "pg";
import { StoreActor } from "@/lib/actor";
import { getPgPool, withPgTransaction, type PgExecutor } from "@/lib/db";
import { erpStore, persistErpStore } from "@/lib/server-store";
import {
  ConsumableItem,
  CustomerAccount,
  ExportShipment,
  FinancialEntry,
  GovernmentObligation,
  JournalRecord,
  MineExpense,
  QcLabTest,
  SaltGrade,
  SupplierBill,
} from "@/types/erp";

const CHART: Array<[string, string, string]> = [
  ["1000", "Herat Cash Desk (AFN)", "ASSET"],
  ["1010", "Azizi / AIB Corporate Bank", "ASSET"],
  ["1020", "Hawala Saraf Clearing", "ASSET"],
  ["1200", "Accounts Receivable (Buyers)", "ASSET"],
  ["1300", "Salt Stockpile & Inventory", "ASSET"],
  ["2000", "Accounts Payable (Suppliers)", "LIABILITY"],
  ["2100", "MoMP Royalty Payable", "LIABILITY"],
  ["2200", "Workforce Payroll Payable", "LIABILITY"],
  ["3000", "Owner Capital & Equity", "EQUITY"],
  ["4000", "Salt Sales Revenue", "REVENUE"],
  ["5000", "Extraction & Diesel COGS", "EXPENSE"],
  ["5100", "Processing, Iodine & Bags", "EXPENSE"],
  ["5200", "MoMP Royalty & Freight Exp.", "EXPENSE"],
];

const GRADES = new Set<SaltGrade>([
  "INDUSTRIAL_RAW_ROCK",
  "REFINED_IODIZED_25KG",
  "REFINED_IODIZED_50KG",
  "REFINED_IODIZED_1KG",
  "LIVESTOCK_SALT_BLOCK",
  "DEICING_CHEMICAL",
]);

const CUSTOMER_TYPES = new Set(["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"]);

export async function runOperation(actor: StoreActor, body: Record<string, unknown>): Promise<string> {
  const pool = getPgPool();
  if (!pool) throw new Error("Database is not connected.");
  const userId = await actorUserId(pool, actor);
  await ensureChart(pool);
  const action = String(body.action || "");
  const needsUser = !["customer", "contract", "qc", "export", "consumable", "gov", "labor"].includes(action);
  if (needsUser && !userId) throw new Error("The signed-in operator is not in the database.");
  try {
    if (action === "sale") return await createSale(pool, userId, body);
    if (action === "customer") return await addCustomer(pool, body);
    if (action === "contract") return await addContract(pool, body);
    if (action === "qc") return await logQc(pool, actor, body);
    if (action === "export") return await createExport(pool, body);
    if (action === "export-advance") return await advanceExport(pool, userId, body);
    if (action === "consumable") return await addConsumable(pool, body);
    if (action === "consumable-adjust") return await adjustConsumable(pool, userId, body);
    if (action === "expense") return await recordExpense(pool, userId, body);
    if (action === "bill") return await addBill(pool, userId, body);
    if (action === "pay-bill") return await payBill(pool, userId, body);
    if (action === "journal") return await postJournalAction(pool, userId, body);
    if (action === "gov") return await addGov(pool, body);
    if (action === "gov-pay") return await payGov(pool, userId, body);
    if (action === "labor") return await addLabor(pool, body);
    if (action === "advance") return await laborAdvance(pool, userId, body);
    if (action === "pay-salary") return await paySalary(pool, userId, body);
    if (action === "pay-all") return await payAll(pool, userId);
  } catch (err) {
    throw explain(err);
  }
  throw new Error("Unknown operation.");
}

async function createSale(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const customerName = text(body.customerName);
  const grade = gradeOf(body.saltGrade);
  const qty = positive(body.quantityMt, "Quantity");
  const price = positive(body.unitPriceAfn, "Price");
  const payment = String(body.payment || "CREDIT");
  if (!["CASH", "CREDIT", "BANK_TRANSFER", "HAWALA"].includes(payment)) {
    throw new Error("Payment method is not recognized.");
  }
  const paidNow = payment === "CASH" || payment === "BANK_TRANSFER" || payment === "HAWALA";
  const debitAccount = payment === "CASH" ? "1000" : payment === "BANK_TRANSFER" ? "1010" : payment === "HAWALA" ? "1020" : "1200";
  const hawalaRef = payment === "HAWALA" ? text(body.hawalaRef) : "";
  const linkedTicket = String(body.ticketNumber || "").trim();
  const customer = erpStore.customers.find((item) => item.companyName === customerName);
  if (!customer) throw new Error("Add the buyer before recording a sale.");
  const total = Math.round(qty * price);
  const invoiceNumber = nextCode("INV", erpStore.invoices.map((item) => item.invoiceNumber));
  let ticketId: string | null = null;
  const contract = erpStore.contracts.find(
    (item) => item.customerName === customerName && item.saltGrade === grade && item.status === "ACTIVE"
  );
  const { fx, journal, paymentEntry } = await withPgTransaction(pool, async (client) => {
    let paymentEntry: FinancialEntry | undefined;
    const dbCustomer = await client.query("SELECT id FROM customers WHERE code = $1 FOR UPDATE", [customer.code]);
    if (!dbCustomer.rows[0]) throw new Error("That buyer is not in the database.");
    const fx = await exchange(client);
    if (linkedTicket) {
      const ticket = await client.query("SELECT id FROM weighbridge_tickets WHERE ticket_number = $1", [linkedTicket]);
      if (!ticket.rows[0]) throw new Error("That kanta ticket was not found.");
      ticketId = String(ticket.rows[0].id);
    }
    await client.query(
      `INSERT INTO invoices (
         invoice_number, customer_id, ticket_id, currency, exchange_rate_id, locked_usd_to_afn,
         unit_price, quantity_mt, subtotal_amount, paid_afn, status, issued_by
       ) VALUES ($1,$2,$3,'AFN',$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        invoiceNumber,
        dbCustomer.rows[0].id,
        ticketId,
        fx.id,
        fx.rate,
        price,
        qty,
        total,
        paidNow ? total : 0,
        paidNow ? "PAID" : "ISSUED",
        userId,
      ]
    );
    if (paidNow) {
      paymentEntry = await ledger(client, userId, {
        entryType: "RECEIVABLE_PAYMENT",
        counterparty: customerName,
        amount: total,
        method: payment === "BANK_TRANSFER" ? "BANK_TRANSFER" : payment === "HAWALA" ? "HAWALA" : "CASH",
        reference: hawalaRef || invoiceNumber,
      });
    } else {
      await client.query("UPDATE customers SET outstanding_afn = outstanding_afn + $2 WHERE code = $1", [customer.code, total]);
    }
    if (contract) {
      await client.query(
        `UPDATE tonnage_contracts SET delivered_mt = delivered_mt + $2
         WHERE contract_code = $1`,
        [contract.contractCode, qty]
      );
    }
    const journal = await postJournal(client, userId, debitAccount, "4000", total, `Spot sale ${invoiceNumber} — ${customerName}`);
    return { fx, journal, paymentEntry };
  });
  if (!paidNow) customer.outstandingAfn += total;
  if (contract) contract.deliveredMt = Math.round((contract.deliveredMt + qty) * 1000) / 1000;
  applyJournal(journal);
  if (paymentEntry) erpStore.financialLedger.unshift(paymentEntry);
  erpStore.invoices.unshift({
    id: `inv-${invoiceNumber}`,
    invoiceNumber,
    ticketNumber: linkedTicket,
    customerName,
    quantityMt: qty,
    totalAfn: total,
    paidAfn: paidNow ? total : 0,
    lockedUsdToAfn: fx.rate,
    status: paidNow ? "PAID" : "ISSUED",
    issuedAt: new Date().toISOString(),
  });
  persistErpStore(false);
  return paidNow ? `Recorded paid sale ${invoiceNumber}.` : `Recorded credit sale ${invoiceNumber}.`;
}

async function addCustomer(pool: Pool, body: Record<string, unknown>) {
  const companyName = text(body.companyName);
  const phone = String(body.phone || "").trim();
  const contactName = String(body.contactName || "").trim();
  const address = String(body.address || "").trim();
  const customerType = CUSTOMER_TYPES.has(String(body.customerType)) ? String(body.customerType) : "WHOLESALER";
  const creditLimitAfn = numberOf(body.creditLimitAfn);
  if (creditLimitAfn < 0) throw new Error("Credit limit cannot be negative.");
  const code = nextCode("CUS-HRT", erpStore.customers.map((item) => item.code));
  await pool.query(
    `INSERT INTO customers (code, company_name, contact_name, phone, address_herat, customer_type, credit_limit_afn, outstanding_afn, preferred_currency)
     VALUES ($1,$2,$3,$4,$5,$6,$7,0,'AFN')`,
    [code, companyName, contactName || null, phone || null, address || null, customerType, creditLimitAfn]
  );
  const customer: CustomerAccount = {
    id: `cust-${code}`,
    code,
    companyName,
    customerType: customerType as CustomerAccount["customerType"],
    phone,
    creditLimitAfn,
    outstandingAfn: 0,
    preferredCurrency: "AFN",
  };
  erpStore.customers.unshift(customer);
  persistErpStore(false);
  return `Added buyer ${companyName}.`;
}

async function addContract(pool: Pool, body: Record<string, unknown>) {
  const customerName = text(body.customerName);
  if (!erpStore.customers.some((item) => item.companyName === customerName)) {
    throw new Error("Add the buyer before opening a contract.");
  }
  const grade = gradeOf(body.saltGrade);
  const contractedMt = positive(body.contractedMt, "Contracted tons");
  const price = positive(body.tierPriceAfnPerMt, "Price");
  const validUntil = String(body.validUntil || "").slice(0, 10);
  const code = nextCode("CTR", erpStore.contracts.map((item) => item.contractCode));
  await pool.query(
    `INSERT INTO tonnage_contracts (
       contract_code, customer_name, salt_grade, contracted_mt, delivered_mt, tier_price_afn_per_mt, currency, valid_until, status
     ) VALUES ($1,$2,$3,$4,0,$5,'AFN',$6,'ACTIVE')`,
    [code, customerName, grade, contractedMt, price, validUntil || null]
  );
  erpStore.contracts.unshift({
    id: `ctr-${code}`,
    contractCode: code,
    customerName,
    saltGrade: grade,
    contractedMt,
    deliveredMt: 0,
    tierPriceAfnPerMt: price,
    currency: "AFN",
    validUntil,
    status: "ACTIVE",
  });
  persistErpStore(false);
  return `Opened contract ${code}.`;
}

async function logQc(pool: Pool, actor: StoreActor, body: Record<string, unknown>) {
  const grade = gradeOf(body.saltGrade);
  const batchCode = text(body.batchCode);
  const nacl = numberOf(body.naClPurityPct);
  const moisture = numberOf(body.moisturePct);
  const iodine = numberOf(body.iodinePpm);
  const insoluble = numberOf(body.insolublePct);
  const iodized = grade.startsWith("REFINED_IODIZED");
  const status = iodized
    ? nacl >= 97 && moisture <= 3 && iodine >= 30 && iodine <= 60
      ? "PASS_FOOD_GRADE"
      : "FAIL_REPROCESS"
    : nacl >= 92
      ? "PASS_INDUSTRIAL"
      : "FAIL_REPROCESS";
  const code = nextCode("QC", erpStore.qcLabTests.map((item) => item.testCode));
  await pool.query(
    `INSERT INTO qc_lab_tests (test_code, batch_code, salt_grade, nacl_purity_pct, moisture_pct, iodine_ppm, insoluble_pct, status, tested_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [code, batchCode, grade, nacl, moisture, iodine, insoluble, status, actor.name]
  );
  const test: QcLabTest = {
    testCode: code,
    batchCode,
    saltGrade: grade,
    naClPurityPct: nacl,
    moisturePct: moisture,
    iodinePpm: iodine,
    insolublePct: insoluble,
    status,
    testedBy: actor.name,
    testedAt: new Date().toISOString(),
  };
  erpStore.qcLabTests.unshift(test);
  persistErpStore(false);
  return `${code} is ${status}.`;
}

async function createExport(pool: Pool, body: Record<string, unknown>) {
  const buyerName = text(body.buyerName);
  const customsDeclNo = text(body.customsDeclNo);
  const truckPlate = text(body.truckPlate);
  const border = body.borderPost === "TORGHUNDI" ? "TORGHUNDI" : "ISLAM_QALA";
  const tonnage = positive(body.tonnageMt, "Tonnage");
  const freight = Math.max(0, numberOf(body.freightAfn));
  const code = nextCode("EXP", erpStore.exportShipments.map((item) => item.shipmentCode));
  await pool.query(
    `INSERT INTO export_shipments (shipment_code, customs_decl_no, border_post, buyer_name, truck_plate, tonnage_mt, freight_afn, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'AT_MINE')`,
    [code, customsDeclNo, border, buyerName, truckPlate, tonnage, freight]
  );
  const shipment: ExportShipment = {
    shipmentCode: code,
    customsDeclNo,
    borderPost: border,
    buyerName,
    truckPlate,
    tonnageMt: tonnage,
    freightAfn: freight,
    status: "AT_MINE",
    updatedAt: new Date().toISOString(),
  };
  erpStore.exportShipments.unshift(shipment);
  persistErpStore(false);
  return `Created shipment ${code}.`;
}

async function advanceExport(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.shipmentCode);
  const ship = erpStore.exportShipments.find((item) => item.shipmentCode === code);
  if (!ship || ship.status === "DELIVERED") throw new Error("That shipment cannot move further.");
  const { next, journal } = await withPgTransaction(pool, async (client) => {
    const result = await client.query("SELECT status, freight_afn FROM export_shipments WHERE shipment_code = $1 FOR UPDATE", [code]);
    const row = result.rows[0];
    if (!row || row.status === "DELIVERED") throw new Error("That shipment cannot move further.");
    const next: ExportShipment["status"] = row.status === "AT_MINE" ? "IN_TRANSIT" : row.status === "IN_TRANSIT" ? "BORDER_CLEARED" : "DELIVERED";
    await client.query("UPDATE export_shipments SET status = $2, updated_at = NOW() WHERE shipment_code = $1", [code, next]);
    const journal = next === "BORDER_CLEARED" && Number(row.freight_afn) > 0
      ? await postJournal(client, userId, "5200", "1020", Number(row.freight_afn), `Export customs and freight cleared — ${code} (${ship.customsDeclNo})`)
      : undefined;
    return { next, journal };
  });
  ship.status = next;
  ship.updatedAt = new Date().toISOString();
  if (journal) applyJournal(journal);
  persistErpStore(false);
  return `${code} is now ${next}.`;
}

async function addConsumable(pool: Pool, body: Record<string, unknown>) {
  const itemName = text(body.itemName);
  const category = String(body.category || "OTHER").slice(0, 40);
  const unit = String(body.unit || "Units").trim() || "Units";
  const stockQty = Math.max(0, numberOf(body.stockQty));
  const reorderLevel = Math.max(0, numberOf(body.reorderLevel));
  const unitCostAfn = Math.max(0, numberOf(body.unitCostAfn));
  const sku = nextCode("STR", erpStore.consumables.map((item) => item.skuCode));
  await pool.query(
    `INSERT INTO consumable_items (sku_code, item_name, category, unit, stock_qty, reorder_level, unit_cost_afn)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [sku, itemName, category, unit, stockQty, reorderLevel, unitCostAfn]
  );
  const item: ConsumableItem = { skuCode: sku, itemName, category, unit, stockQty, reorderLevel, unitCostAfn };
  erpStore.consumables.unshift(item);
  persistErpStore(false);
  return `Added store item ${itemName}.`;
}

async function adjustConsumable(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const sku = text(body.skuCode);
  const item = erpStore.consumables.find((row) => row.skuCode === sku);
  if (!item) throw new Error("That store item was not found.");
  const restock = body.direction === "restock";
  const delta = item.unit.toLowerCase() === "liters" ? 500 : item.unit.toLowerCase() === "bags" ? 1000 : 10;
  const { stockQty, journal } = await withPgTransaction(pool, async (client) => {
    const result = await client.query("SELECT stock_qty FROM consumable_items WHERE sku_code = $1 FOR UPDATE", [sku]);
    if (!result.rows[0]) throw new Error("That store item was not found.");
    const current = Number(result.rows[0].stock_qty);
    if (!restock && current < delta) throw new Error("Insufficient stock for this issue.");
    const stockQty = Math.round((current + (restock ? delta : -delta)) * 10) / 10;
    await client.query("UPDATE consumable_items SET stock_qty = $2, updated_at = NOW() WHERE sku_code = $1", [sku, stockQty]);
    const cost = Math.round(delta * item.unitCostAfn);
    const expense = item.category === "PACKAGING_BAGS" || item.category === "POTASSIUM_IODATE" ? "5100" : "5000";
    const journal = restock && cost > 0
      ? await postJournal(client, userId, expense, "1000", cost, `Store restock +${delta} ${item.unit} ${item.itemName}`)
      : undefined;
    return { stockQty, journal };
  });
  item.stockQty = stockQty;
  if (journal) applyJournal(journal);
  persistErpStore(false);
  return restock ? `Restocked ${item.itemName}.` : `Issued ${item.itemName}.`;
}

async function recordExpense(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const amount = positive(body.amountAfn, "Amount");
  const category = String(body.category || "OTHER_OPEX").slice(0, 40);
  const description = String(body.description || category).trim() || category;
  const payee = String(body.payee || "Site Vendor").trim() || "Site Vendor";
  const account = accountCode(body.paymentAccountCode, "1000");
  const receipt = String(body.receiptRef || "-").trim() || "-";
  const code = nextCode("EXP-OP", erpStore.mineExpenses.map((item) => item.expenseCode));
  const debit = category === "ROAD_TOLL_CUSTOMS" ? "5200" : category === "OFFICE_UTILITIES" || category === "OTHER_OPEX" ? "5100" : "5000";
  const { journal, paymentEntry } = await withPgTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO mine_expenses (expense_code, category, description, payee, amount_afn, payment_account_code, receipt_ref, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [code, category, description, payee, amount, account, receipt, userId]
    );
    const journal = await postJournal(client, userId, debit, account, amount, `Mine expense ${code} (${category}): ${description}`);
    const method = account === "1000" ? "CASH" : account === "1010" ? "BANK_TRANSFER" : "HAWALA";
    const paymentEntry = await ledger(client, userId, { entryType: "MINE_EXPENSE", counterparty: payee, amount, method, reference: `${code} / ${receipt}` });
    return { journal, paymentEntry };
  });
  applyJournal(journal);
  erpStore.financialLedger.unshift(paymentEntry);
  const expense: MineExpense = {
    expenseCode: code,
    category,
    description,
    payee,
    amountAfn: amount,
    paymentAccountCode: account,
    receiptRef: receipt,
    recordedAt: new Date().toISOString(),
  };
  erpStore.mineExpenses.unshift(expense);
  persistErpStore(false);
  return `Recorded expense ${code}.`;
}

async function addBill(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const supplierName = text(body.supplierName);
  const category = String(body.category || "OTHER").slice(0, 40);
  const amount = positive(body.amountAfn, "Amount");
  const dueDate = String(body.dueDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const code = nextCode("AP", erpStore.supplierBills.map((item) => item.billNumber));
  const debit = category === "PACKAGING_BAGS" || category === "POTASSIUM_IODATE" ? "5100" : "5000";
  const journal = await withPgTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO supplier_bills (bill_number, supplier_name, category, amount_afn, due_date, status)
       VALUES ($1,$2,$3,$4,$5,'UNPAID')`,
      [code, supplierName, category, amount, dueDate]
    );
    return postJournal(client, userId, debit, "2000", amount, `Supplier bill ${code} — ${supplierName}`);
  });
  const bill: SupplierBill = { billNumber: code, supplierName, category, amountAfn: amount, dueDate, status: "UNPAID", paymentRef: "" };
  erpStore.supplierBills.unshift(bill);
  applyJournal(journal);
  persistErpStore(false);
  return `Recorded unpaid bill ${code}.`;
}

async function payBill(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.billNumber);
  const paymentRef = text(body.paymentRef);
  const { journal, paymentEntry, paidBill } = await withPgTransaction(pool, async (client) => {
    const updated = await client.query(
      `UPDATE supplier_bills
       SET status = 'PAID', payment_ref = $2
       WHERE bill_number = $1 AND status = 'UNPAID'
       RETURNING supplier_name, category, amount_afn, due_date`,
      [code, paymentRef]
    );
    if (!updated.rows[0]) throw new Error("That bill is missing or already paid.");
    const paidBill = {
      supplier_name: String(updated.rows[0].supplier_name),
      category: String(updated.rows[0].category),
      amount_afn: Number(updated.rows[0].amount_afn),
      due_date: new Date(updated.rows[0].due_date).toISOString().slice(0, 10),
    };
    const journal = await postJournal(client, userId, "2000", "1020", paidBill.amount_afn, `Paid supplier bill ${code} via hawala ${paymentRef}`);
    const paymentEntry = await ledger(client, userId, {
      entryType: "SUPPLIER_BILL",
      counterparty: paidBill.supplier_name,
      amount: paidBill.amount_afn,
      method: "HAWALA",
      reference: paymentRef,
    });
    return { journal, paymentEntry, paidBill };
  });
  const bill = erpStore.supplierBills.find((item) => item.billNumber === code) || {
    billNumber: code,
    supplierName: paidBill.supplier_name,
    category: paidBill.category,
    amountAfn: paidBill.amount_afn,
    dueDate: paidBill.due_date,
    status: "UNPAID" as const,
    paymentRef: "",
  };
  if (!erpStore.supplierBills.includes(bill)) erpStore.supplierBills.unshift(bill);
  bill.status = "PAID";
  bill.paymentRef = paymentRef;
  applyJournal(journal);
  erpStore.financialLedger.unshift(paymentEntry);
  persistErpStore(false);
  return `Paid ${code}.`;
}

async function postJournalAction(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const debit = accountCode(body.debitAccountCode, "");
  const credit = accountCode(body.creditAccountCode, "");
  if (!debit || !credit) throw new Error("Choose both accounts.");
  if (debit === credit) throw new Error("Debit and credit accounts must be different.");
  const amount = positive(body.amountAfn, "Amount");
  const memo = text(body.memo);
  const code = nextCode("JE", erpStore.journals.map((item) => item.entryNumber));
  const journal = await withPgTransaction(pool, (client) => postJournal(client, userId, debit, credit, amount, memo, code));
  applyJournal(journal);
  persistErpStore(false);
  return `Posted journal ${code}.`;
}

async function addGov(pool: Pool, body: Record<string, unknown>) {
  const title = text(body.title);
  const obligationType = body.obligationType === "BUILD_PROJECT" ? "BUILD_PROJECT" : "CASH_PAYMENT";
  const category = String(body.category || "OTHER_GOV").slice(0, 40);
  const ministry = String(body.ministryOrAgency || "MoMP").trim() || "MoMP";
  const budget = positive(body.budgetOrDueAfn, "Budget");
  const dueDate = String(body.dueDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const code = nextCode("GOV", erpStore.governmentObligations.map((item) => item.obligationCode));
  const reference = `MOMP-CL-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;
  await pool.query(
    `INSERT INTO government_obligations (
       obligation_code, title, obligation_type, category, ministry_or_agency, budget_or_due_afn, paid_or_spent_afn, due_date, status, reference_doc
     ) VALUES ($1,$2,$3,$4,$5,$6,0,$7,'PENDING',$8)`,
    [code, title, obligationType, category, ministry, budget, dueDate, reference]
  );
  const row: GovernmentObligation = {
    obligationCode: code,
    title,
    obligationType,
    category,
    ministryOrAgency: ministry,
    budgetOrDueAfn: budget,
    paidOrSpentAfn: 0,
    dueDate,
    status: "PENDING",
    referenceDoc: reference,
  };
  erpStore.governmentObligations.unshift(row);
  persistErpStore(false);
  return `Added obligation ${code}.`;
}

async function payGov(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.obligationCode);
  const row = erpStore.governmentObligations.find((item) => item.obligationCode === code);
  if (!row) throw new Error("That obligation was not found.");
  const amount = positive(body.amountAfn, "Amount");
  const account = accountCode(body.paymentAccountCode, "1000");
  const { paid, status, journal } = await withPgTransaction(pool, async (client) => {
    const result = await client.query(
      `UPDATE government_obligations
       SET paid_or_spent_afn = paid_or_spent_afn + $2,
           status = CASE WHEN paid_or_spent_afn + $2 >= budget_or_due_afn THEN 'COMPLETED' ELSE 'IN_PROGRESS' END,
           updated_at = NOW()
       WHERE obligation_code = $1 RETURNING paid_or_spent_afn, status`,
      [code, amount]
    );
    if (!result.rows[0]) throw new Error("That obligation was not found.");
    const journal = await postJournal(client, userId, "5200", account, amount, `Government obligation ${code}: ${row.title}`);
    return {
      paid: Number(result.rows[0].paid_or_spent_afn),
      status: result.rows[0].status as GovernmentObligation["status"],
      journal,
    };
  });
  row.paidOrSpentAfn = paid;
  row.status = status;
  applyJournal(journal);
  persistErpStore(false);
  return `${code} paid amount is now ${paid.toLocaleString("en-US")} AFN.`;
}

async function addLabor(pool: Pool, body: Record<string, unknown>) {
  const fullName = text(body.fullName);
  const daily = positive(body.dailyWageAfn, "Daily wage");
  const roleTitle = String(body.roleTitle || "Pit Laborer").trim() || "Pit Laborer";
  const days = Math.max(1, Math.round(numberOf(body.daysWorked) || 1));
  const bonus = Math.max(0, numberOf(body.tonBonusAfn));
  const zone = String(body.siteZone || "").trim();
  const code = nextCode("EMP-GHR", erpStore.payrollRecords.map((item) => item.employeeCode));
  const tazkira = String(body.tazkiraNo || "").trim() || code;
  await pool.query(
    `INSERT INTO employees (
       employee_code, full_name, tazkira_no, role_title, daily_wage_afn, ton_bonus_afn, site_zone,
       days_worked, advances_deduction_afn, salary_status
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,'UNPAID')`,
    [code, fullName, tazkira, roleTitle, daily, bonus, zone || null, days]
  );
  const net = Math.max(0, Math.round(days * daily + bonus));
  erpStore.payrollRecords.unshift({
    id: `emp-${code}`,
    employeeCode: code,
    fullName,
    tazkiraNo: tazkira,
    roleTitle,
    daysWorked: days,
    dailyWageAfn: daily,
    tonBonusAfn: bonus,
    overtimeAfn: 0,
    advancesDeductionAfn: 0,
    netPayableAfn: net,
    salaryStatus: "UNPAID",
  });
  persistErpStore(false);
  return `Registered ${fullName} (${code}).`;
}

async function laborAdvance(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.employeeCode);
  const employee = erpStore.payrollRecords.find((item) => item.employeeCode === code);
  if (!employee) throw new Error("That worker was not found.");
  const amount = 2000;
  const { deduction, journal } = await withPgTransaction(pool, async (client) => {
    const result = await client.query(
      `UPDATE employees SET advances_deduction_afn = advances_deduction_afn + $2
       WHERE employee_code = $1 AND salary_status = 'UNPAID' RETURNING advances_deduction_afn`,
      [code, amount]
    );
    if (!result.rows[0]) throw new Error("That worker is missing or the salary is already paid.");
    const journal = await postJournal(client, userId, "5000", "1000", amount, `Labor salary advance (2,000 AFN) to ${employee.fullName} (${code})`);
    return { deduction: Number(result.rows[0].advances_deduction_afn), journal };
  });
  employee.advancesDeductionAfn = deduction;
  employee.netPayableAfn = Math.max(
    0,
    Math.round(employee.daysWorked * employee.dailyWageAfn + employee.tonBonusAfn + employee.overtimeAfn - employee.advancesDeductionAfn)
  );
  applyJournal(journal);
  persistErpStore(false);
  return `Issued 2,000 AFN advance to ${employee.fullName}.`;
}

async function paySalary(pool: Pool, userId: string | null, body: Record<string, unknown>) {
  const code = text(body.employeeCode);
  const employee = erpStore.payrollRecords.find((item) => item.employeeCode === code);
  if (!employee || employee.salaryStatus === "PAID") throw new Error("That salary is already paid.");
  const today = new Date().toISOString().slice(0, 10);
  const { total: net, journal, paymentEntry } = await payWorkers(pool, userId, [code], today);
  if (journal) applyJournal(journal);
  if (paymentEntry) erpStore.financialLedger.unshift(paymentEntry);
  employee.salaryStatus = "PAID";
  employee.netPayableAfn = 0;
  persistErpStore(false);
  return `Paid ${net.toLocaleString("en-US")} AFN to ${employee.fullName}.`;
}

async function payAll(pool: Pool, userId: string | null) {
  const unpaid = erpStore.payrollRecords.filter((item) => item.salaryStatus !== "PAID");
  if (unpaid.length === 0) return "All worker salaries are already paid.";
  const today = new Date().toISOString().slice(0, 10);
  const codes = unpaid.map((item) => item.employeeCode);
  const { total, paidCodes, journal, paymentEntry } = await payWorkers(pool, userId, codes, today);
  if (journal) applyJournal(journal);
  if (paymentEntry) erpStore.financialLedger.unshift(paymentEntry);
  for (const employee of unpaid) {
    if (!paidCodes.includes(employee.employeeCode)) continue;
    employee.salaryStatus = "PAID";
    employee.netPayableAfn = 0;
  }
  persistErpStore(false);
  return `Paid ${paidCodes.length} salaries (${total.toLocaleString("en-US")} AFN).`;
}

async function payWorkers(pool: Pool, userId: string | null, codes: string[], today: string) {
  return withPgTransaction(pool, async (client) => {
    const result = await client.query(
      `UPDATE employees SET salary_status = 'PAID', last_paid_date = $2
       WHERE employee_code = ANY($1::text[]) AND salary_status = 'UNPAID'
       RETURNING employee_code, full_name, days_worked, daily_wage_afn, ton_bonus_afn, advances_deduction_afn`,
      [codes, today]
    );
    if (!result.rows.length) throw new Error("Those salaries are missing or already paid.");
    const paidCodes = result.rows.map((row) => String(row.employee_code));
    const total = Math.round(result.rows.reduce((sum, row) => {
      const overtime = erpStore.payrollRecords.find((item) => item.employeeCode === row.employee_code)?.overtimeAfn || 0;
      return sum + Math.max(0, Number(row.days_worked) * Number(row.daily_wage_afn) + Number(row.ton_bonus_afn) + overtime - Number(row.advances_deduction_afn));
    }, 0));
    const counterparty = codes.length === 1 ? String(result.rows[0].full_name) : `Mine workforce (${paidCodes.length} workers)`;
    const journal = total > 0
      ? await postJournal(client, userId, "5000", "1000", total, `Salary paid to ${counterparty} (${paidCodes.join(", ")})`)
      : undefined;
    const paymentEntry = total > 0
      ? await ledger(client, userId, {
        entryType: "PAYROLL_SALARY", counterparty, amount: total, method: "CASH",
        reference: codes.length === 1 ? `SAL-${codes[0]}` : `PAYROLL-${today.slice(0, 7)}`,
      })
      : undefined;
    return { total, paidCodes, journal, paymentEntry };
  });
}

async function ensureChart(pool: Pool) {
  for (const [code, name, accountType] of CHART) {
    await pool.query(
      `INSERT INTO chart_of_accounts (code, name, account_type)
       VALUES ($1,$2,$3)
       ON CONFLICT (code) DO NOTHING`,
      [code, name, accountType]
    );
    if (!erpStore.glAccounts.some((account) => account.code === code)) {
      erpStore.glAccounts.push({
        code,
        name,
        accountType: accountType as "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE",
        debitAfn: 0,
        creditAfn: 0,
      });
    }
  }
}

async function postJournal(
  pool: PgExecutor,
  userId: string | null,
  debit: string,
  credit: string,
  amount: number,
  memo: string,
  entryNumber = nextCode("JE", erpStore.journals.map((item) => item.entryNumber))
): Promise<JournalRecord> {
  const inserted = await pool.query(
    `INSERT INTO journal_entries (entry_number, memo, posted_by) VALUES ($1,$2,$3) RETURNING id, entry_date`,
    [entryNumber, memo, userId]
  );
  const journalId = inserted.rows[0].id;
  await pool.query(
    "INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn) VALUES ($1,$2,$3,0)",
    [journalId, debit, amount]
  );
  await pool.query(
    "INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn) VALUES ($1,$2,0,$3)",
    [journalId, credit, amount]
  );
  const entry: JournalRecord = {
    entryNumber,
    entryDate: new Date(String(inserted.rows[0].entry_date)).toISOString(),
    memo,
    debitAccountCode: debit,
    creditAccountCode: credit,
    amountAfn: amount,
  };
  return entry;
}

function applyJournal(entry: JournalRecord) {
  erpStore.journals.unshift(entry);
  bumpAccount(entry.debitAccountCode, entry.amountAfn, 0);
  bumpAccount(entry.creditAccountCode, 0, entry.amountAfn);
}

async function ledger(
  pool: PgExecutor,
  userId: string | null,
  input: { entryType: FinancialEntry["entryType"]; counterparty: string; amount: number; method: FinancialEntry["method"]; reference: string }
): Promise<FinancialEntry> {
  const fx = erpStore.usdToAfn || 71.5;
  const id = randomUUID();
  await pool.query(
    `INSERT INTO financial_ledger (
       client_sync_id, entry_type, counterparty, currency, amount, locked_usd_to_afn, amount_afn_equiv,
       method, hawala_code, bank_ref, recorded_by
     ) VALUES ($1,$2,$3,'AFN',$4,$5,$4,$6::payment_method,$7,$8,$9)`,
    [
      id,
      input.entryType,
      input.counterparty,
      input.amount,
      fx,
      input.method,
      input.method === "HAWALA" ? input.reference : null,
      input.method === "BANK_TRANSFER" ? input.reference : null,
      userId,
    ]
  );
  const entry: FinancialEntry = {
    id: `fin-${id.slice(0, 8)}`,
    clientSyncId: id,
    entryType: input.entryType,
    counterparty: input.counterparty,
    currency: "AFN",
    amount: input.amount,
    lockedUsdToAfn: fx,
    amountAfnEquiv: input.amount,
    method: input.method,
    hawalaCode: input.method === "HAWALA" ? input.reference : undefined,
    bankRef: input.method === "BANK_TRANSFER" ? input.reference : undefined,
    recordedBy: "ERP",
    recordedAt: new Date().toISOString(),
  };
  return entry;
}

async function exchange(pool: PgExecutor) {
  const existing = await pool.query("SELECT id, usd_to_afn FROM exchange_rates ORDER BY rate_date DESC LIMIT 1");
  if (existing.rows[0]) return { id: existing.rows[0].id as string, rate: Number(existing.rows[0].usd_to_afn) };
  const created = await pool.query(
    `INSERT INTO exchange_rates (rate_date, usd_to_afn, source) VALUES (CURRENT_DATE, $1, 'ERP') RETURNING id, usd_to_afn`,
    [erpStore.usdToAfn || 71.5]
  );
  return { id: created.rows[0].id as string, rate: Number(created.rows[0].usd_to_afn) };
}

async function actorUserId(pool: PgExecutor, actor: StoreActor) {
  if (/^[0-9a-f-]{36}$/i.test(actor.id)) {
    const hit = await pool.query("SELECT id FROM users WHERE id = $1", [actor.id]);
    if (hit.rows[0]) return String(hit.rows[0].id);
  }
  const byEmail = await pool.query("SELECT id FROM users WHERE lower(email) = lower($1)", [actor.email]);
  return byEmail.rows[0] ? String(byEmail.rows[0].id) : null;
}

function bumpAccount(code: string, debit: number, credit: number) {
  const account = erpStore.glAccounts.find((item) => item.code === code);
  if (!account) return;
  account.debitAfn += debit;
  account.creditAfn += credit;
}

function nextCode(prefix: string, taken: string[]) {
  const year = new Date().getFullYear();
  const used = new Set(taken);
  let n = used.size + 1;
  let code = prefix.startsWith("CUS") || prefix.startsWith("EMP") || prefix.startsWith("EXP-OP") || prefix.startsWith("GOV") || prefix.startsWith("STR")
    ? `${prefix}-${String(n).padStart(prefix === "GOV" ? 3 : 4, "0")}`
    : `${prefix}-${year}-${String(n).padStart(4, "0")}`;
  while (used.has(code)) {
    n += 1;
    code = prefix.startsWith("CUS") || prefix.startsWith("EMP") || prefix.startsWith("EXP-OP") || prefix.startsWith("GOV") || prefix.startsWith("STR")
      ? `${prefix}-${String(n).padStart(prefix === "GOV" ? 3 : 4, "0")}`
      : `${prefix}-${year}-${String(n).padStart(4, "0")}`;
  }
  return code;
}

function gradeOf(value: unknown): SaltGrade {
  const grade = String(value || "");
  if (!GRADES.has(grade as SaltGrade)) throw new Error("Choose a salt grade.");
  return grade as SaltGrade;
}

function accountCode(value: unknown, fallback: string) {
  const code = String(value || fallback).trim();
  if (!/^[0-9]{4}$/.test(code)) throw new Error("Choose a chart account.");
  return code;
}

function text(value: unknown) {
  const next = String(value || "").trim();
  if (!next) throw new Error("A required field is empty.");
  return next.slice(0, 160);
}

function numberOf(value: unknown) {
  const next = Number(value);
  return Number.isFinite(next) ? next : 0;
}

function positive(value: unknown, label: string) {
  const next = numberOf(value);
  if (next <= 0) throw new Error(`${label} must be greater than zero.`);
  return next;
}

function explain(err: unknown): Error {
  const pg = err as { code?: string };
  if (pg.code === "23503") return new Error("A required account, buyer, or user is missing.");
  if (pg.code === "23505") return new Error("That record already exists.");
  if (pg.code === "23514") return new Error("The amount or status is not valid.");
  return err instanceof Error ? err : new Error("Save failed.");
}
