import crypto from "crypto";
import fs from "fs";
import path from "path";
import { StoreActor } from "@/lib/actor";
import { getSecret } from "@/lib/auth";
import {
  findMirroredTicket,
  maxTicketSequence,
  persistExtractionLogPg,
  persistFinancialEntryPg,
  getPgPool,
  persistWeighbridgeTicketPg,
  voidWeighbridgeTicketPg,
} from "@/lib/db";
import { reconcileStore, schedulePgPush } from "@/lib/pg-mirror";
import {
  AppSettings,
  AttendanceRecord,
  AuditLogEntry,
  CustomerAccount,
  DailyProductionPoint,
  EmployeePayrollRecord,
  ExtractionLog,
  ConsumableItem,
  ExportShipment,
  FinancialEntry,
  FleetAsset,
  GlAccount,
  GovernmentObligation,
  HseIncident,
  InventoryTransfer,
  InvoiceRecord,
  JournalRecord,
  MineExpense,
  MineZone,
  MompRoyaltyAssessment,
  OperatorAccount,
  PpeIssuance,
  ProcessingBatch,
  QcLabTest,
  SupplierBill,
  TonnageContract,
  TranslationCatalog,
  DEFAULT_APP_SETTINGS,
  Warehouse,
  WarehouseStockItem,
  WeighbridgeTicket,
} from "@/types/erp";
import { DEFAULT_USD_TO_AFN } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

export interface ErpServerState {
  usdToAfn: number;
  zones: MineZone[];
  fleetAssets: FleetAsset[];
  extractionLogs: ExtractionLog[];
  weighbridgeTickets: WeighbridgeTicket[];
  auditLogs: AuditLogEntry[];
  weeklySeries: DailyProductionPoint[];
  warehouses: Warehouse[];
  warehouseStock: WarehouseStockItem[];
  inventoryTransfers: InventoryTransfer[];
  processingBatches: ProcessingBatch[];
  customers: CustomerAccount[];
  contracts: TonnageContract[];
  invoices: InvoiceRecord[];
  financialLedger: FinancialEntry[];
  mompRoyalties: MompRoyaltyAssessment[];
  payrollRecords: EmployeePayrollRecord[];
  attendanceRecords: AttendanceRecord[];
  ppeIssuances: PpeIssuance[];
  hseIncidents: HseIncident[];
  mineExpenses: MineExpense[];
  appSettings: AppSettings;
  translationCatalog: TranslationCatalog;
  operators: OperatorAccount[];
  glAccounts: GlAccount[];
  journals: JournalRecord[];
  supplierBills: SupplierBill[];
  qcLabTests: QcLabTest[];
  exportShipments: ExportShipment[];
  consumables: ConsumableItem[];
  governmentObligations: GovernmentObligation[];
}

export function generateQrHash(payload: {
  ticketNumber: string;
  truckPlate: string;
  netWeightKg: number;
  weighOutAt: string;
}): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(
      `${payload.ticketNumber}|${payload.truckPlate}|${payload.netWeightKg}|${payload.weighOutAt}`
    )
    .digest("hex")
    .toUpperCase();
}

// Reference data mirrored from db/seed.sql. It is only used when the store file
// is missing and Postgres is not configured, so a fresh install can still open
// the weighbridge and processing screens. No transactional rows live here.
const BOOTSTRAP_ZONES: MineZone[] = [
  {
    id: "zone-ghr-01",
    code: "GHR-PIT-01",
    region: "Ghoryan",
    nameEn: "Ghoryan North Rock Pit",
    nameFa: "گودال سنگ نمک شمال غوریان",
    namePs: "د غوریان شمالي ډبرین کنده",
    zoneType: "PIT",
    gpsCoords: "34.3421 N, 61.4912 E",
    estimatedReservesMt: 420000,
    dailyTargetMt: 180,
    todayExtractedMt: 0,
    isActive: true,
  },
  {
    id: "zone-ghr-02",
    code: "GHR-TUN-02",
    region: "Ghoryan",
    nameEn: "Ghoryan Deep Seam Tunnel B",
    nameFa: "تونل رگه عمیق غوریان ب",
    namePs: "د غوریان ژور تونل ب",
    zoneType: "TUNNEL",
    gpsCoords: "34.3389 N, 61.4875 E",
    estimatedReservesMt: 285000,
    dailyTargetMt: 110,
    todayExtractedMt: 0,
    isActive: true,
  },
  {
    id: "zone-khs-01",
    code: "KHS-PAN-03",
    region: "Kuhsan",
    nameEn: "Kuhsan Solar Brine Pan #3",
    nameFa: "حوضچه تبخیر آفتابی کهسان ۳",
    namePs: "د کهسان لمریز تبخیر حوض ۳",
    zoneType: "BRINE_PAN",
    gpsCoords: "34.6510 N, 61.1984 E",
    estimatedReservesMt: 165000,
    dailyTargetMt: 95,
    todayExtractedMt: 0,
    isActive: true,
  },
];

const BOOTSTRAP_WAREHOUSES: Warehouse[] = [
  {
    id: "wh-ghr-site",
    code: "WH-GHR-SITE",
    nameEn: "Ghoryan On-Site Stockpile",
    nameFa: "ذخیره‌گاه ساحوی غوریان",
    namePs: "د غوریان ساحوي زېرمه",
    locationType: "ON_SITE_STOCKPILE",
    capacityMt: 15000,
  },
  {
    id: "wh-hrt-depot",
    code: "WH-HRT-CITY",
    nameEn: "Herat Industrial Park Depot",
    nameFa: "گدام شهرک صنعتی هرات",
    namePs: "د هرات صنعتي ښارګوټي ګودام",
    locationType: "HERAT_CITY_DEPOT",
    capacityMt: 6500,
  },
  {
    id: "wh-isl-border",
    code: "WH-ISQ-STG",
    nameEn: "Islam Qala Border Staging",
    nameFa: "گدام مرزی اسلام‌قلعه",
    namePs: "د اسلام‌قلعه سرحدي تمځای",
    locationType: "BORDER_STAGING",
    capacityMt: 2500,
  },
];

function bootstrapState(): ErpServerState {
  return {
    usdToAfn: DEFAULT_USD_TO_AFN,
    zones: structuredClone(BOOTSTRAP_ZONES),
    fleetAssets: [],
    extractionLogs: [],
    weighbridgeTickets: [],
    auditLogs: [],
    weeklySeries: [],
    warehouses: structuredClone(BOOTSTRAP_WAREHOUSES),
    warehouseStock: [],
    inventoryTransfers: [],
    processingBatches: [],
    customers: [],
    contracts: [],
    invoices: [],
    financialLedger: [],
    mompRoyalties: [],
    payrollRecords: [],
    attendanceRecords: [],
    ppeIssuances: [],
    hseIncidents: [],
    mineExpenses: [],
    appSettings: { ...DEFAULT_APP_SETTINGS },
    translationCatalog: { en: {}, fa: {}, ps: {} },
    operators: [],
    glAccounts: [],
    journals: [],
    supplierBills: [],
    qcLabTests: [],
    exportShipments: [],
    consumables: [],
    governmentObligations: [],
  };
}

const STORE_PATH =
  process.env.ERP_STORE_PATH?.trim() || path.join(process.cwd(), "data", "erp-store.json");

function loadPersistedState(): ErpServerState {
  let state: ErpServerState;
  try {
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, "utf8")) as ErpServerState;
    if (!parsed || !Array.isArray(parsed.weighbridgeTickets) || !Array.isArray(parsed.zones)) {
      throw new Error(`${STORE_PATH} is not a valid ERP store snapshot.`);
    }
    state = parsed;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      // Never overwrite an unreadable snapshot with bootstrap data: that would
      // silently discard the operator's ledger. Fail loudly instead.
      throw new Error(
        `Cannot read the ERP store at ${STORE_PATH}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    state = bootstrapState();
  }
  if (!Array.isArray(state.mineExpenses)) state.mineExpenses = [];
  if (!state.appSettings) state.appSettings = { ...DEFAULT_APP_SETTINGS };
  if (!state.translationCatalog) state.translationCatalog = { en: {}, fa: {}, ps: {} };
  if (!Array.isArray(state.operators)) state.operators = [];
  for (const key of [
    "glAccounts",
    "journals",
    "supplierBills",
    "qcLabTests",
    "exportShipments",
    "consumables",
    "governmentObligations",
  ] as const) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  return state;
}

export function persistErpStore(sync = true) {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(erpStore));
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    // A failed write means the change exists only in memory and will vanish on
    // restart. Say so instead of pretending the save succeeded.
    console.error(
      `[erp-store] Could not persist the ERP snapshot to ${STORE_PATH}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
  if (sync) schedulePgPush(erpStore);
}

const globalForErp = globalThis as unknown as { erpStore?: ErpServerState };
export const erpStore: ErpServerState = globalForErp.erpStore ?? loadPersistedState();
globalForErp.erpStore = erpStore;

let hydration: Promise<void> | null = null;
let storeHydrated = false;
let nextHydrationAttemptAt = 0;

export function ensureStoreHydrated(): Promise<void> {
  if (storeHydrated || !getPgPool()) return Promise.resolve();
  if (hydration) return hydration;
  if (Date.now() < nextHydrationAttemptAt) return Promise.resolve();

  hydration = (async () => {
    try {
      const changed = await reconcileStore(erpStore);
      if (changed) persistErpStore(false);
      storeHydrated = true;
    } catch {
      nextHydrationAttemptAt = Date.now() + 5000;
    } finally {
      hydration = null;
    }
  })();
  return hydration;
}

function assertCan(actor: StoreActor, allowed: boolean, message: string) {
  if (!allowed) throw new Error(`RBAC: ${message}`);
}

function requireText(value: unknown, label: string): string {
  const text = String(value ?? "").trim();
  if (!text) throw new Error(`${label} is required.`);
  return text;
}

function requirePositive(value: unknown, label: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} must be greater than zero.`);
  return n;
}

/**
 * Recomputes each zone's "today" tonnage from the extraction log instead of
 * accumulating it forever. The previous increment never reset at midnight, so
 * the value pushed to Postgres drifted upward across days.
 */
function recomputeZoneDailyTotals(): void {
  const today = new Date().toISOString().slice(0, 10);
  const totals = new Map<string, number>();
  for (const log of erpStore.extractionLogs) {
    if (log.logDate !== today) continue;
    totals.set(log.zoneCode, (totals.get(log.zoneCode) ?? 0) + log.rawTonnageMt);
  }
  for (const zone of erpStore.zones) {
    zone.todayExtractedMt = Number((totals.get(zone.code) ?? 0).toFixed(2));
  }
}

async function nextTicketNumber(): Promise<string> {
  let max = 0;
  for (const ticket of erpStore.weighbridgeTickets) {
    const match = /^KNT-(\d{4})-(\d+)$/.exec(ticket.ticketNumber);
    if (match) max = Math.max(max, Number(match[2]));
  }
  max = Math.max(max, await maxTicketSequence());
  return `KNT-${new Date().getUTCFullYear()}-${String(max + 1).padStart(6, "0")}`;
}

/**
 * Derives the next document code from the highest code already issued, so
 * deleting a row can never hand the same code to a second document.
 */
function nextDocumentCode(prefix: string, existing: string[]): string {
  const year = new Date().getUTCFullYear();
  const pattern = new RegExp(`^${prefix}-(\\d{4})-(\\d+)$`);
  let max = 0;
  for (const code of existing) {
    const match = pattern.exec(code);
    if (match) max = Math.max(max, Number(match[2]));
  }
  return `${prefix}-${year}-${String(max + 1).padStart(4, "0")}`;
}

async function resolveTicketNumber(requested: string | undefined): Promise<string> {
  const serial = String(requested || "").trim();
  if (!serial) return nextTicketNumber();
  if (serial.length < 3 || serial.length > 32 || !/^[A-Za-z0-9][A-Za-z0-9./-]*$/.test(serial)) {
    throw new Error("Write the scale serial as it appears on the kanta slip.");
  }
  if (erpStore.weighbridgeTickets.some((ticket) => ticket.ticketNumber === serial)) {
    throw new Error("That scale serial is already on a ticket.");
  }
  const pool = getPgPool();
  if (pool) {
    const hit = await pool.query("SELECT 1 FROM weighbridge_tickets WHERE ticket_number = $1", [serial]);
    if (hit.rowCount) throw new Error("That scale serial is already on a ticket.");
  }
  return serial;
}

export async function addWeighbridgeTicketServer(
  input: Omit<
    WeighbridgeTicket,
    "id" | "ticketNumber" | "netWeightKg" | "qrPayloadHash" | "syncedAt" | "syncState"
  > & { ticketNumber?: string },
  actor: StoreActor
): Promise<WeighbridgeTicket> {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canCreateWeighbridge,
    "Role cannot issue weighbridge tickets."
  );
  const clientSyncId = requireText(input.clientSyncId, "clientSyncId");
  const existing = erpStore.weighbridgeTickets.find((t) => t.clientSyncId === clientSyncId);
  if (existing) return existing;

  const mirrored = await findMirroredTicket(clientSyncId);
  if (mirrored) {
    erpStore.weighbridgeTickets.unshift(mirrored);
    persistErpStore();
    return mirrored;
  }

  const grossWeightKg = requirePositive(input.grossWeightKg, "Gross weight");
  const tareWeightKg = requirePositive(input.tareWeightKg, "Tare weight");
  if (grossWeightKg <= tareWeightKg) {
    throw new Error("Gross weight must exceed Tare weight.");
  }

  const netWeightKg = grossWeightKg - tareWeightKg;
  const weighOutAt = input.weighOutAt || new Date().toISOString();
  const ticketNumber = await resolveTicketNumber(input.ticketNumber);
  const qrPayloadHash = generateQrHash({
    ticketNumber,
    truckPlate: requireText(input.truckPlate, "Truck plate"),
    netWeightKg,
    weighOutAt,
  });

  const ticket: WeighbridgeTicket = {
    ...input,
    clientSyncId,
    truckPlate: requireText(input.truckPlate, "Truck plate"),
    driverName: requireText(input.driverName, "Driver name"),
    driverTazkira: requireText(input.driverTazkira, "Driver Tazkira"),
    destinationDetail: input.destinationDetail || "",
    grossWeightKg,
    tareWeightKg,
    weighOutAt,
    offlineCreatedAt: input.offlineCreatedAt || weighOutAt,
    operatorName: actor.name,
    id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
    ticketNumber,
    netWeightKg,
    qrPayloadHash,
    syncedAt: new Date().toISOString(),
    syncState: "SYNCED",
  };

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
    weighOutAt: ticket.weighOutAt,
    offlineCreatedAt: ticket.offlineCreatedAt,
    zoneCode: ticket.zoneCode,
    operatorEmail: actor.email,
    counterpartyName: ticket.counterpartyName,
    paymentMethod: ticket.paymentMethod,
    hawalaRef: ticket.hawalaRef,
    unitPriceAfnPerMt: ticket.unitPriceAfnPerMt,
    lockedUsdToAfn: ticket.lockedUsdToAfn,
    status: "ACTIVE",
  });

  erpStore.weighbridgeTickets.unshift(ticket);
  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "weighbridge_tickets",
    recordRef: ticket.ticketNumber,
    action: "INSERT",
    summary: `Issued ${(netWeightKg / 1000).toFixed(2)} MT (${ticket.saltGrade}) for ${ticket.truckPlate}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return ticket;
}

export async function voidWeighbridgeTicketServer(
  ticketId: string,
  action: "REQUEST" | "APPROVE",
  reason: string,
  actor: StoreActor
): Promise<WeighbridgeTicket> {
  const ticket = erpStore.weighbridgeTickets.find((t) => t.id === ticketId);
  if (!ticket) throw new Error("Ticket not found");
  if (ticket.status === "VOIDED") throw new Error("Ticket is already voided.");

  if (action === "APPROVE") {
    assertCan(
      actor,
      ROLE_PERMISSIONS[actor.role].canApproveVoidTicket,
      "Supervisor role (Mine Owner or Site Ops Manager) required to approve voiding."
    );
    if (ticket.status !== "VOID_PENDING") {
      throw new Error("A void must be requested before a supervisor can approve it.");
    }
    const voidReason = reason || ticket.voidReason || "Supervisor approved void";
    await voidWeighbridgeTicketPg({
      ticketNumber: ticket.ticketNumber,
      status: "VOIDED",
      reason: voidReason,
      approverEmail: actor.email,
    });
    ticket.status = "VOIDED";
    ticket.voidReason = voidReason;
    ticket.voidApprovedBy = actor.name;
    erpStore.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      tableName: "weighbridge_tickets",
      recordRef: ticket.ticketNumber,
      action: "VOID_APPROVE",
      summary: `Void approved by ${actor.name}: ${ticket.voidReason}`,
      actorName: actor.name,
      actorRole: actor.role,
      createdAt: new Date().toISOString(),
    });
  } else {
    assertCan(
      actor,
      ROLE_PERMISSIONS[actor.role].canRequestVoidTicket,
      "Role cannot request a weighbridge void."
    );
    if (ticket.status !== "ACTIVE") {
      throw new Error("Only an active ticket can be submitted for void.");
    }
    const voidReason = requireText(reason, "Void reason");
    await voidWeighbridgeTicketPg({
      ticketNumber: ticket.ticketNumber,
      status: "VOID_PENDING",
      reason: voidReason,
    });
    ticket.status = "VOID_PENDING";
    ticket.voidReason = voidReason;
    erpStore.auditLogs.unshift({
      id: `aud-${crypto.randomUUID().slice(0, 8)}`,
      tableName: "weighbridge_tickets",
      recordRef: ticket.ticketNumber,
      action: "VOID_REQUEST",
      summary: `Void requested: ${voidReason}`,
      actorName: actor.name,
      actorRole: actor.role,
      createdAt: new Date().toISOString(),
    });
  }

  persistErpStore();
  return ticket;
}

export async function addExtractionLogServer(
  input: Omit<ExtractionLog, "id" | "syncedAt" | "syncState">,
  actor: StoreActor
): Promise<ExtractionLog> {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canCreateExtractionLog,
    "Role cannot record extraction logs."
  );
  const clientSyncId = requireText(input.clientSyncId, "clientSyncId");
  const existing = erpStore.extractionLogs.find((e) => e.clientSyncId === clientSyncId);
  if (existing) return existing;

  const zone = erpStore.zones.find(
    (z) => z.id === input.zoneId || z.code === input.zoneCode
  );
  if (!zone) throw new Error("Unknown mine zone.");
  const rawTonnageMt = requirePositive(input.rawTonnageMt, "Tonnage");
  const logDate = input.logDate || new Date().toISOString().slice(0, 10);
  const offlineCreatedAt = input.offlineCreatedAt || new Date().toISOString();

  const log: ExtractionLog = {
    ...input,
    clientSyncId,
    zoneId: zone.id,
    zoneCode: zone.code,
    rawTonnageMt,
    logDate,
    offlineCreatedAt,
    fuelUsedL: Number(input.fuelUsedL) || 0,
    engineHoursDelta: Number(input.engineHoursDelta) || 0,
    moisturePct: Number(input.moisturePct) || 0,
    id: `ext-${crypto.randomUUID().slice(0, 8)}`,
    syncedAt: new Date().toISOString(),
    syncState: "SYNCED",
  };

  await persistExtractionLogPg({
    clientSyncId: log.clientSyncId,
    zoneCode: log.zoneCode,
    shiftCode: log.shiftCode,
    logDate: log.logDate,
    method: log.method,
    rawTonnageMt: log.rawTonnageMt,
    crewLeadName: requireText(log.crewLeadName, "Crew lead"),
    fuelUsedL: log.fuelUsedL,
    engineHoursDelta: log.engineHoursDelta,
    moisturePct: log.moisturePct,
    offlineCreatedAt: log.offlineCreatedAt,
    operatorEmail: actor.email,
  });

  erpStore.extractionLogs.unshift(log);
  recomputeZoneDailyTotals();
  const asset = erpStore.fleetAssets.find((a) => a.assetCode === log.equipmentCode);
  if (asset && log.engineHoursDelta > 0) {
    asset.engineHours = Number((asset.engineHours + log.engineHoursDelta).toFixed(1));
    if (asset.engineHours >= asset.nextServiceHours && asset.status === "OPERATIONAL") {
      asset.status = "SERVICE_DUE";
    }
  }

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "extraction_logs",
    recordRef: log.zoneCode,
    action: "INSERT",
    summary: `Logged ${log.rawTonnageMt} MT (${log.method}) by ${log.crewLeadName}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return log;
}

export function addProcessingBatchServer(
  input: Omit<ProcessingBatch, "id" | "batchCode" | "shrinkageMt" | "processedAt">,
  actor: StoreActor
): ProcessingBatch {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageProcessing,
    "Role cannot record processing batches."
  );
  const intakeTonnageMt = requirePositive(input.intakeTonnageMt, "Intake tonnage");
  const outputTonnageMt = requirePositive(input.outputTonnageMt, "Output tonnage");
  if (outputTonnageMt > intakeTonnageMt) {
    throw new Error("Output tonnage cannot exceed raw intake tonnage.");
  }
  const warehouse = erpStore.warehouses.find(
    (w) => w.id === input.warehouseId || w.code === input.warehouseCode
  );
  if (!warehouse) throw new Error("Unknown warehouse.");

  const shrinkageMt = Number((intakeTonnageMt - outputTonnageMt).toFixed(2));
  const rawStock = erpStore.warehouseStock.find(
    (s) => s.warehouseId === warehouse.id && s.saltGrade === "INDUSTRIAL_RAW_ROCK"
  );
  if (!rawStock || rawStock.quantityMt < intakeTonnageMt) {
    throw new Error(
      `Not enough INDUSTRIAL_RAW_ROCK at ${warehouse.code} to feed ${intakeTonnageMt} MT (available ${rawStock?.quantityMt ?? 0} MT).`
    );
  }
  const batch: ProcessingBatch = {
    ...input,
    intakeTonnageMt,
    outputTonnageMt,
    warehouseId: warehouse.id,
    warehouseCode: warehouse.code,
    supervisorName: actor.name,
    id: `proc-${crypto.randomUUID().slice(0, 8)}`,
    batchCode: nextDocumentCode(
      "PRC",
      erpStore.processingBatches.map((item) => item.batchCode)
    ),
    shrinkageMt,
    processedAt: new Date().toISOString(),
  };

  // A batch consumes raw rock and yields graded salt: both sides of the ledger
  // must move, otherwise processing silently inflates total stock.
  rawStock.quantityMt = Number((rawStock.quantityMt - intakeTonnageMt).toFixed(2));
  const existingStock = erpStore.warehouseStock.find(
    (s) => s.warehouseId === batch.warehouseId && s.saltGrade === batch.saltGrade
  );
  if (existingStock) {
    existingStock.quantityMt = Number(
      (existingStock.quantityMt + batch.outputTonnageMt).toFixed(2)
    );
  } else {
    erpStore.warehouseStock.push({
      warehouseId: batch.warehouseId,
      warehouseCode: batch.warehouseCode,
      saltGrade: batch.saltGrade,
      quantityMt: batch.outputTonnageMt,
    });
  }
  erpStore.processingBatches.unshift(batch);

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "processing_batches",
    recordRef: batch.batchCode,
    action: "INSERT",
    summary: `Processed ${batch.outputTonnageMt} MT (${batch.saltGrade}, ${batch.iodinePpm} ppm I2) into ${batch.warehouseCode}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return batch;
}

export async function addFinancialEntryServer(
  input: Omit<FinancialEntry, "id" | "amountAfnEquiv" | "recordedAt">,
  actor: StoreActor
): Promise<FinancialEntry> {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can post financial entries."
  );
  const amount = requirePositive(input.amount, "Amount");
  const lockedUsdToAfn = requirePositive(input.lockedUsdToAfn, "Locked FX rate");
  const amountAfnEquiv =
    input.currency === "USD" ? Number((amount * lockedUsdToAfn).toFixed(2)) : amount;

  const entry: FinancialEntry = {
    ...input,
    amount,
    lockedUsdToAfn,
    counterparty: requireText(input.counterparty, "Counterparty"),
    recordedBy: actor.name,
    clientSyncId: crypto.randomUUID(),
    id: `fin-${crypto.randomUUID().slice(0, 8)}`,
    amountAfnEquiv,
    recordedAt: new Date().toISOString(),
  };
  await persistFinancialEntryPg(entry, actor.email);
  erpStore.financialLedger.unshift(entry);

  if (entry.entryType === "RECEIVABLE_PAYMENT") {
    const cust = erpStore.customers.find(
      (c) => c.companyName.toLowerCase() === entry.counterparty.toLowerCase()
    );
    if (cust) {
      cust.outstandingAfn = Math.max(0, cust.outstandingAfn - amountAfnEquiv);
    }
  }

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "financial_ledger",
    recordRef: entry.hawalaCode || entry.bankRef || entry.id.toUpperCase(),
    action: "INSERT",
    summary: `${entry.entryType}: ${entry.amount} ${entry.currency} via ${entry.method} (${entry.counterparty})`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return entry;
}

export function updateRoyaltyStatusServer(
  royaltyId: string,
  status: "FILED" | "PAID",
  actor: StoreActor
): MompRoyaltyAssessment {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can update MoMP royalty status."
  );
  const item = erpStore.mompRoyalties.find((r) => r.id === royaltyId);
  if (!item) throw new Error("Royalty assessment not found");
  if (item.status === "PAID") throw new Error("A paid royalty assessment cannot be changed.");
  if (item.status === "FILED" && status !== "PAID") {
    throw new Error("A filed royalty assessment can only be marked paid.");
  }
  item.status = status;

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "financial_ledger",
    recordRef: item.customsBorderRef,
    action: "STATUS_UPDATE",
    summary: `MoMP Royalty (${item.periodLabel}) marked ${status}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return item;
}

export function addHseIncidentServer(
  input: Omit<HseIncident, "id" | "reportedAt">,
  actor: StoreActor
): HseIncident {
  assertCan(actor, ROLE_PERMISSIONS[actor.role].canLogHse, "Role cannot log HSE incidents.");
  const incident: HseIncident = {
    ...input,
    description: requireText(input.description, "Incident description"),
    reportedBy: actor.name,
    id: `hse-${crypto.randomUUID().slice(0, 8)}`,
    reportedAt: new Date().toISOString(),
  };
  erpStore.hseIncidents.unshift(incident);

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "hse_incidents",
    recordRef: incident.zoneCode,
    action: "INSERT",
    summary: `HSE ${incident.severity} ${incident.incidentType}: ${incident.description.slice(0, 60)}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return incident;
}

export function logFleetMaintenanceServer(
  assetId: string,
  action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN",
  downtimeDeltaHrs: number,
  note: string,
  actor: StoreActor
): FleetAsset {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canCreateExtractionLog,
    "Only Mine Owner or Site Ops Manager can update fleet maintenance."
  );
  const asset = erpStore.fleetAssets.find((a) => a.id === assetId);
  if (!asset) throw new Error("Fleet asset not found");

  if (action === "COMPLETE_SERVICE") {
    asset.status = "OPERATIONAL";
    asset.lastServiceDate = new Date().toISOString().slice(0, 10);
    asset.nextServiceHours = Math.round(asset.engineHours + 500);
    asset.lastNote = note || "Preventive 500-hr service completed.";
  } else {
    asset.status = "MAINTENANCE";
    asset.downtimeHoursMonth = Number(
      (asset.downtimeHoursMonth + Math.max(0, downtimeDeltaHrs)).toFixed(1)
    );
    asset.lastNote = note || "Breakdown logged for workshop repair.";
  }

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "fleet_maintenance",
    recordRef: asset.assetCode,
    action: "STATUS_UPDATE",
    summary: `${action} on ${asset.assetCode}: ${asset.lastNote}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return asset;
}

export function addInventoryTransferServer(
  input: Omit<InventoryTransfer, "id" | "transferCode" | "createdAt">,
  actor: StoreActor
): InventoryTransfer {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageInventory,
    "Role cannot record warehouse transfers or shrinkage."
  );
  const quantityMt = requirePositive(input.quantityMt, "Quantity");
  const fromStock = erpStore.warehouseStock.find(
    (s) =>
      s.warehouseCode === input.fromWarehouseCode &&
      s.saltGrade === input.saltGrade
  );
  if (!fromStock || fromStock.quantityMt < quantityMt) {
    throw new Error("Insufficient stock of that grade in the source warehouse.");
  }
  fromStock.quantityMt = Number((fromStock.quantityMt - quantityMt).toFixed(2));

  if (input.type === "TRANSFER") {
    if (!input.toWarehouseCode) throw new Error("A transfer needs a destination warehouse.");
    const destWh = erpStore.warehouses.find(
      (w) => w.code === input.toWarehouseCode
    );
    const toStock = erpStore.warehouseStock.find(
      (s) =>
        s.warehouseCode === input.toWarehouseCode &&
        s.saltGrade === input.saltGrade
    );
    if (toStock) {
      toStock.quantityMt = Number((toStock.quantityMt + quantityMt).toFixed(2));
    } else if (destWh) {
      erpStore.warehouseStock.push({
        warehouseId: destWh.id,
        warehouseCode: destWh.code,
        saltGrade: input.saltGrade,
        quantityMt,
      });
    } else {
      fromStock.quantityMt = Number((fromStock.quantityMt + quantityMt).toFixed(2));
      throw new Error("Destination warehouse was not found.");
    }
  }

  const prefix = input.type === "TRANSFER" ? "TRF" : "ADJ";
  const record: InventoryTransfer = {
    ...input,
    quantityMt,
    recordedBy: actor.name,
    id: `trf-${crypto.randomUUID().slice(0, 8)}`,
    transferCode: nextDocumentCode(
      prefix,
      erpStore.inventoryTransfers.map((item) => item.transferCode)
    ),
    createdAt: new Date().toISOString(),
  };
  erpStore.inventoryTransfers.unshift(record);

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "inventory_transfers",
    recordRef: record.transferCode,
    action: "TRANSFER",
    summary:
      input.type === "TRANSFER"
        ? `Transferred ${quantityMt} MT (${input.saltGrade}) ${input.fromWarehouseCode} -> ${input.toWarehouseCode}`
        : `Shrinkage adjustment -${quantityMt} MT (${input.saltGrade}) at ${input.fromWarehouseCode}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return record;
}

export function addContractServer(
  input: Omit<TonnageContract, "id" | "contractCode" | "deliveredMt" | "status">,
  actor: StoreActor
): TonnageContract {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can create contracts."
  );
  const contract: TonnageContract = {
    ...input,
    id: `ctr-${crypto.randomUUID().slice(0, 8)}`,
    contractCode: nextDocumentCode(
      "CTR",
      erpStore.contracts.map((item) => item.contractCode)
    ),
    deliveredMt: 0,
    status: "ACTIVE",
  };
  erpStore.contracts.unshift(contract);
  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "contracts_invoices",
    recordRef: contract.contractCode,
    action: "INSERT",
    summary: `Signed ${contract.contractedMt} MT contract with ${contract.customerName}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return contract;
}

export function recordInvoicePaymentServer(
  invoiceId: string,
  paymentAfn: number,
  actor: StoreActor
): InvoiceRecord {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can record invoice payments."
  );
  const inv = erpStore.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new Error("Invoice not found");
  const payment = requirePositive(paymentAfn, "Payment");
  inv.paidAfn = Math.min(inv.totalAfn, inv.paidAfn + payment);
  inv.status = inv.paidAfn >= inv.totalAfn ? "PAID" : "PARTIAL";

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "contracts_invoices",
    recordRef: inv.invoiceNumber,
    action: "STATUS_UPDATE",
    summary: `Recorded ${payment} AFN payment on ${inv.invoiceNumber} -> ${inv.status}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return inv;
}

export function addAttendanceServer(
  input: Omit<AttendanceRecord, "id" | "syncState">,
  actor: StoreActor
): AttendanceRecord {
  const perms = ROLE_PERMISSIONS[actor.role];
  assertCan(
    actor,
    perms.canLogHse || perms.canManagePayroll || perms.canCreateExtractionLog,
    "Role cannot record attendance."
  );
  const existing = erpStore.attendanceRecords.find(
    (a) => a.clientSyncId === input.clientSyncId
  );
  if (existing) return existing;

  const rec: AttendanceRecord = {
    ...input,
    id: `att-${crypto.randomUUID().slice(0, 8)}`,
    syncState: "SYNCED",
  };
  erpStore.attendanceRecords.unshift(rec);
  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "attendance",
    recordRef: rec.employeeCode,
    action: "INSERT",
    summary: `${rec.fullName} checked in (${rec.method}) — ${rec.status}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore();
  return rec;
}

export function addPpeIssuanceServer(
  input: Omit<PpeIssuance, "id">,
  actor: StoreActor
): PpeIssuance {
  assertCan(actor, ROLE_PERMISSIONS[actor.role].canLogHse, "Role cannot issue PPE records.");
  const rec: PpeIssuance = {
    ...input,
    inspector: actor.name,
    id: `ppe-${crypto.randomUUID().slice(0, 8)}`,
  };
  erpStore.ppeIssuances.unshift(rec);
  persistErpStore();
  return rec;
}

export function setExchangeRateServer(rate: number, actor: StoreActor): number {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can lock the FX rate."
  );
  const locked = requirePositive(rate, "FX rate");
  erpStore.usdToAfn = locked;
  persistErpStore();
  return locked;
}


