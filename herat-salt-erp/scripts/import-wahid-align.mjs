import crypto from "node:crypto";
import fs from "node:fs";
import pg from "pg";

const ledger = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const env = fs.readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const databaseUrl = env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
let secret = env.match(/^JWT_SECRET=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
const secretFile = new URL("../data/dev-jwt-secret", import.meta.url);
if (!secret && fs.existsSync(secretFile)) secret = fs.readFileSync(secretFile, "utf8").trim();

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

function fillDates(rows) {
  const period = new Map();
  for (const row of rows) {
    if (row.recordedAt && !period.has(row.source)) period.set(row.source, row.recordedAt);
  }
  for (const row of rows) {
    if (!row.recordedAt && period.has(row.source)) row.recordedAt = period.get(row.source);
  }
}

fillDates(ledger.hawala);
fillDates(ledger.expenses);

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
const counts = { tickets: 0, invoices: 0, customers: 0, hawala: 0, expenses: 0, payroll: 0, failed: [] };

async function step(sql, params) {
  await client.query("SAVEPOINT row");
  try {
    const result = await client.query(sql, params);
    await client.query("RELEASE SAVEPOINT row");
    return result.rowCount ?? 0;
  } catch (error) {
    await client.query("ROLLBACK TO SAVEPOINT row");
    counts.failed.push(error instanceof Error ? error.message : String(error));
    return 0;
  }
}

try {
  await client.query("BEGIN");
  const rate = await client.query("SELECT id, usd_to_afn FROM exchange_rates ORDER BY rate_date DESC LIMIT 1");
  const operator = await client.query("SELECT id FROM users WHERE email = 'kanta@heratsalt.af' LIMIT 1");
  const financeUser = await client.query("SELECT id FROM users WHERE email = 'finance@heratsalt.af' LIMIT 1");
  const zone = await client.query("SELECT id FROM mine_zones WHERE code = 'GHR-PIT-01' LIMIT 1");
  const rateId = rate.rows[0].id;
  const usdToAfn = Number(rate.rows[0].usd_to_afn);
  const operatorId = operator.rows[0].id;
  const financeId = financeUser.rows[0]?.id || operatorId;
  const zoneId = zone.rows[0]?.id || null;
  const existingTickets = new Set(
    (await client.query("SELECT client_sync_id::text AS id FROM weighbridge_tickets")).rows.map((row) => row.id)
  );

  for (const ticket of ledger.tickets) {
    const net = netText(ticket.gross, ticket.tare);
    const hash = seal(ticket.ticketNumber, ticket.plate, net, ticket.weighOutAt);
    const method = ticket.receipt > 0 ? "CASH" : null;
    if (existingTickets.has(ticket.clientSyncId)) {
      const updated = await step(
        `UPDATE weighbridge_tickets
         SET ticket_number = $2,
             salt_grade = $3::salt_grade,
             payment_method = $4::payment_method,
             destination_detail = $5,
             counterparty_name = $6,
             qr_payload_hash = $7
         WHERE client_sync_id = $1`,
        [ticket.clientSyncId, ticket.ticketNumber, ticket.saltGrade, method, ticket.detail || ticket.address, ticket.customer, hash]
      );
      if (updated === 1) counts.tickets += 1;
      const raw = ticket.rawTicketNumber || ticket.ticketNumber;
      if (raw !== ticket.ticketNumber) {
        await step(
          `UPDATE invoices SET invoice_number = $2 WHERE invoice_number = $1`,
          [`INV-${raw}`, `INV-${ticket.ticketNumber}`.slice(0, 32)]
        );
      }
    } else {
      const inserted = await step(
        `INSERT INTO weighbridge_tickets (
           client_sync_id, ticket_number, direction, status, truck_plate, driver_name, driver_tazkira,
           salt_grade, destination_type, destination_detail, gross_weight_kg, tare_weight_kg,
           scale_device_id, qr_payload_hash, weigh_in_at, weigh_out_at, operator_id, offline_created_at,
           zone_id, counterparty_name, payment_method, unit_price_afn_per_mt, locked_usd_to_afn
         ) VALUES (
           $1,$2,'OUTBOUND_DISPATCH','ACTIVE',$3,$4,'N/A',$5::salt_grade,$6::destination_type,$7,$8,$9,
           $10,$11,$12,$12,$13,$12,$14,$15,$16::payment_method,$17,$18
         ) ON CONFLICT (client_sync_id) DO NOTHING`,
        [
          ticket.clientSyncId, ticket.ticketNumber, ticket.plate, ticket.driver, ticket.saltGrade,
          ticket.destinationType, ticket.detail || ticket.address, ticket.gross, ticket.tare,
          ticket.scale || "32AG2", hash, ticket.weighOutAt, operatorId, zoneId, ticket.customer,
          method, ticket.price || null, usdToAfn,
        ]
      );
      if (inserted === 1) counts.tickets += 1;
    }
    if (!ticket.price) continue;
    const quantity = Math.round(((ticket.gross - ticket.tare) / 1000) * 1000) / 1000;
    const total = Math.round(quantity * ticket.price * 100) / 100;
    const paid = Math.min(ticket.receipt || 0, total);
    const status = paid >= total ? "PAID" : paid > 0 ? "PARTIAL" : "ISSUED";
    const invoiceNo = (`INV-${ticket.ticketNumber}`).slice(0, 32);
    const invoiced = await step(
      `INSERT INTO invoices (
         invoice_number, customer_id, ticket_id, currency, exchange_rate_id, locked_usd_to_afn,
         unit_price, quantity_mt, subtotal_amount, status, issued_by, paid_afn, issued_at
       )
       SELECT $1, c.id, t.id, 'AFN', $2, $3, $4, $5, $6, $7, $8, $9, $10
       FROM customers c
       LEFT JOIN weighbridge_tickets t ON t.ticket_number = $11
       WHERE c.company_name = $12
       ON CONFLICT (invoice_number) DO UPDATE SET
         customer_id = EXCLUDED.customer_id,
         ticket_id = EXCLUDED.ticket_id,
         status = EXCLUDED.status,
         paid_afn = EXCLUDED.paid_afn`,
      [invoiceNo, rateId, usdToAfn, ticket.price, quantity, total, status, financeId, paid, ticket.weighOutAt, ticket.ticketNumber, ticket.customer]
    );
    if (invoiced === 1) counts.invoices += 1;
  }

  for (const customer of ledger.customers) {
    const saved = await step(
      `INSERT INTO customers (
         code, company_name, phone, customer_type, credit_limit_usd, credit_limit_afn,
         outstanding_afn, preferred_currency, address_herat
       ) VALUES ($1,$2,$3,$4,0,0,$5,'AFN',$6)
       ON CONFLICT (code) DO UPDATE SET
         company_name = EXCLUDED.company_name,
         credit_limit_afn = 0,
         credit_limit_usd = 0,
         outstanding_afn = EXCLUDED.outstanding_afn,
         phone = COALESCE(NULLIF(EXCLUDED.phone, ''), customers.phone),
         address_herat = COALESCE(EXCLUDED.address_herat, customers.address_herat)`,
      [customer.code, customer.companyName, customer.phone || null, customer.customerType, customer.outstandingAfn, customer.address || null]
    );
    if (saved === 1) counts.customers += 1;
  }

  await step(
    `UPDATE invoices i
     SET customer_id = keeper.id
     FROM customers typo, customers keeper
     WHERE typo.company_name = 'حایج نقیب الله'
       AND keeper.company_name = 'حاجی نقیب الله'
       AND i.customer_id = typo.id`
  );
  await step(
    `UPDATE weighbridge_tickets
     SET counterparty_name = 'حاجی نقیب الله'
     WHERE counterparty_name = 'حایج نقیب الله'`
  );
  await step(`DELETE FROM customers WHERE company_name = 'حایج نقیب الله'`);

  for (const payment of ledger.payments) {
    await step(
      `UPDATE financial_ledger
       SET counterparty = $2, bank_ref = $3, recorded_at = $4
       WHERE client_sync_id = $1`,
      [payment.clientSyncId, payment.counterparty, payment.reference, payment.recordedAt]
    );
  }

  const existingHawala = new Set(
    (await client.query("SELECT client_sync_id::text AS id FROM financial_ledger WHERE client_sync_id IS NOT NULL")).rows.map((row) => row.id)
  );
  for (const transfer of ledger.hawala) {
    if (!transfer.recordedAt) continue;
    if (existingHawala.has(transfer.clientSyncId)) {
      const updated = await step(
        `UPDATE financial_ledger
         SET counterparty = $2, hawala_saraf_name = $3, hawala_code = $4, recorded_at = $5
         WHERE client_sync_id = $1`,
        [transfer.clientSyncId, transfer.counterparty, transfer.saraf || null, transfer.code || null, transfer.recordedAt]
      );
      if (updated === 1) counts.hawala += 1;
    } else {
      const inserted = await step(
        `INSERT INTO financial_ledger (
           client_sync_id, entry_type, counterparty, currency, amount, locked_usd_to_afn, amount_afn_equiv,
           method, hawala_saraf_name, hawala_code, recorded_by, recorded_at
         ) VALUES ($1,'SUPPLIER_BILL',$2,'AFN',$3,$4,$3,'HAWALA',$5,$6,$7,$8)
         ON CONFLICT (client_sync_id) DO NOTHING`,
        [transfer.clientSyncId, transfer.counterparty, transfer.amount, usdToAfn, transfer.saraf || null, transfer.code || null, financeId, transfer.recordedAt]
      );
      if (inserted === 1) counts.hawala += 1;
    }
  }

  await step(
    `UPDATE mine_expenses SET category = CASE category
       WHEN 'DIESEL_FUEL' THEN 'DIESEL_GENERATOR'
       WHEN 'EQUIPMENT' THEN 'EQUIPMENT_REPAIR'
       WHEN 'CREW_FOOD' THEN 'CREW_FOOD_CAMP'
       WHEN 'TRANSPORT' THEN 'ROAD_TRANSPORT'
       WHEN 'OFFICE' THEN 'OFFICE_ADMIN'
       WHEN 'COMMUNICATION' THEN 'MOBILE_AIRTIME'
       WHEN 'STAFF_GIFT' THEN 'STAFF_WELFARE'
       WHEN 'GOVERNMENT_FEE' THEN 'BANK_CHARGE'
       WHEN 'CONTRACTOR' THEN 'CONTRACTOR_PAYMENT'
       ELSE category
     END
     WHERE expense_code LIKE 'WX%'`
  );
  for (const expense of ledger.expenses) {
    if (!expense.recordedAt) continue;
    const updated = await step(
      `UPDATE mine_expenses
       SET category = $2, payment_account_code = $3, created_at = $4
       WHERE expense_code = $1`,
      [expense.code, expense.category, expense.account, expense.recordedAt]
    );
    if (updated === 1) counts.expenses += 1;
  }

  for (const person of ledger.payroll) {
    const tazkira = person.tazkiraNo || person.employeeCode;
    const updated = await step(
      `UPDATE employees
       SET full_name = $2,
           tazkira_no = $3,
           role_title = $4,
           days_worked = $5,
           daily_wage_afn = $6,
           advances_deduction_afn = $7,
           salary_status = $8,
           last_paid_date = $9
       WHERE employee_code = $1`,
      [
        person.employeeCode,
        person.fullName,
        tazkira,
        person.roleTitle || "Staff",
        person.daysWorked || 0,
        person.dailyWageAfn || 0,
        person.advancesDeductionAfn || 0,
        person.salaryStatus === "PAID" ? "PAID" : "UNPAID",
        person.salaryStatus === "PAID" && person.paidAt ? String(person.paidAt).slice(0, 10) : null,
      ]
    );
    if (updated === 1) counts.payroll += 1;
  }

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

console.log(JSON.stringify({ ...counts, failed: [...new Set(counts.failed)].slice(0, 8), failureCount: counts.failed.length }));
