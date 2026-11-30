using System;
using System.Globalization;
using HeratSaltErp.Models;
using Npgsql;

namespace HeratSaltErp.Services;

public sealed partial class PostgresLedger
{
    private void MergeModules(NpgsqlConnection conn, ErpLocalSnapshot snapshot)
    {
        Read(conn, "SELECT warehouse_code, salt_grade, quantity_mt FROM warehouse_stock", reader =>
        {
            var code = reader.GetString(0);
            var grade = reader.GetString(1);
            var row = snapshot.WarehouseStocks.Find(s => s.WarehouseCode == code && s.SaltGrade == grade);
            if (row is not null) row.QuantityMt = (double)reader.GetDecimal(2);
        });
        Read(conn, "SELECT asset_code, engine_hours, status, COALESCE(downtime_hours_month, 0) FROM equipment_fleet", reader =>
        {
            var asset = snapshot.FleetAssets.Find(a => a.AssetCode == reader.GetString(0));
            if (asset is null) return;
            asset.EngineHours = (double)reader.GetDecimal(1);
            asset.Status = reader.GetString(2);
            asset.DowntimeHoursMonth = (double)reader.GetDecimal(3);
        });
        Read(conn, "SELECT bill_number, supplier_name, category, amount_afn, due_date, status, COALESCE(payment_ref, '') FROM supplier_bills", reader =>
        {
            var number = reader.GetString(0);
            var bill = snapshot.SupplierBills.Find(b => b.BillNumber == number);
            if (bill is null)
            {
                bill = new SupplierBill { BillNumber = number };
                snapshot.SupplierBills.Add(bill);
            }
            bill.SupplierName = reader.GetString(1);
            bill.Category = reader.GetString(2);
            bill.AmountAfn = (double)reader.GetDecimal(3);
            bill.DueDate = reader.GetDateTime(4).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            bill.Status = reader.GetString(5);
            bill.PaymentRef = reader.GetString(6);
        });
        Read(conn, "SELECT obligation_code, status, paid_or_spent_afn FROM government_obligations", reader =>
        {
            var row = snapshot.GovernmentObligations.Find(g => g.ObligationCode == reader.GetString(0));
            if (row is null) return;
            row.Status = reader.GetString(1);
            row.PaidOrSpentAfn = (double)reader.GetDecimal(2);
        });
        Read(conn, "SELECT sku_code, stock_qty FROM consumable_items", reader =>
        {
            var row = snapshot.ConsumableItems.Find(c => c.SkuCode == reader.GetString(0));
            if (row is not null) row.StockQty = (double)reader.GetDecimal(1);
        });
        Read(conn, "SELECT shipment_code, status FROM export_shipments", reader =>
        {
            var row = snapshot.ExportShipments.Find(s => s.ShipmentCode == reader.GetString(0));
            if (row is not null) row.Status = reader.GetString(1);
        });
        Read(conn, "SELECT period_label, status FROM momp_royalty_assessments WHERE period_label IS NOT NULL", reader =>
        {
            var row = snapshot.MompRoyalties.Find(r => r.PeriodLabel == reader.GetString(0));
            if (row is not null) row.Status = reader.GetString(1);
        });
        Read(conn, "SELECT code, company_name, customer_type, credit_limit_afn, outstanding_afn FROM customers", reader =>
        {
            var code = reader.GetString(0);
            var customer = snapshot.Customers.Find(c => c.Code == code);
            if (customer is null)
            {
                customer = new CustomerAccount { Code = code };
                snapshot.Customers.Add(customer);
            }
            customer.CompanyName = reader.GetString(1);
            customer.CustomerType = reader.GetString(2);
            customer.CreditLimitAfn = (double)reader.GetDecimal(3);
            customer.OutstandingAfn = (double)reader.GetDecimal(4);
        });
        Read(conn,
            """
            SELECT i.invoice_number, COALESCE(t.ticket_number, ''), c.company_name, i.quantity_mt, i.subtotal_amount, i.paid_afn, i.status
            FROM invoices i
            JOIN customers c ON c.id = i.customer_id
            LEFT JOIN weighbridge_tickets t ON t.id = i.ticket_id
            """,
            reader =>
            {
                var number = reader.GetString(0);
                var invoice = snapshot.Invoices.Find(i => i.InvoiceNumber == number);
                if (invoice is null)
                {
                    invoice = new InvoiceRecord { InvoiceNumber = number };
                    snapshot.Invoices.Add(invoice);
                }
                invoice.TicketNumber = reader.GetString(1);
                invoice.CustomerName = reader.GetString(2);
                invoice.QuantityMt = (double)reader.GetDecimal(3);
                invoice.TotalAfn = (double)reader.GetDecimal(4);
                invoice.PaidAfn = (double)reader.GetDecimal(5);
                invoice.Status = reader.GetString(6);
            });
        Read(conn,
            """
            SELECT client_sync_id::text, entry_type, counterparty, currency::text, amount, locked_usd_to_afn, method::text,
                   COALESCE(hawala_saraf_name, ''), COALESCE(hawala_code, ''), COALESCE(bank_ref, ''), recorded_at
            FROM financial_ledger
            WHERE client_sync_id IS NOT NULL
            """,
            reader =>
            {
                var sync = reader.GetString(0);
                var saraf = reader.GetString(7);
                var code = reader.GetString(8);
                var bank = reader.GetString(9);
                var reference = saraf.Length > 0
                    ? (code.Length > 0 ? saraf + " " + code : saraf)
                    : (code.Length > 0 ? code : bank);
                var entry = snapshot.FinancialLedger.Find(e => string.Equals(e.ClientSyncId, sync, StringComparison.OrdinalIgnoreCase));
                if (entry is null)
                {
                    entry = new FinancialEntry { ClientSyncId = sync };
                    snapshot.FinancialLedger.Add(entry);
                }
                entry.EntryType = reader.GetString(1);
                entry.Counterparty = reader.GetString(2);
                entry.Currency = reader.GetString(3);
                entry.Amount = (double)reader.GetDecimal(4);
                entry.LockedUsdToAfn = (double)reader.GetDecimal(5);
                entry.Method = reader.GetString(6);
                entry.Reference = reference;
                entry.RecordedAt = reader.GetDateTime(10);
            });
        Read(conn,
            """
            SELECT employee_code, full_name, tazkira_no, role_title, COALESCE(site_zone, 'GHR-PIT-01'),
                   days_worked, daily_wage_afn, ton_bonus_afn, advances_deduction_afn, salary_status, COALESCE(last_paid_date, '')
            FROM employees
            """,
            reader =>
            {
                var code = reader.GetString(0);
                var person = snapshot.PayrollRecords.Find(e => e.EmployeeCode == code);
                if (person is null)
                {
                    person = new EmployeePayroll { EmployeeCode = code };
                    snapshot.PayrollRecords.Add(person);
                }
                person.FullName = reader.GetString(1);
                var tazkira = reader.GetString(2);
                person.TazkiraNo = tazkira == code ? "" : tazkira;
                person.RoleTitle = reader.GetString(3);
                person.SiteZone = reader.GetString(4);
                person.DaysWorked = reader.GetInt32(5);
                person.DailyWageAfn = (double)reader.GetDecimal(6);
                person.TonBonusAfn = (double)reader.GetDecimal(7);
                person.AdvancesDeductionAfn = (double)reader.GetDecimal(8);
                person.SalaryStatus = reader.GetString(9);
                person.LastPaidDate = reader.GetString(10);
            });
        Read(conn,
            """
            SELECT expense_code, category, description, payee, amount_afn, payment_account_code, COALESCE(receipt_ref, ''), created_at
            FROM mine_expenses
            """,
            reader =>
            {
                var code = reader.GetString(0);
                var expense = snapshot.MineExpenses.Find(e => e.ExpenseCode == code);
                if (expense is null)
                {
                    expense = new MineExpense { ExpenseCode = code, RecordedBy = "Excel import" };
                    snapshot.MineExpenses.Add(expense);
                }
                expense.Category = reader.GetString(1);
                expense.Description = reader.GetString(2);
                expense.Payee = reader.GetString(3);
                expense.AmountAfn = (double)reader.GetDecimal(4);
                expense.PaymentAccountCode = reader.GetString(5);
                expense.ReceiptRef = reader.GetString(6);
                expense.Date = reader.GetDateTime(7).ToString("yyyy-MM-dd HH:mm");
            });
    }

    private void PushModules(NpgsqlConnection conn, ErpLocalSnapshot snapshot, Guid operatorId, UserRole? role)
    {
        foreach (var zone in snapshot.Zones)
        {
            Sql(conn,
                "UPDATE mine_zones SET gps_coords = COALESCE(@gps, gps_coords), today_extracted_mt = @today, estimated_reserves_mt = @reserves, daily_target_mt = @target WHERE code = @code",
                ("gps", string.IsNullOrWhiteSpace(zone.GpsCoords) ? DBNull.Value : zone.GpsCoords),
                ("today", (decimal)zone.TodayExtractedMt),
                ("reserves", (decimal)zone.EstimatedReservesMt),
                ("target", (decimal)zone.DailyTargetMt),
                ("code", zone.Code));
        }
        Sql(conn,
            "INSERT INTO exchange_rates (rate_date, usd_to_afn, source) VALUES (CURRENT_DATE, @rate, 'Windows ERP') ON CONFLICT (rate_date) DO UPDATE SET usd_to_afn = EXCLUDED.usd_to_afn",
            ("rate", (decimal)snapshot.UsdToAfn));

        foreach (var asset in snapshot.FleetAssets)
        {
            Sql(conn,
                """
                INSERT INTO equipment_fleet (asset_code, name, category, engine_hours, status, last_service_date, next_service_hours, downtime_hours_month)
                VALUES (@code,@name,@cat,@hours,@status,@service,@next,@down)
                ON CONFLICT (asset_code) DO UPDATE SET engine_hours = EXCLUDED.engine_hours, status = EXCLUDED.status,
                  next_service_hours = EXCLUDED.next_service_hours, downtime_hours_month = EXCLUDED.downtime_hours_month
                """,
                ("code", asset.AssetCode), ("name", asset.Name), ("cat", asset.Category),
                ("hours", (decimal)asset.EngineHours), ("status", asset.Status),
                ("service", DateOrNull(asset.LastServiceDate)), ("next", (decimal)asset.NextServiceHours),
                ("down", (decimal)asset.DowntimeHoursMonth));
        }
        foreach (var stock in snapshot.WarehouseStocks)
        {
            Sql(conn,
                """
                INSERT INTO warehouse_stock (warehouse_code, salt_grade, quantity_mt, capacity_mt)
                VALUES (@code,@grade,@qty,@cap)
                ON CONFLICT (warehouse_code, salt_grade) DO UPDATE SET quantity_mt = EXCLUDED.quantity_mt, capacity_mt = EXCLUDED.capacity_mt, updated_at = NOW()
                """,
                ("code", stock.WarehouseCode), ("grade", stock.SaltGrade),
                ("qty", (decimal)stock.QuantityMt), ("cap", (decimal)stock.CapacityMt));
        }
        foreach (var transfer in snapshot.InventoryTransfers)
        {
            Sql(conn,
                """
                INSERT INTO inventory_transfers (transfer_code, transfer_type, from_warehouse, to_warehouse, salt_grade, quantity_mt, reason)
                VALUES (@code,@type,@from,@to,@grade,@qty,@reason) ON CONFLICT (transfer_code) DO NOTHING
                """,
                ("code", transfer.TransferCode), ("type", transfer.TransferType), ("from", transfer.FromWarehouse),
                ("to", transfer.ToWarehouse), ("grade", transfer.SaltGrade), ("qty", (decimal)transfer.QuantityMt),
                ("reason", transfer.Reason));
        }
        foreach (var batch in snapshot.ProcessingBatches.Where(b => b.OutputMt > 0 && b.OutputMt <= b.IntakeMt))
        {
            Sql(conn,
                """
                INSERT INTO processing_batches (batch_code, intake_tonnage_mt, output_tonnage_mt, salt_grade, iodine_ppm, warehouse_id, supervisor_id)
                SELECT @code,@intake,@output,@grade::salt_grade,@iodine,w.id,@user
                FROM warehouses w WHERE w.code = @warehouse
                ON CONFLICT (batch_code) DO NOTHING
                """,
                ("code", batch.BatchCode), ("intake", (decimal)batch.IntakeMt), ("output", (decimal)batch.OutputMt),
                ("grade", batch.SaltGrade), ("iodine", (decimal)batch.IodinePpm), ("user", operatorId),
                ("warehouse", batch.WarehouseCode));
        }
        foreach (var customer in snapshot.Customers)
        {
            Sql(conn,
                """
                INSERT INTO customers (code, company_name, customer_type, credit_limit_usd, credit_limit_afn, outstanding_afn, preferred_currency)
                VALUES (@code,@name,@type,@usd,@afn,@due,'AFN')
                ON CONFLICT (code) DO UPDATE SET credit_limit_afn = EXCLUDED.credit_limit_afn, outstanding_afn = EXCLUDED.outstanding_afn
                """,
                ("code", customer.Code), ("name", customer.CompanyName), ("type", customer.CustomerType),
                ("usd", (decimal)(customer.CreditLimitAfn / Math.Max(snapshot.UsdToAfn, 1))),
                ("afn", (decimal)customer.CreditLimitAfn), ("due", (decimal)customer.OutstandingAfn));
        }
        foreach (var invoice in snapshot.Invoices.Where(i => i.QuantityMt > 0 && i.TotalAfn > 0))
        {
            Sql(conn,
                """
                INSERT INTO invoices (
                  invoice_number, customer_id, ticket_id, currency, exchange_rate_id, locked_usd_to_afn,
                  unit_price, quantity_mt, subtotal_amount, status, issued_by, paid_afn
                )
                SELECT @no, c.id, t.id, 'AFN', r.id, @fx, @unit, @qty, @total, @status, @user, @paid
                FROM customers c
                JOIN exchange_rates r ON r.rate_date = (SELECT MAX(rate_date) FROM exchange_rates)
                LEFT JOIN weighbridge_tickets t ON t.ticket_number = @ticket
                WHERE c.company_name = @customer
                ON CONFLICT (invoice_number) DO UPDATE SET paid_afn = EXCLUDED.paid_afn, status = EXCLUDED.status
                """,
                ("no", invoice.InvoiceNumber), ("fx", (decimal)snapshot.UsdToAfn),
                ("unit", (decimal)(invoice.TotalAfn / invoice.QuantityMt)),
                ("qty", (decimal)invoice.QuantityMt), ("total", (decimal)invoice.TotalAfn),
                ("status", invoice.Status), ("user", operatorId), ("paid", (decimal)invoice.PaidAfn),
                ("ticket", invoice.TicketNumber), ("customer", invoice.CustomerName));
        }
        foreach (var contract in snapshot.Contracts)
        {
            Sql(conn,
                """
                INSERT INTO tonnage_contracts (contract_code, customer_name, salt_grade, contracted_mt, delivered_mt, tier_price_afn_per_mt, currency)
                VALUES (@code,@name,@grade,@qty,@done,@price,'AFN')
                ON CONFLICT (contract_code) DO UPDATE SET delivered_mt = EXCLUDED.delivered_mt
                """,
                ("code", contract.ContractCode), ("name", contract.CustomerName), ("grade", contract.SaltGrade),
                ("qty", (decimal)contract.ContractedMt), ("done", (decimal)contract.DeliveredMt),
                ("price", (decimal)contract.TierPriceAfnPerMt));
        }
        if (CanWriteFinance(role))
        {
            foreach (var account in snapshot.ChartOfAccounts)
            {
                Sql(conn,
                    """
                    INSERT INTO chart_of_accounts (code, name, account_type) VALUES (@code,@name,@type)
                    ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
                    """,
                    ("code", account.Code), ("name", account.Name), ("type", account.AccountType));
            }
            foreach (var entry in snapshot.FinancialLedger.Where(e => e.Amount > 0 && Guid.TryParse(e.ClientSyncId, out _)))
            {
                var reference = entry.Reference ?? "";
                Sql(conn,
                    """
                    INSERT INTO financial_ledger (
                      client_sync_id, entry_type, counterparty, currency, amount, locked_usd_to_afn, amount_afn_equiv,
                      method, hawala_code, bank_ref, recorded_by
                    ) VALUES (@id,@type,@who,@cur::currency_code,@amt,@fx,@afn,@method::payment_method,@hawala,@bank,@user)
                    ON CONFLICT (client_sync_id) DO NOTHING
                    """,
                    ("id", Guid.Parse(entry.ClientSyncId)), ("type", entry.EntryType), ("who", entry.Counterparty),
                    ("cur", entry.Currency), ("amt", (decimal)entry.Amount), ("fx", (decimal)entry.LockedUsdToAfn),
                    ("afn", (decimal)entry.AmountAfnEquiv), ("method", entry.Method is "CASH" or "BANK_TRANSFER" or "HAWALA" ? entry.Method : "CASH"),
                    ("hawala", entry.Method == "HAWALA" ? reference : DBNull.Value),
                    ("bank", entry.Method == "BANK_TRANSFER" ? reference : DBNull.Value),
                    ("user", operatorId));
            }
            foreach (var bill in snapshot.SupplierBills)
            {
                Sql(conn,
                    """
                    INSERT INTO supplier_bills (bill_number, supplier_name, category, amount_afn, due_date, status, payment_ref)
                    VALUES (@no,@name,@cat,@amt,@due,@status,@ref)
                    ON CONFLICT (bill_number) DO UPDATE SET status = EXCLUDED.status, payment_ref = EXCLUDED.payment_ref
                    """,
                    ("no", bill.BillNumber), ("name", bill.SupplierName), ("cat", bill.Category),
                    ("amt", (decimal)bill.AmountAfn), ("due", DateOrNull(bill.DueDate) ?? DateTime.UtcNow.Date),
                    ("status", bill.Status is "PAID" or "UNPAID" ? bill.Status : "UNPAID"),
                    ("ref", string.IsNullOrWhiteSpace(bill.PaymentRef) ? DBNull.Value : bill.PaymentRef));
            }
            foreach (var expense in snapshot.MineExpenses.Where(e => e.AmountAfn > 0))
            {
                Sql(conn,
                    """
                    INSERT INTO mine_expenses (expense_code, category, description, payee, amount_afn, payment_account_code, receipt_ref, recorded_by)
                    SELECT @code,@cat,@desc,@payee,@amt,@account,@ref,@user
                    WHERE EXISTS (SELECT 1 FROM chart_of_accounts WHERE code = @account)
                    ON CONFLICT (expense_code) DO NOTHING
                    """,
                    ("code", expense.ExpenseCode), ("cat", expense.Category), ("desc", expense.Description),
                    ("payee", expense.Payee), ("amt", (decimal)expense.AmountAfn), ("account", expense.PaymentAccountCode),
                    ("ref", expense.ReceiptRef), ("user", operatorId));
            }
            foreach (var journal in snapshot.JournalEntries.Where(j => j.AmountAfn > 0))
            {
                Sql(conn,
                    """
                    INSERT INTO journal_entries (entry_number, memo, posted_by)
                    SELECT @no,@memo,@user
                    WHERE NOT EXISTS (SELECT 1 FROM journal_entries WHERE entry_number = @no)
                    """,
                    ("no", journal.EntryNumber), ("memo", journal.Memo), ("user", operatorId));
                Sql(conn,
                    """
                    INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn)
                    SELECT e.id, @debit, @amt, 0 FROM journal_entries e
                    WHERE e.entry_number = @no
                      AND NOT EXISTS (SELECT 1 FROM journal_lines l WHERE l.journal_id = e.id)
                    """,
                    ("debit", journal.DebitAccountCode), ("amt", (decimal)journal.AmountAfn), ("no", journal.EntryNumber));
                Sql(conn,
                    """
                    INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn)
                    SELECT e.id, @credit, 0, @amt FROM journal_entries e
                    WHERE e.entry_number = @no
                      AND (SELECT COUNT(*) FROM journal_lines l WHERE l.journal_id = e.id) = 1
                    """,
                    ("credit", journal.CreditAccountCode), ("amt", (decimal)journal.AmountAfn), ("no", journal.EntryNumber));
            }
        }
        foreach (var royalty in snapshot.MompRoyalties)
        {
            var start = PeriodStart(royalty.PeriodLabel);
            Sql(conn,
                """
                INSERT INTO momp_royalty_assessments (
                  period_label, period_start, period_end, extracted_mt, exported_mt, royalty_rate_afn_mt, total_royalty_afn, customs_border_ref, status
                ) VALUES (@label,@start,@end,@extracted,@exported,@rate,@total,@ref,@status)
                ON CONFLICT (period_label) DO UPDATE SET status = EXCLUDED.status
                """,
                ("label", royalty.PeriodLabel), ("start", start),
                ("end", start.AddMonths(1).AddDays(-1)),
                ("extracted", (decimal)royalty.ExtractedMt), ("exported", (decimal)royalty.ExportedMt),
                ("rate", royalty.ExtractedMt > 0 ? (decimal)(royalty.TotalRoyaltyAfn / royalty.ExtractedMt) : 350m),
                ("total", (decimal)royalty.TotalRoyaltyAfn), ("ref", royalty.CustomsBorderRef), ("status", royalty.Status));
        }
        foreach (var employee in snapshot.PayrollRecords)
        {
            Sql(conn,
                """
                INSERT INTO employees (
                  employee_code, full_name, tazkira_no, role_title, daily_wage_afn, ton_bonus_afn, site_zone,
                  days_worked, advances_deduction_afn, salary_status, last_paid_date
                ) VALUES (@code,@name,@taz,@role,@wage,@bonus,@zone,@days,@adv,@pay,@paid)
                ON CONFLICT (employee_code) DO UPDATE SET
                  days_worked = EXCLUDED.days_worked, salary_status = EXCLUDED.salary_status,
                  advances_deduction_afn = EXCLUDED.advances_deduction_afn, last_paid_date = EXCLUDED.last_paid_date
                """,
                ("code", employee.EmployeeCode), ("name", employee.FullName),
                ("taz", string.IsNullOrWhiteSpace(employee.TazkiraNo) ? employee.EmployeeCode : employee.TazkiraNo),
                ("role", employee.RoleTitle), ("wage", (decimal)employee.DailyWageAfn), ("bonus", (decimal)employee.TonBonusAfn),
                ("zone", employee.SiteZone), ("days", employee.DaysWorked), ("adv", (decimal)employee.AdvancesDeductionAfn),
                ("pay", employee.SalaryStatus), ("paid", employee.LastPaidDate));
        }
        foreach (var row in snapshot.AttendanceRecords.Where(a => Guid.TryParse(a.ClientSyncId, out _)))
        {
            Sql(conn,
                """
                INSERT INTO attendance_records (client_sync_id, employee_code, full_name, shift_code, method, check_in_at, status, recorded_by)
                VALUES (@id,@code,@name,@shift,@method,@at,@status,@user) ON CONFLICT (client_sync_id) DO NOTHING
                """,
                ("id", Guid.Parse(row.ClientSyncId)), ("code", row.EmployeeCode), ("name", row.FullName),
                ("shift", row.ShiftCode), ("method", row.Method), ("at", DateTime.UtcNow),
                ("status", row.Status), ("user", operatorId));
        }
        foreach (var ppe in snapshot.PpeIssuances)
        {
            Sql(conn,
                """
                INSERT INTO ppe_issuances (employee_code, full_name, items, issued_date, inspector)
                VALUES (@code,@name,@items,@day,@inspector)
                ON CONFLICT (employee_code, issued_date, items) DO NOTHING
                """,
                ("code", ppe.EmployeeCode), ("name", ppe.FullName), ("items", ppe.Items),
                ("day", DateOrNull(ppe.IssuedDate) ?? DateTime.UtcNow.Date), ("inspector", ppe.Inspector));
        }
        foreach (var incident in snapshot.HseIncidents.Where(h => Guid.TryParse(h.ClientSyncId, out _)))
        {
            Sql(conn,
                """
                INSERT INTO hse_incidents (client_sync_id, zone_id, incident_type, severity, description, ppe_compliant, reported_by, reported_at)
                SELECT @id, z.id, @type, @severity::hse_severity, @desc, @ppe, @user, @at
                FROM mine_zones z WHERE z.code = @zone
                ON CONFLICT (client_sync_id) DO NOTHING
                """,
                ("id", Guid.Parse(incident.ClientSyncId)), ("type", incident.IncidentType),
                ("severity", incident.Severity), ("desc", incident.Description), ("ppe", incident.PpeCompliant),
                ("user", operatorId), ("at", AsUtc(incident.ReportedAt)), ("zone", incident.ZoneCode));
        }
        foreach (var test in snapshot.QcLabTests)
        {
            Sql(conn,
                """
                INSERT INTO qc_lab_tests (test_code, batch_code, salt_grade, nacl_purity_pct, moisture_pct, iodine_ppm, insoluble_pct, status, tested_by)
                VALUES (@code,@batch,@grade,@nacl,@moisture,@iodine,@insoluble,@status,@by)
                ON CONFLICT (test_code) DO NOTHING
                """,
                ("code", test.TestCode), ("batch", test.BatchCode), ("grade", test.SaltGrade),
                ("nacl", (decimal)test.NaClPurityPct), ("moisture", (decimal)test.MoisturePct),
                ("iodine", (decimal)test.IodinePpm), ("insoluble", (decimal)test.InsolublePct),
                ("status", test.Status), ("by", test.TestedBy));
        }
        foreach (var shipment in snapshot.ExportShipments)
        {
            Sql(conn,
                """
                INSERT INTO export_shipments (shipment_code, customs_decl_no, border_post, buyer_name, truck_plate, tonnage_mt, freight_afn, status)
                VALUES (@code,@decl,@border,@buyer,@plate,@tons,@freight,@status)
                ON CONFLICT (shipment_code) DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()
                """,
                ("code", shipment.ShipmentCode), ("decl", shipment.CustomsDeclNo), ("border", shipment.BorderPost),
                ("buyer", shipment.BuyerName), ("plate", shipment.TruckPlate), ("tons", (decimal)shipment.TonnageMt),
                ("freight", (decimal)shipment.FreightCostAfn), ("status", shipment.Status));
        }
        foreach (var item in snapshot.ConsumableItems)
        {
            Sql(conn,
                """
                INSERT INTO consumable_items (sku_code, item_name, category, unit, stock_qty, reorder_level, unit_cost_afn)
                VALUES (@sku,@name,@cat,@unit,@qty,@reorder,@cost)
                ON CONFLICT (sku_code) DO UPDATE SET stock_qty = EXCLUDED.stock_qty, updated_at = NOW()
                """,
                ("sku", item.SkuCode), ("name", item.ItemName), ("cat", item.Category), ("unit", item.Unit),
                ("qty", (decimal)item.StockQty), ("reorder", (decimal)item.ReorderLevel), ("cost", (decimal)item.UnitCostAfn));
        }
        foreach (var obligation in snapshot.GovernmentObligations.Where(g => g.BudgetOrDueAfn > 0))
        {
            Sql(conn,
                """
                INSERT INTO government_obligations (
                  obligation_code, title, obligation_type, category, ministry_or_agency, budget_or_due_afn, paid_or_spent_afn, due_date, status, reference_doc
                ) VALUES (@code,@title,@type,@cat,@agency,@budget,@paid,@due,@status,@doc)
                ON CONFLICT (obligation_code) DO UPDATE SET
                  paid_or_spent_afn = EXCLUDED.paid_or_spent_afn, status = EXCLUDED.status, updated_at = NOW()
                """,
                ("code", obligation.ObligationCode), ("title", obligation.Title),
                ("type", obligation.ObligationType is "CASH_PAYMENT" or "BUILD_PROJECT" ? obligation.ObligationType : "CASH_PAYMENT"),
                ("cat", obligation.Category), ("agency", obligation.MinistryOrAgency),
                ("budget", (decimal)obligation.BudgetOrDueAfn), ("paid", (decimal)obligation.PaidOrSpentAfn),
                ("due", DateOrNull(obligation.DueDate) ?? DateTime.UtcNow.Date),
                ("status", obligation.Status is "PENDING" or "IN_PROGRESS" or "COMPLETED" ? obligation.Status : "IN_PROGRESS"),
                ("doc", obligation.ReferenceDoc));
        }
        if (role is UserRole.MINE_OWNER)
        {
            foreach (var op in snapshot.Operators)
            {
                Sql(conn,
                    """
                    INSERT INTO users (full_name, email, role, password_hash)
                    VALUES (@name,@email,@role::user_role,@hash)
                    ON CONFLICT (email) DO UPDATE SET is_active = @active, full_name = EXCLUDED.full_name, role = EXCLUDED.role
                    """,
                    ("name", op.FullName), ("email", op.Email), ("role", op.Role.ToString()),
                    ("hash", HashPassword("herat2026")), ("active", op.IsActive));
            }
        }
    }

    private void Sql(NpgsqlConnection conn, string sql, params (string Name, object Value)[] args)
    {
        try
        {
            using var cmd = new NpgsqlCommand(sql, conn);
            foreach (var (name, value) in args) cmd.Parameters.AddWithValue(name, value ?? DBNull.Value);
            cmd.ExecuteNonQuery();
        }
        catch (Exception ex)
        {
            LastError ??= Safe(ex);
        }
    }

    private static void Read(NpgsqlConnection conn, string sql, Action<NpgsqlDataReader> row)
    {
        try
        {
            using var cmd = new NpgsqlCommand(sql, conn);
            using var reader = cmd.ExecuteReader();
            while (reader.Read()) row(reader);
        }
        catch
        {
            // A missing table on an older database leaves the local copy in place.
        }
    }

    private static DateTime PeriodStart(string label)
    {
        if (label.Length >= 7 && DateTime.TryParseExact(label[..7], "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var month))
            return month;
        return new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1);
    }

    private static object DateOrNull(string value)
    {
        if (DateTime.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            return parsed.Date;
        return DBNull.Value;
    }
}
