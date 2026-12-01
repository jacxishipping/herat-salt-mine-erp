-- Align the live database with both apps. Safe to run more than once.

ALTER TABLE users ALTER COLUMN password_hash SET DEFAULT 'DISABLED';
UPDATE users SET password_hash = 'DISABLED' WHERE password_hash = 'scrypt:c36b7970d65c5dc641e4649e2d58b789:2dbdf04b7c71df147548f7eabbde404c928a284f5cc114459aabf5e8f0b4c2998d145d81c6add8a93578c43c1bc7e9f52071f16fa770b2dbfa58fdc37f458df5';

ALTER TABLE weighbridge_tickets
  ADD COLUMN IF NOT EXISTS counterparty_name VARCHAR(160),
  ADD COLUMN IF NOT EXISTS payment_method payment_method,
  ADD COLUMN IF NOT EXISTS hawala_ref VARCHAR(80),
  ADD COLUMN IF NOT EXISTS unit_price_afn_per_mt NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS locked_usd_to_afn NUMERIC(12, 4);

ALTER TABLE financial_ledger
  ADD COLUMN IF NOT EXISTS client_sync_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS uq_financial_client_sync
  ON financial_ledger(client_sync_id) WHERE client_sync_id IS NOT NULL;

ALTER TABLE hse_incidents
  ADD COLUMN IF NOT EXISTS client_sync_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS uq_hse_client_sync
  ON hse_incidents(client_sync_id) WHERE client_sync_id IS NOT NULL;

ALTER TABLE inventory_ledger
  ADD COLUMN IF NOT EXISTS client_sync_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS uq_inventory_client_sync
  ON inventory_ledger(client_sync_id) WHERE client_sync_id IS NOT NULL;

ALTER TABLE mine_zones
  ADD COLUMN IF NOT EXISTS today_extracted_mt NUMERIC(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE equipment_fleet
  ADD COLUMN IF NOT EXISTS downtime_hours_month NUMERIC(8, 2) NOT NULL DEFAULT 0;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS credit_limit_afn NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS outstanding_afn NUMERIC(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS paid_afn NUMERIC(16, 2) NOT NULL DEFAULT 0;

ALTER TABLE employees
  ADD COLUMN IF NOT EXISTS site_zone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS days_worked INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS advances_deduction_afn NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS salary_status VARCHAR(16) NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN IF NOT EXISTS last_paid_date VARCHAR(20);

ALTER TABLE momp_royalty_assessments
  ADD COLUMN IF NOT EXISTS period_label VARCHAR(40);

CREATE UNIQUE INDEX IF NOT EXISTS uq_royalty_period_label
  ON momp_royalty_assessments(period_label) WHERE period_label IS NOT NULL;

CREATE TABLE IF NOT EXISTS attendance_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_sync_id  UUID UNIQUE NOT NULL,
  employee_code   VARCHAR(24) NOT NULL,
  full_name       VARCHAR(140) NOT NULL,
  shift_code      VARCHAR(20) NOT NULL,
  method          VARCHAR(40) NOT NULL,
  check_in_at     TIMESTAMPTZ NOT NULL,
  status          VARCHAR(16) NOT NULL,
  recorded_by     UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS warehouse_stock (
  warehouse_code  VARCHAR(20) NOT NULL,
  salt_grade      VARCHAR(40) NOT NULL,
  quantity_mt     NUMERIC(14, 3) NOT NULL,
  capacity_mt     NUMERIC(14, 2),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (warehouse_code, salt_grade)
);

CREATE TABLE IF NOT EXISTS inventory_transfers (
  transfer_code   VARCHAR(32) PRIMARY KEY,
  transfer_type   VARCHAR(32) NOT NULL,
  from_warehouse  VARCHAR(20) NOT NULL,
  to_warehouse    VARCHAR(20),
  salt_grade      VARCHAR(40) NOT NULL,
  quantity_mt     NUMERIC(12, 3) NOT NULL,
  reason          TEXT,
  recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tonnage_contracts (
  contract_code          VARCHAR(32) PRIMARY KEY,
  customer_name          VARCHAR(160) NOT NULL,
  salt_grade             VARCHAR(40) NOT NULL,
  contracted_mt          NUMERIC(12, 3) NOT NULL,
  delivered_mt           NUMERIC(12, 3) NOT NULL DEFAULT 0,
  tier_price_afn_per_mt  NUMERIC(12, 2) NOT NULL,
  currency               VARCHAR(8) NOT NULL DEFAULT 'AFN',
  valid_until            DATE,
  status                 VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
);

CREATE TABLE IF NOT EXISTS ppe_issuances (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code  VARCHAR(24) NOT NULL,
  full_name      VARCHAR(140) NOT NULL,
  items          TEXT NOT NULL,
  issued_date    DATE NOT NULL,
  inspector      VARCHAR(120) NOT NULL,
  UNIQUE (employee_code, issued_date, items)
);

-- One row per demo ticket number, using the web app's client id.
UPDATE weighbridge_tickets
SET client_sync_id = 'd2010000-0000-4000-8000-000000000201'
WHERE ticket_number = 'KNT-2026-001842'
  AND client_sync_id IS DISTINCT FROM 'd2010000-0000-4000-8000-000000000201';

UPDATE weighbridge_tickets
SET client_sync_id = 'd2010000-0000-4000-8000-000000000202'
WHERE ticket_number = 'KNT-2026-001843'
  AND client_sync_id IS DISTINCT FROM 'd2010000-0000-4000-8000-000000000202';

UPDATE weighbridge_tickets
SET client_sync_id = 'd2010000-0000-4000-8000-000000000203'
WHERE ticket_number = 'KNT-2026-001844'
  AND client_sync_id IS DISTINCT FROM 'd2010000-0000-4000-8000-000000000203';

-- The source seed for 001842 and 001843 is ACTIVE. A blank pending void was local drift.
UPDATE weighbridge_tickets
SET status = 'ACTIVE', void_reason = NULL
WHERE ticket_number IN ('KNT-2026-001842', 'KNT-2026-001843')
  AND status = 'VOID_PENDING'
  AND COALESCE(void_reason, '') = '';

UPDATE extraction_logs e
SET client_sync_id = map.sync_id
FROM (
  SELECT e2.id,
         CASE
           WHEN e2.crew_lead_name ILIKE 'Eng. Ahmadullah%' THEN 'c1010000-0000-4000-8000-000000000101'::uuid
           WHEN e2.crew_lead_name ILIKE 'Zabihullah%' THEN 'c1010000-0000-4000-8000-000000000102'::uuid
           WHEN e2.crew_lead_name ILIKE 'Haji Gulabuddin%' THEN 'c1010000-0000-4000-8000-000000000103'::uuid
         END AS sync_id,
         ROW_NUMBER() OVER (
           PARTITION BY CASE
             WHEN e2.crew_lead_name ILIKE 'Eng. Ahmadullah%' THEN 1
             WHEN e2.crew_lead_name ILIKE 'Zabihullah%' THEN 2
             WHEN e2.crew_lead_name ILIKE 'Haji Gulabuddin%' THEN 3
           END
           ORDER BY e2.created_at
         ) AS rn
  FROM extraction_logs e2
) map
WHERE e.id = map.id
  AND map.rn = 1
  AND map.sync_id IS NOT NULL
  AND e.client_sync_id IS DISTINCT FROM map.sync_id
  AND NOT EXISTS (
    SELECT 1 FROM extraction_logs other
    WHERE other.client_sync_id = map.sync_id AND other.id <> e.id
  );

DROP INDEX IF EXISTS uq_financial_client_sync;
CREATE UNIQUE INDEX uq_financial_client_sync ON financial_ledger(client_sync_id);
DROP INDEX IF EXISTS uq_hse_client_sync;
CREATE UNIQUE INDEX uq_hse_client_sync ON hse_incidents(client_sync_id);
DROP INDEX IF EXISTS uq_inventory_client_sync;
CREATE UNIQUE INDEX uq_inventory_client_sync ON inventory_ledger(client_sync_id);
DROP INDEX IF EXISTS uq_royalty_period_label;
CREATE UNIQUE INDEX uq_royalty_period_label ON momp_royalty_assessments(period_label);



ALTER TABLE audit_logs ALTER COLUMN record_id TYPE TEXT USING record_id::TEXT;

CREATE OR REPLACE FUNCTION fn_prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'SECURITY VIOLATION: Audit records are immutable.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON audit_logs;
CREATE TRIGGER trg_immutable_audit_logs
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION fn_prevent_audit_mutation();

CREATE OR REPLACE FUNCTION fn_audit_record()
RETURNS TRIGGER AS $$
DECLARE
  row_data JSONB;
  actor_text TEXT;
  audit_actor UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    row_data := to_jsonb(OLD);
  ELSE
    row_data := to_jsonb(NEW);
  END IF;

  actor_text := COALESCE(
    row_data ->> 'operator_id',
    row_data ->> 'recorded_by',
    row_data ->> 'reported_by',
    row_data ->> 'posted_by',
    row_data ->> 'filed_by',
    row_data ->> 'locked_by',
    row_data ->> 'supervisor_id'
  );
  BEGIN
    audit_actor := NULLIF(actor_text, '')::UUID;
  EXCEPTION WHEN invalid_text_representation THEN
    audit_actor := NULL;
  END;

  INSERT INTO audit_logs(table_name, record_id, action, old_data, new_data, actor_id)
  VALUES (
    TG_TABLE_NAME,
    COALESCE(row_data ->> 'id', row_data ->> 'code', row_data ->> 'entry_number', row_data ->> 'employee_code', 'unknown'),
    TG_OP,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) - 'password_hash' END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) - 'password_hash' END,
    audit_actor
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  target_table TEXT;
  target_tables TEXT[] := ARRAY[
    'users', 'app_settings', 'exchange_rates', 'mine_zones', 'equipment_fleet',
    'extraction_logs', 'warehouses', 'processing_batches', 'inventory_ledger',
    'customers', 'invoices', 'financial_ledger', 'momp_royalty_assessments',
    'employees', 'hse_incidents', 'journal_entries', 'journal_lines',
    'mine_expenses', 'supplier_bills', 'qc_lab_tests', 'export_shipments',
    'consumable_items', 'government_obligations', 'attendance_records',
    'inventory_transfers'
  ];
BEGIN
  FOREACH target_table IN ARRAY target_tables LOOP
    IF to_regclass(format('public.%I', target_table)) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', 'trg_audit_' || target_table, target_table);
      EXECUTE format(
        'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION fn_audit_record()',
        'trg_audit_' || target_table, target_table
      );
    END IF;
  END LOOP;
END;
$$;

GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_admin;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO erp_admin;
