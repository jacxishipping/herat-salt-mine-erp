import crypto from "node:crypto";
import fs from "node:fs";
import pg from "pg";

const ledgerPath = process.argv[2];
if (!ledgerPath) throw new Error("Pass the parsed ledger JSON path.");
const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
const env = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const databaseUrl = env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
if (!databaseUrl) throw new Error("DATABASE_URL is missing.");
let secret = env.match(/^JWT_SECRET=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
const secretFile = new URL("../data/dev-jwt-secret", import.meta.url);
if (!secret && fs.existsSync(secretFile)) secret = fs.readFileSync(secretFile, "utf8").trim();

const fallbackWhen = "2026-03-21T07:30:00.000Z";
const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();

function seal(ticket, plate, net, iso) {
  const payload = `${ticket}|${plate}|${net}|${iso}`;
  const digest = secret
    ? crypto.createHmac("sha256", secret).update(payload).digest("hex")
    : crypto.createHash("sha256").update(payload).digest("hex");
  return digest.toUpperCase();
}

function netText(gross, tare) {
  const net = Math.round((gross - tare) * 100) / 100;
  return Number.isInteger(net) ? String(net) : String(net);
}

function invoiceNo(ticket) {
  const full = `INV-${ticket}`;
  return full.length <= 32 ? full : `INV-${ticket.slice(-28)}`;
}

async function step(sql, params) {
  await client.query("SAVEPOINT row");
  try {
    const result = await client.query(sql, params);
    await client.query("RELEASE SAVEPOINT row");
    return result.rowCount ?? 0;
  } catch (error) {
    await client.query("ROLLBACK TO SAVEPOINT row");
    return error instanceof Error ? error.message : String(error);
  }
}

const counts = { customers: 0, tickets: 0, invoices: 0, payments: 0, hawala: 0, expenses: 0, payroll: 0, failed: [] };

try {
  await client.query("BEGIN");
  const rate = await client.query("SELECT id, usd_to_afn FROM exchange_rates ORDER BY rate_date DESC LIMIT 1");
  const operator = await client.query("SELECT id FROM users WHERE email = 'kanta@heratsalt.af' LIMIT 1");
  const financeUser = await client.query("SELECT id FROM users WHERE email = 'finance@heratsalt.af' LIMIT 1");
  const zone = await client.query("SELECT id FROM mine_zones WHERE code = 'GHR-PIT-01' LIMIT 1");
  const accounts = await client.query("SELECT code FROM chart_of_accounts");
  const accountCodes = new Set(accounts.rows.map((row) => row.code));
  const rateId = rate.rows[0]?.id;
  const usdToAfn = Number(rate.rows[0]?.usd_to_afn || 71.5);
  const operatorId = operator.rows[0]?.id;
  const financeId = financeUser.rows[0]?.id || operatorId;
  const zoneId = zone.rows[0]?.id || null;
  if (!rateId || !operatorId) throw new Error("Exchange rate or weighbridge operator is missing.");

  for (const customer of ledger.customers) {
    const result = await step(
      `INSERT INTO customers (
         code, company_name, phone, customer_type, credit_limit_usd, credit_limit_afn,
         outstanding_afn, preferred_currency, address_herat
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'AFN',$8)
       ON CONFLICT (code) DO UPDATE SET
         company_name = EXCLUDED.company_name,
         credit_limit_afn = EXCLUDED.credit_limit_afn,
         outstanding_afn = EXCLUDED.outstanding_afn,
         phone = COALESCE(NULLIF(EXCLUDED.phone, ''), customers.phone),
         address_herat = COALESCE(EXCLUDED.address_herat, customers.address_herat)`,
      [
        customer.code,
        customer.companyName,
        customer.phone || null,
        customer.customerType,
        Math.round((customer.creditLimitAfn / usdToAfn) * 100) / 100,
        customer.creditLimitAfn,
        customer.outstandingAfn,
        customer.address || null,
      ]
    );
    if (result === 1) counts.customers += 1;
    else if (typeof result === "string") counts.failed.push(result);
  }

  for (const ticket of ledger.tickets) {
    const net = netText(ticket.gross, ticket.tare);
    const result = await step(
      `INSERT INTO weighbridge_tickets (
         client_sync_id, ticket_number, direction, status, truck_plate, driver_name, driver_tazkira,
         salt_grade, destination_type, destination_detail, gross_weight_kg, tare_weight_kg,
         scale_device_id, qr_payload_hash, weigh_in_at, weigh_out_at, operator_id, offline_created_at,
         zone_id, counterparty_name, payment_method, unit_price_afn_per_mt, locked_usd_to_afn
       ) VALUES (
         $1,$2,'OUTBOUND_DISPATCH','ACTIVE',$3,$4,'N/A',$5::salt_grade,$6::destination_type,$7,$8,$9,
         $10,$11,$12,$12,$13,$12,$14,$15,'CASH',$16,$17
       )
       ON CONFLICT (client_sync_id) DO NOTHING`,
      [
        ticket.clientSyncId,
        ticket.ticketNumber,
        ticket.plate,
        ticket.driver,
        ticket.saltGrade,
        ticket.destinationType,
        ticket.address || ticket.customer,
        ticket.gross,
        ticket.tare,
        ticket.scale || "32AG2",
        seal(ticket.ticketNumber, ticket.plate, net, ticket.weighOutAt),
        ticket.weighOutAt,
        operatorId,
        zoneId,
        ticket.customer,
        ticket.price || null,
        usdToAfn,
      ]
    );
    if (result === 1) counts.tickets += 1;
    else if (typeof result === "string") counts.failed.push(`ticket ${ticket.ticketNumber}: ${result}`);
  }

  for (const ticket of ledger.tickets) {
    if (!ticket.price) continue;
    const quantity = Math.round(((ticket.gross - ticket.tare) / 1000) * 1000) / 1000;
    const total = Math.round(quantity * ticket.price * 100) / 100;
    if (quantity <= 0 || total <= 0) continue;
    const paid = Math.min(ticket.receipt || 0, total);
    const status = paid >= total ? "PAID" : paid > 0 ? "PARTIAL" : "ISSUED";
    const result = await step(
      `INSERT INTO invoices (
         invoice_number, customer_id, ticket_id, currency, exchange_rate_id, locked_usd_to_afn,
         unit_price, quantity_mt, subtotal_amount, status, issued_by, paid_afn, issued_at
       )
       SELECT $1, c.id, t.id, 'AFN', $2, $3, $4, $5, $6, $7, $8, $9, $10
       FROM customers c
       LEFT JOIN weighbridge_tickets t ON t.ticket_number = $11
       WHERE c.company_name = $12
       ON CONFLICT (invoice_number) DO NOTHING`,
      [
        invoiceNo(ticket.ticketNumber),
        rateId,
        usdToAfn,
        ticket.price,
        quantity,
        total,
        status,
        financeId,
        paid,
        ticket.weighOutAt,
        ticket.ticketNumber,
        ticket.customer,
      ]
    );
    if (result === 1) counts.invoices += 1;
    else if (typeof result === "string") counts.failed.push(`invoice ${ticket.ticketNumber}: ${result}`);
  }

  for (const payment of ledger.payments) {
    const result = await step(
      `INSERT INTO financial_ledger (
         client_sync_id, entry_type, counterparty, currency, amount, locked_usd_to_afn, amount_afn_equiv,
         method, bank_ref, recorded_by, recorded_at
       ) VALUES ($1,'RECEIVABLE_PAYMENT',$2,'AFN',$3,$4,$3,'CASH',$5,$6,$7)
       ON CONFLICT (client_sync_id) DO NOTHING`,
      [payment.clientSyncId, payment.counterparty, payment.amount, usdToAfn, payment.reference, financeId, payment.recordedAt || fallbackWhen]
    );
    if (result === 1) counts.payments += 1;
    else if (typeof result === "string") counts.failed.push(result);
  }

  for (const transfer of ledger.hawala) {
    const result = await step(
      `INSERT INTO financial_ledger (
         client_sync_id, entry_type, counterparty, currency, amount, locked_usd_to_afn, amount_afn_equiv,
         method, hawala_saraf_name, hawala_code, recorded_by, recorded_at
       ) VALUES ($1,'SUPPLIER_BILL',$2,'AFN',$3,$4,$3,'HAWALA',$5,$6,$7,$8)
       ON CONFLICT (client_sync_id) DO NOTHING`,
      [
        transfer.clientSyncId,
        transfer.counterparty,
        transfer.amount,
        usdToAfn,
        transfer.saraf || null,
        transfer.code || null,
        financeId,
        transfer.recordedAt || fallbackWhen,
      ]
    );
    if (result === 1) counts.hawala += 1;
    else if (typeof result === "string") counts.failed.push(result);
  }

  for (const expense of ledger.expenses) {
    const account = accountCodes.has(expense.account) ? expense.account : accountCodes.has("5000") ? "5000" : "1000";
    const result = await step(
      `INSERT INTO mine_expenses (
         expense_code, category, description, payee, amount_afn, payment_account_code, receipt_ref, recorded_by, created_at
       )
       SELECT $1,$2,$3,$4,$5, a.code, $6, $7::uuid, $8::timestamptz
       FROM chart_of_accounts a
       WHERE a.code = $9
       ON CONFLICT (expense_code) DO NOTHING`,
      [
        expense.code,
        expense.category,
        expense.description,
        expense.payee,
        expense.amount,
        expense.source,
        financeId,
        expense.recordedAt || fallbackWhen,
        account,
      ]
    );
    if (result === 1) counts.expenses += 1;
    else if (typeof result === "string") counts.failed.push(result);
  }

  for (const person of ledger.payroll) {
    const paidOn = person.paidAt ? String(person.paidAt).slice(0, 10) : "";
    let result = await step(
      `INSERT INTO employees (
         employee_code, full_name, tazkira_no, role_title, daily_wage_afn, ton_bonus_afn, site_zone,
         days_worked, advances_deduction_afn, salary_status, last_paid_date
       ) VALUES ($1,$2,$3,$4,$5,0,'GHR-PIT-01',$6,$7,$8,$9)
       ON CONFLICT (employee_code) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         role_title = EXCLUDED.role_title,
         days_worked = EXCLUDED.days_worked,
         daily_wage_afn = EXCLUDED.daily_wage_afn,
         advances_deduction_afn = EXCLUDED.advances_deduction_afn,
         salary_status = EXCLUDED.salary_status,
         last_paid_date = EXCLUDED.last_paid_date`,
      [
        person.employeeCode,
        person.fullName,
        person.tazkiraNo || person.employeeCode,
        person.roleTitle || "Staff",
        person.dailyWageAfn || 0,
        person.daysWorked || 0,
        person.advancesDeductionAfn || 0,
        person.netPayableAfn > 0 ? "UNPAID" : "PAID",
        paidOn || null,
      ]
    );
    if (typeof result === "string" && result.includes("tazkira")) {
      result = await step(
        `INSERT INTO employees (
           employee_code, full_name, tazkira_no, role_title, daily_wage_afn, site_zone,
           days_worked, advances_deduction_afn, salary_status, last_paid_date
         ) VALUES ($1,$2,$3,$4,$5,'GHR-PIT-01',$6,$7,$8,$9)
         ON CONFLICT (employee_code) DO UPDATE SET
           days_worked = EXCLUDED.days_worked,
           daily_wage_afn = EXCLUDED.daily_wage_afn,
           advances_deduction_afn = EXCLUDED.advances_deduction_afn`,
        [
          person.employeeCode,
          person.fullName,
          person.employeeCode,
          person.roleTitle || "Staff",
          person.dailyWageAfn || 0,
          person.daysWorked || 0,
          person.advancesDeductionAfn || 0,
          person.netPayableAfn > 0 ? "UNPAID" : "PAID",
          paidOn || null,
        ]
      );
    }
    if (result === 1) counts.payroll += 1;
    else if (typeof result === "string") counts.failed.push(result);
  }

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

const uniqueFailures = [...new Set(counts.failed)].slice(0, 8);
console.log(JSON.stringify({ ...counts, failed: uniqueFailures, failureCount: counts.failed.length }));
