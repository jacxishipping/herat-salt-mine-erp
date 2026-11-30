import crypto from "crypto";
import { Pool, type PoolClient } from "pg";
import { UserRole } from "@/types/erp";
import {
  ExtractionLog,
  AttendanceRecord,
  FinancialEntry,
  HseIncident,
  WeighbridgeTicket,
} from "@/types/erp";

const globalForPg = globalThis as unknown as { pgPool?: Pool };

export type PgExecutor = Pool | PoolClient;

export async function withPgTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let releaseError: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("PostgreSQL rollback failed", rollbackError);
      releaseError = rollbackError instanceof Error ? rollbackError : new Error("Rollback failed");
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}

export function isPostgresConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getPgPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!globalForPg.pgPool) {
    globalForPg.pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }
  return globalForPg.pgPool;
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, stored: string): boolean {
  if (!stored.startsWith("scrypt:")) return false;
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const [, salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function verifyUserPasswordPg(
  email: string,
  password: string
): Promise<{ id: string; fullName: string; role: UserRole; preferredLang: "en" | "fa" | "ps" } | null> {
  const pool = getPgPool();
  if (!pool) return null;
  const res = await pool.query(
    "SELECT id, full_name, role, password_hash, preferred_lang FROM users WHERE lower(email) = lower($1) AND is_active = TRUE LIMIT 1",
    [email]
  );
  const row = res.rows[0];
  if (!row) return null;
  if (!verifyPasswordScrypt(password, row.password_hash)) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    role: row.role as UserRole,
    preferredLang: (row.preferred_lang || "en") as "en" | "fa" | "ps",
  };
}

export async function checkPostgresHealth(): Promise<{
  connected: boolean;
  mode: "POSTGRESQL" | "IN_MEMORY_FALLBACK";
  error?: string;
}> {
  const pool = getPgPool();
  if (!pool) return { connected: false, mode: "IN_MEMORY_FALLBACK" };
  try {
    await pool.query("SELECT 1");
    return { connected: true, mode: "POSTGRESQL" };
  } catch {
    return {
      connected: false,
      mode: "IN_MEMORY_FALLBACK",
      error: "database unreachable",
    };
  }
}

async function lookupUserId(email: string, pool: PgExecutor | null = getPgPool()): Promise<string> {
  if (!pool) throw new Error("PostgreSQL is not configured");
  const res = await pool.query(
    "SELECT id FROM users WHERE lower(email) = lower($1) AND is_active = TRUE LIMIT 1",
    [email]
  );
  if (!res.rows[0]?.id) {
    throw new Error("Operator is not provisioned in PostgreSQL.");
  }
  return res.rows[0].id as string;
}

function num(value: unknown): number {
  return Number(value);
}

export async function findMirroredTicket(
  clientSyncId: string,
  pool: PgExecutor | null = getPgPool()
): Promise<WeighbridgeTicket | null> {
  if (!pool) return null;
  const res = await pool.query(
    `SELECT t.id, t.client_sync_id, t.ticket_number, t.direction, t.status,
            t.truck_plate, t.driver_name, t.driver_tazkira, t.salt_grade,
            t.destination_type, t.destination_detail, t.gross_weight_kg, t.tare_weight_kg,
            t.net_weight_kg, t.scale_device_id, t.qr_payload_hash, t.weigh_out_at,
            t.void_reason, t.offline_created_at, t.synced_at,
            t.counterparty_name, t.payment_method::text AS payment_method, t.hawala_ref,
            t.unit_price_afn_per_mt, t.locked_usd_to_afn,
            z.code AS zone_code, u.full_name AS operator_name, a.full_name AS approver_name
     FROM weighbridge_tickets t
     JOIN users u ON u.id = t.operator_id
     LEFT JOIN mine_zones z ON z.id = t.zone_id
     LEFT JOIN users a ON a.id = t.void_approved_by
     WHERE t.client_sync_id = $1
     LIMIT 1`,
    [clientSyncId]
  );
  const row = res.rows[0];
  return row ? mapTicket(row) : null;
}

function mapTicket(row: Record<string, unknown>): WeighbridgeTicket {
  return {
    id: String(row.id),
    clientSyncId: String(row.client_sync_id),
    ticketNumber: String(row.ticket_number),
    direction: row.direction as WeighbridgeTicket["direction"],
    status: row.status as WeighbridgeTicket["status"],
    truckPlate: String(row.truck_plate),
    driverName: String(row.driver_name),
    driverTazkira: String(row.driver_tazkira),
    counterpartyName: String(row.counterparty_name || ""),
    paymentMethod: row.payment_method
      ? (row.payment_method as WeighbridgeTicket["paymentMethod"])
      : undefined,
    hawalaRef: row.hawala_ref ? String(row.hawala_ref) : undefined,
    zoneCode: row.zone_code ? String(row.zone_code) : undefined,
    saltGrade: row.salt_grade as WeighbridgeTicket["saltGrade"],
    destinationType: row.destination_type as WeighbridgeTicket["destinationType"],
    destinationDetail: String(row.destination_detail || ""),
    grossWeightKg: num(row.gross_weight_kg),
    tareWeightKg: num(row.tare_weight_kg),
    netWeightKg: num(row.net_weight_kg),
    unitPriceAfnPerMt: num(row.unit_price_afn_per_mt),
    lockedUsdToAfn: num(row.locked_usd_to_afn),
    scaleDeviceId: String(row.scale_device_id),
    qrPayloadHash: String(row.qr_payload_hash),
    weighOutAt: new Date(String(row.weigh_out_at)).toISOString(),
    operatorName: String(row.operator_name),
    voidReason: row.void_reason ? String(row.void_reason) : undefined,
    voidApprovedBy: row.approver_name ? String(row.approver_name) : undefined,
    offlineCreatedAt: new Date(String(row.offline_created_at)).toISOString(),
    syncedAt: row.synced_at ? new Date(String(row.synced_at)).toISOString() : undefined,
    syncState: "SYNCED",
  };
}

export async function persistWeighbridgeTicketPg(params: {
  clientSyncId: string;
  ticketNumber: string;
  direction: string;
  truckPlate: string;
  driverName: string;
  driverTazkira: string;
  saltGrade: string;
  destinationType: string;
  destinationDetail: string;
  grossWeightKg: number;
  tareWeightKg: number;
  scaleDeviceId: string;
  qrPayloadHash: string;
  weighOutAt: string;
  offlineCreatedAt: string;
  zoneCode?: string;
  operatorEmail: string;
  counterpartyName?: string;
  paymentMethod?: string;
  hawalaRef?: string;
  unitPriceAfnPerMt?: number;
  lockedUsdToAfn?: number;
  status?: string;
}, pool: PgExecutor | null = getPgPool()): Promise<void> {
  if (!pool) return;
  const operatorId = await lookupUserId(params.operatorEmail, pool);
  let zoneId: string | null = null;
  if (params.zoneCode) {
    const zone = await pool.query("SELECT id FROM mine_zones WHERE code = $1 LIMIT 1", [
      params.zoneCode,
    ]);
    if (!zone.rows[0]?.id) {
      throw new Error(`Unknown mine zone ${params.zoneCode}.`);
    }
    zoneId = zone.rows[0].id as string;
  }
  await pool.query(
    `INSERT INTO weighbridge_tickets (
      client_sync_id, ticket_number, direction, status, truck_plate, driver_name,
      driver_tazkira, salt_grade, destination_type, destination_detail,
      gross_weight_kg, tare_weight_kg, scale_device_id, qr_payload_hash,
      weigh_in_at, weigh_out_at, operator_id, offline_created_at, zone_id,
      counterparty_name, payment_method, hawala_ref, unit_price_afn_per_mt, locked_usd_to_afn
    ) VALUES (
      $1,$2,$3,COALESCE($18,'ACTIVE')::ticket_status,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,$15,$16,$17,
      $19,$20::payment_method,$21,$22,$23
    )
    ON CONFLICT (client_sync_id) DO UPDATE SET
      status = CASE
        WHEN weighbridge_tickets.status = 'VOIDED' THEN 'VOIDED'::ticket_status
        WHEN weighbridge_tickets.status = 'VOID_PENDING' AND EXCLUDED.status = 'ACTIVE' THEN weighbridge_tickets.status
        ELSE EXCLUDED.status
      END,
      counterparty_name = COALESCE(EXCLUDED.counterparty_name, weighbridge_tickets.counterparty_name),
      payment_method = COALESCE(EXCLUDED.payment_method, weighbridge_tickets.payment_method),
      hawala_ref = COALESCE(EXCLUDED.hawala_ref, weighbridge_tickets.hawala_ref),
      unit_price_afn_per_mt = COALESCE(EXCLUDED.unit_price_afn_per_mt, weighbridge_tickets.unit_price_afn_per_mt),
      locked_usd_to_afn = COALESCE(EXCLUDED.locked_usd_to_afn, weighbridge_tickets.locked_usd_to_afn),
      qr_payload_hash = CASE WHEN length(EXCLUDED.qr_payload_hash) = 64 THEN EXCLUDED.qr_payload_hash ELSE weighbridge_tickets.qr_payload_hash END,
      destination_detail = COALESCE(NULLIF(EXCLUDED.destination_detail, ''), weighbridge_tickets.destination_detail)`,
    [
      params.clientSyncId,
      params.ticketNumber,
      params.direction,
      params.truckPlate,
      params.driverName,
      params.driverTazkira,
      params.saltGrade,
      params.destinationType,
      params.destinationDetail,
      params.grossWeightKg,
      params.tareWeightKg,
      params.scaleDeviceId,
      params.qrPayloadHash,
      params.weighOutAt,
      operatorId,
      params.offlineCreatedAt,
      zoneId,
      params.status || "ACTIVE",
      params.counterpartyName || null,
      params.paymentMethod || null,
      params.hawalaRef || null,
      params.unitPriceAfnPerMt || null,
      params.lockedUsdToAfn || null,
    ]
  );
}

export async function voidWeighbridgeTicketPg(params: {
  ticketNumber: string;
  status: "VOID_PENDING" | "VOIDED";
  reason: string;
  approverEmail?: string;
}): Promise<"updated" | "missing"> {
  const pool = getPgPool();
  if (!pool) return "missing";
  const approverId = params.approverEmail
    ? await lookupUserId(params.approverEmail)
    : null;
  const res = await pool.query(
    `UPDATE weighbridge_tickets
     SET status = $1::ticket_status,
         void_reason = $2,
         void_approved_by = CASE WHEN $1::ticket_status = 'VOIDED'::ticket_status THEN COALESCE(void_approved_by, $3::uuid) ELSE void_approved_by END,
         void_approved_at = CASE WHEN $1::ticket_status = 'VOIDED'::ticket_status THEN NOW() ELSE void_approved_at END
     WHERE ticket_number = $4`,
    [params.status, params.reason, approverId, params.ticketNumber]
  );
  return (res.rowCount ?? 0) > 0 ? "updated" : "missing";
}

export async function persistExtractionLogPg(params: {
  clientSyncId: string;
  zoneCode: string;
  shiftCode: string;
  logDate: string;
  method: string;
  rawTonnageMt: number;
  crewLeadName: string;
  fuelUsedL: number;
  engineHoursDelta: number;
  moisturePct: number;
  offlineCreatedAt: string;
  operatorEmail: string;
}, pool: PgExecutor | null = getPgPool()): Promise<boolean> {
  if (!pool) return true;
  const [zone, operatorId] = await Promise.all([
    pool.query("SELECT id FROM mine_zones WHERE code = $1 LIMIT 1", [params.zoneCode]),
    lookupUserId(params.operatorEmail, pool),
  ]);
  if (!zone.rows[0]?.id) {
    throw new Error(`Unknown mine zone ${params.zoneCode}.`);
  }
  const result = await pool.query(
    `INSERT INTO extraction_logs (
      client_sync_id, zone_id, shift_code, log_date, method, raw_tonnage_mt,
      crew_lead_name, fuel_used_l, engine_hours_delta, moisture_pct,
      offline_created_at, created_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT (client_sync_id) DO NOTHING RETURNING client_sync_id`,
    [
      params.clientSyncId,
      zone.rows[0].id,
      params.shiftCode,
      params.logDate,
      params.method,
      params.rawTonnageMt,
      params.crewLeadName,
      params.fuelUsedL,
      params.engineHoursDelta,
      params.moisturePct,
      params.offlineCreatedAt,
      operatorId,
    ]
  );
  return result.rows.length > 0;
}

function mapExtraction(row: Record<string, unknown>): ExtractionLog {
  return {
    id: String(row.client_sync_id), clientSyncId: String(row.client_sync_id),
    zoneId: String(row.zone_id), zoneCode: String(row.zone_code),
    shiftCode: row.shift_code as ExtractionLog["shiftCode"],
    logDate: new Date(String(row.log_date)).toISOString().slice(0, 10),
    method: row.method as ExtractionLog["method"], rawTonnageMt: num(row.raw_tonnage_mt),
    crewLeadName: String(row.crew_lead_name), equipmentCode: "", fuelUsedL: num(row.fuel_used_l),
    engineHoursDelta: num(row.engine_hours_delta), moisturePct: num(row.moisture_pct),
    notes: row.notes ? String(row.notes) : undefined,
    offlineCreatedAt: new Date(String(row.offline_created_at)).toISOString(),
    syncedAt: row.synced_at ? new Date(String(row.synced_at)).toISOString() : undefined,
    syncState: "SYNCED",
  };
}

export async function findMirroredExtraction(clientSyncId: string, pool: PgExecutor | null = getPgPool()): Promise<ExtractionLog | null> {
  if (!pool) return null;
  const result = await pool.query(
    `SELECT e.*, z.id AS zone_id, z.code AS zone_code FROM extraction_logs e
     JOIN mine_zones z ON z.id = e.zone_id WHERE e.client_sync_id = $1`,
    [clientSyncId]
  );
  return result.rows[0] ? mapExtraction(result.rows[0]) : null;
}

export async function persistFinancialEntryPg(
  entry: Pick<
    FinancialEntry,
    | "entryType"
    | "counterparty"
    | "currency"
    | "amount"
    | "lockedUsdToAfn"
    | "amountAfnEquiv"
    | "method"
    | "hawalaSarafName"
    | "hawalaCode"
    | "bankRef"
    | "clientSyncId"
  >,
  operatorEmail: string,
  pool: PgExecutor | null = getPgPool()
): Promise<void> {
  if (!pool) return;
  const operatorId = await lookupUserId(operatorEmail, pool);
  await pool.query(
    `INSERT INTO financial_ledger (
      client_sync_id, entry_type, counterparty, currency, amount, locked_usd_to_afn, amount_afn_equiv,
      method, hawala_saraf_name, hawala_code, bank_ref, recorded_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT (client_sync_id) DO NOTHING`,
    [
      entry.clientSyncId || null,
      entry.entryType,
      entry.counterparty,
      entry.currency,
      entry.amount,
      entry.lockedUsdToAfn,
      entry.amountAfnEquiv,
      entry.method,
      entry.hawalaSarafName || null,
      entry.hawalaCode || null,
      entry.bankRef || null,
      operatorId,
    ]
  );
}

export async function maxTicketSequence(pool: PgExecutor | null = getPgPool()): Promise<number> {
  if (!pool) return 0;
  const res = await pool.query(
    `SELECT COALESCE(MAX(CAST(split_part(ticket_number, '-', 3) AS INTEGER)), 0) AS n
     FROM weighbridge_tickets
     WHERE ticket_number ~ '^KNT-[0-9]{4}-[0-9]+$'`
  );
  return Number(res.rows[0]?.n || 0);
}

export async function persistAttendancePg(record: AttendanceRecord, email: string, pool: PgExecutor | null = getPgPool()): Promise<void> {
  if (!pool) return;
  const operatorId = await lookupUserId(email, pool);
  await pool.query(
    `INSERT INTO attendance_records (client_sync_id, employee_code, full_name, shift_code, method, check_in_at, status, recorded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (client_sync_id) DO NOTHING`,
    [record.clientSyncId, record.employeeCode, record.fullName, record.shiftCode, record.method, record.checkInAt, record.status, operatorId]
  );
}

export async function persistHseIncidentPg(incident: HseIncident, email: string, pool: PgExecutor | null = getPgPool()): Promise<void> {
  if (!pool) return;
  const operatorId = await lookupUserId(email, pool);
  const result = await pool.query(
    `INSERT INTO hse_incidents (client_sync_id, zone_id, incident_type, severity, description, ppe_compliant, reported_by, reported_at)
     SELECT $1,z.id,$3,$4::hse_severity,$5,$6,$7,$8 FROM mine_zones z WHERE z.code = $2
     ON CONFLICT (client_sync_id) DO UPDATE SET client_sync_id = EXCLUDED.client_sync_id RETURNING id`,
    [incident.clientSyncId, incident.zoneCode, incident.incidentType, incident.severity, incident.description, incident.ppeCompliant, operatorId, incident.reportedAt]
  );
  if (!result.rows[0]) throw new Error("Unknown mine zone.");
}

export async function fetchMirroredLedgers(): Promise<{
  tickets: WeighbridgeTicket[];
  extractions: ExtractionLog[];
} | null> {
  const pool = getPgPool();
  if (!pool) return null;
  const [tickets, extractions] = await Promise.all([
    pool.query(
      `SELECT t.id, t.client_sync_id, t.ticket_number, t.direction, t.status,
              t.truck_plate, t.driver_name, t.driver_tazkira, t.salt_grade,
              t.destination_type, t.destination_detail, t.gross_weight_kg, t.tare_weight_kg,
              t.net_weight_kg, t.scale_device_id, t.qr_payload_hash, t.weigh_out_at,
              t.void_reason, t.offline_created_at, t.synced_at,
              t.counterparty_name, t.payment_method::text AS payment_method, t.hawala_ref,
              t.unit_price_afn_per_mt, t.locked_usd_to_afn,
              z.code AS zone_code, u.full_name AS operator_name, a.full_name AS approver_name
       FROM weighbridge_tickets t
       JOIN users u ON u.id = t.operator_id
       LEFT JOIN mine_zones z ON z.id = t.zone_id
       LEFT JOIN users a ON a.id = t.void_approved_by
       ORDER BY t.created_at DESC`
    ),
    pool.query(
      `SELECT e.client_sync_id, e.shift_code, e.log_date, e.method, e.raw_tonnage_mt,
              e.crew_lead_name, e.fuel_used_l, e.engine_hours_delta, e.moisture_pct,
              e.notes, e.offline_created_at, e.synced_at, z.id AS zone_id, z.code AS zone_code
       FROM extraction_logs e
       JOIN mine_zones z ON z.id = e.zone_id
       ORDER BY e.created_at DESC`
    ),
  ]);
  return {
    tickets: tickets.rows.map((row) => mapTicket(row)),
    extractions: extractions.rows.map(mapExtraction),
  };
}
