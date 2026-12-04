-- ONE-TIME DEMO CLEANUP. NOT part of the container entrypoint.
--
-- Earlier releases shipped a hardcoded demo dataset and, worse, deleted rows at
-- startup whenever a "demo" marker was detected. Both behaviours are gone. This
-- script is the only supported way to remove the demo rows that are already in
-- an existing database, and it must be run by hand:
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/remove-demo-data.sql
--
-- Prerequisite: db/align.sql must already have been applied (it adds the
-- client_sync_id columns this script matches on).
--
-- Every statement targets an explicit identity (client_sync_id, document code,
-- or a natural key) taken from the old demo seed. Nothing is matched by prefix,
-- pattern, or "looks like demo" heuristics, so real operator data is never in
-- scope. Rows that are already absent are simply skipped, which makes the script
-- safe to re-run.
--
-- Deletion order follows the foreign keys: ledger -> invoices -> tickets ->
-- everything else. The two anti-fraud delete guards are disabled for the
-- duration of the transaction and restored before it commits. audit_logs is
-- deliberately left intact: it is the immutable record of what this script did.

BEGIN;

ALTER TABLE weighbridge_tickets DISABLE TRIGGER trg_no_delete_weighbridge;
ALTER TABLE financial_ledger   DISABLE TRIGGER trg_no_delete_financial_ledger;

-- 1. Financial ledger (references invoices).
DELETE FROM financial_ledger
WHERE client_sync_id IN (
        'a1000000-0000-4000-8000-000000000011',
        'a1000000-0000-4000-8000-000000000012'
      )
   OR hawala_code = 'HW-9921-KHR'
   OR bank_ref = 'AIB-TXN-884120';

-- 2. Invoices (reference customers and weighbridge tickets).
DELETE FROM invoices
WHERE invoice_number IN ('INV-2026-0881', 'INV-2026-0882');

-- 3. Weighbridge tickets (reference customers and mine zones). The plate is
--    included so a real ticket that happens to reuse a demo number survives.
DELETE FROM weighbridge_tickets
WHERE (ticket_number = 'KNT-2026-001842' AND truck_plate = 'HRT-48291')
   OR (ticket_number = 'KNT-2026-001843' AND truck_plate = 'HRT-19044')
   OR (ticket_number = 'KNT-2026-001844' AND truck_plate = 'KBL-77310');

ALTER TABLE weighbridge_tickets ENABLE TRIGGER trg_no_delete_weighbridge;
ALTER TABLE financial_ledger   ENABLE TRIGGER trg_no_delete_financial_ledger;

-- 4. Extraction logs (reference equipment and mine zones).
DELETE FROM extraction_logs
WHERE client_sync_id IN (
        'c1010000-0000-4000-8000-000000000101',
        'c1010000-0000-4000-8000-000000000102',
        'c1010000-0000-4000-8000-000000000103'
      )
   OR (crew_lead_name = 'Eng. Ahmadullah Noori' AND raw_tonnage_mt = 148.5)
   OR (crew_lead_name = 'Zabihullah Karimi'     AND raw_tonnage_mt = 94.0)
   OR (crew_lead_name = 'Haji Gulabuddin'       AND raw_tonnage_mt = 82.4);

-- 5. HSE incidents.
DELETE FROM hse_incidents
WHERE client_sync_id IN (
        'b2010000-0000-4000-8000-000000000301',
        'b2010000-0000-4000-8000-000000000302'
      );

-- 6. Attendance records.
DELETE FROM attendance_records
WHERE client_sync_id IN (
        'a1000000-0000-4000-8000-000000000001',
        'a1000000-0000-4000-8000-000000000002'
      );

-- 7. Processing batches.
DELETE FROM processing_batches
WHERE batch_code IN ('PRC-2026-0412', 'PRC-2026-0413');

-- 8. Inventory transfers.
DELETE FROM inventory_transfers
WHERE transfer_code IN ('TRF-2026-0192', 'ADJ-2026-0044');

-- 9. Tonnage contracts.
DELETE FROM tonnage_contracts
WHERE contract_code IN ('CTR-EXP-2026-01', 'CTR-GOV-2026-04');

-- 10. MOMP royalty assessments.
DELETE FROM momp_royalty_assessments
WHERE period_label IN ('2026-11 (Current Cycle)', '2026-10 (Closed Cycle)');

-- 11. PPE issuances.
DELETE FROM ppe_issuances
WHERE (employee_code = 'EMP-GHR-011' AND issued_date = DATE '2026-11-15')
   OR (employee_code = 'EMP-KHS-008' AND issued_date = DATE '2026-11-16');

-- 12. Employees. Code plus name, so a real employee who inherited a demo code
--     is not removed.
DELETE FROM employees
WHERE (employee_code = 'EMP-GHR-011' AND full_name = 'Eng. Ahmadullah Noori')
   OR (employee_code = 'EMP-GHR-024' AND full_name = 'Zabihullah Karimi')
   OR (employee_code = 'EMP-KHS-008' AND full_name = 'Haji Gulabuddin')
   OR (employee_code = 'EMP-KNT-002' AND full_name = 'Fardin Ahmadi');

-- 13. Customers (now unreferenced).
DELETE FROM customers
WHERE (code = 'CUS-EXP-001' AND company_name = 'Khorasan Food Industries (Mashhad)')
   OR (code = 'CUS-HRT-014' AND company_name = 'Herat Central Salt Wholesalers')
   OR (code = 'CUS-GOV-003' AND company_name = 'Western Provinces Municipal De-Icing Tender');

-- 14. Fleet assets (now unreferenced).
DELETE FROM equipment_fleet
WHERE asset_code IN ('EXC-CAT336-02', 'LDR-KOM950-01', 'CRUSH-METSO-01', 'TRK-HINO-05');

-- 15. Warehouse stock. Quantities are mutable, so each row is only removed while
--     it still carries the exact demo figure. A row an operator has since
--     adjusted is left alone.
DELETE FROM warehouse_stock
WHERE (warehouse_code = 'WH-GHR-SITE' AND salt_grade = 'INDUSTRIAL_RAW_ROCK'  AND quantity_mt = 4820.5)
   OR (warehouse_code = 'WH-GHR-SITE' AND salt_grade = 'REFINED_IODIZED_25KG' AND quantity_mt = 612.0)
   OR (warehouse_code = 'WH-HRT-CITY' AND salt_grade = 'REFINED_IODIZED_25KG' AND quantity_mt = 440.0)
   OR (warehouse_code = 'WH-HRT-CITY' AND salt_grade = 'REFINED_IODIZED_1KG'  AND quantity_mt = 118.5)
   OR (warehouse_code = 'WH-ISQ-STG'  AND salt_grade = 'LIVESTOCK_SALT_BLOCK' AND quantity_mt = 290.0);

COMMIT;
