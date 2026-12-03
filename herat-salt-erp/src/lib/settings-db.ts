import { getPgPool } from "@/lib/db";
import {
  AppSettings,
  CustomerAccount,
  DEFAULT_APP_SETTINGS,
  MineZone,
  OperatorAccount,
  UserRole,
  Warehouse,
  TranslationCatalog,
} from "@/types/erp";
import { BUILT_IN_TRANSLATION_KEYS, validateTranslationCatalog } from "@/lib/runtime-translations";

const ROLES = new Set<UserRole>([
  "MINE_OWNER",
  "SITE_OPS_MANAGER",
  "WEIGHBRIDGE_CLERK",
  "WAREHOUSE_OFFICER",
  "FINANCE_OFFICER",
  "HSE_COMPLIANCE_OFFICER",
]);

export function isUserRole(value: string): value is UserRole {
  return ROLES.has(value as UserRole);
}

export async function ensureAppSettingsTable(): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      id                         SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      company_name               VARCHAR(180) NOT NULL,
      momp_license_no            VARCHAR(80) NOT NULL,
      tax_id_tin                 VARCHAR(40) NOT NULL,
      scale_device_id            VARCHAR(40) NOT NULL,
      momp_royalty_rate_afn_mt   NUMERIC(12, 2) NOT NULL CHECK (momp_royalty_rate_afn_mt >= 0),
      default_margin_pct         NUMERIC(6, 2) NOT NULL CHECK (default_margin_pct >= 0),
      updated_at                 TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `INSERT INTO app_settings (
       id, company_name, momp_license_no, tax_id_tin, scale_device_id, momp_royalty_rate_afn_mt, default_margin_pct
     ) VALUES (1, $1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    [
      DEFAULT_APP_SETTINGS.companyName,
      DEFAULT_APP_SETTINGS.mompLicenseNo,
      DEFAULT_APP_SETTINGS.taxIdTin,
      DEFAULT_APP_SETTINGS.scaleDeviceId,
      DEFAULT_APP_SETTINGS.mompRoyaltyRateAfnPerMt,
      DEFAULT_APP_SETTINGS.defaultMarginPct,
    ]
  );
}

export async function readAppSettings(): Promise<AppSettings | null> {
  const pool = getPgPool();
  if (!pool) return null;
  await ensureAppSettingsTable();
  const res = await pool.query(
    `SELECT company_name, momp_license_no, tax_id_tin, scale_device_id,
            momp_royalty_rate_afn_mt, default_margin_pct
     FROM app_settings WHERE id = 1`
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    companyName: String(row.company_name),
    mompLicenseNo: String(row.momp_license_no),
    taxIdTin: String(row.tax_id_tin),
    scaleDeviceId: String(row.scale_device_id),
    mompRoyaltyRateAfnPerMt: Number(row.momp_royalty_rate_afn_mt),
    defaultMarginPct: Number(row.default_margin_pct),
  };
}

export async function readTranslationCatalog(): Promise<TranslationCatalog | null> {
  const pool = getPgPool();
  if (!pool) return null;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS translation_catalog (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      catalog JSONB NOT NULL DEFAULT '{"en":{},"fa":{},"ps":{}}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `INSERT INTO translation_catalog (id, catalog) VALUES (1, '{"en":{},"fa":{},"ps":{}}'::jsonb)
     ON CONFLICT (id) DO NOTHING`
  );
  const result = await pool.query(`SELECT catalog FROM translation_catalog WHERE id = 1`);
  if (!result.rows[0]?.catalog) return null;
  return validateTranslationCatalog(result.rows[0].catalog);
}

export async function writeTranslationCatalog(catalog: TranslationCatalog): Promise<void> {
  const validated = validateTranslationCatalog(catalog, BUILT_IN_TRANSLATION_KEYS);
  const pool = getPgPool();
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS translation_catalog (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      catalog JSONB NOT NULL DEFAULT '{"en":{},"fa":{},"ps":{}}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `INSERT INTO translation_catalog (id, catalog, updated_at)
     VALUES (1, $1::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET catalog = EXCLUDED.catalog, updated_at = NOW()`,
    [JSON.stringify(validated)]
  );
}

export async function writeAppSettings(settings: AppSettings, usdToAfn: number, lockedBy: string | null): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  await ensureAppSettingsTable();
  await pool.query(
    `UPDATE app_settings SET
       company_name = $1, momp_license_no = $2, tax_id_tin = $3, scale_device_id = $4,
       momp_royalty_rate_afn_mt = $5, default_margin_pct = $6, updated_at = NOW()
     WHERE id = 1`,
    [
      settings.companyName,
      settings.mompLicenseNo,
      settings.taxIdTin,
      settings.scaleDeviceId,
      settings.mompRoyaltyRateAfnPerMt,
      settings.defaultMarginPct,
    ]
  );
  const lockedByUuid = /^[0-9a-f-]{36}$/i.test(lockedBy || "") ? lockedBy : null;
  await pool.query(
    `INSERT INTO exchange_rates (rate_date, usd_to_afn, source, locked_by)
     VALUES (CURRENT_DATE, $1, 'Mine settings', $2::uuid)
     ON CONFLICT (rate_date) DO UPDATE SET usd_to_afn = EXCLUDED.usd_to_afn, locked_by = EXCLUDED.locked_by`,
    [usdToAfn, lockedByUuid]
  );
}

export async function readOperators(): Promise<OperatorAccount[]> {
  const pool = getPgPool();
  if (!pool) return [];
  const res = await pool.query(
    `SELECT email, full_name, role::text, is_active, COALESCE(phone, '') AS phone
     FROM users ORDER BY email`
  );
  return res.rows
    .filter((row) => isUserRole(String(row.role)))
    .map((row) => ({
      email: String(row.email),
      fullName: String(row.full_name),
      role: row.role as UserRole,
      isActive: Boolean(row.is_active),
      phone: String(row.phone || ""),
    }));
}

export async function writeZone(zone: MineZone): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  const res = await pool.query(
    `UPDATE mine_zones SET
       region = $2, name_en = $3, name_fa = $4, name_ps = $5, zone_type = $6::zone_type,
       gps_coords = $7, estimated_reserves_mt = $8, daily_target_mt = $9, is_active = $10
     WHERE code = $1`,
    [
      zone.code,
      zone.region,
      zone.nameEn,
      zone.nameFa,
      zone.namePs,
      zone.zoneType,
      zone.gpsCoords,
      zone.estimatedReservesMt,
      zone.dailyTargetMt,
      zone.isActive,
    ]
  );
  if (res.rowCount === 0) throw new Error("That quarry zone is not in the database.");
}

export async function writeWarehouse(warehouse: Warehouse): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  const res = await pool.query(
    `UPDATE warehouses SET name_en = $2, name_fa = $3, name_ps = $4, location_type = $5, capacity_mt = $6
     WHERE code = $1`,
    [warehouse.code, warehouse.nameEn, warehouse.nameFa, warehouse.namePs, warehouse.locationType, warehouse.capacityMt]
  );
  if (res.rowCount === 0) throw new Error("That warehouse is not in the database.");
}

export async function writeCustomer(customer: CustomerAccount): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  const res = await pool.query(
    `UPDATE customers SET
       company_name = $2, customer_type = $3, phone = $4,
       credit_limit_afn = $5, outstanding_afn = $6, preferred_currency = $7::currency_code
     WHERE code = $1`,
    [
      customer.code,
      customer.companyName,
      customer.customerType,
      customer.phone || null,
      customer.creditLimitAfn,
      customer.outstandingAfn,
      customer.preferredCurrency,
    ]
  );
  if (res.rowCount === 0) throw new Error("That buyer is not in the database.");
}

export async function writeOperator(
  operator: OperatorAccount,
  passwordHash: string | null
): Promise<void> {
  const pool = getPgPool();
  if (!pool) return;
  if (passwordHash) {
    await pool.query(
      `INSERT INTO users (full_name, email, phone, role, password_hash, is_active, preferred_lang)
       VALUES ($1, $2, $3, $4::user_role, $5, $6, 'fa')
       ON CONFLICT (email) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         phone = EXCLUDED.phone,
         role = EXCLUDED.role,
         password_hash = EXCLUDED.password_hash,
         is_active = EXCLUDED.is_active,
         updated_at = NOW()`,
      [operator.fullName, operator.email, operator.phone || null, operator.role, passwordHash, operator.isActive]
    );
    return;
  }
  const res = await pool.query(
    `UPDATE users SET full_name = $2, phone = $3, role = $4::user_role, is_active = $5, updated_at = NOW()
     WHERE lower(email) = lower($1)`,
    [operator.email, operator.fullName, operator.phone || null, operator.role, operator.isActive]
  );
  if (res.rowCount === 0) throw new Error("That operator is not in the database. Set a password to create the account.");
}
