import crypto from "crypto";
import fs from "fs";
import path from "path";
import { StoreActor } from "@/lib/actor";
import { getSecret } from "@/lib/auth";
import {
  findMirroredTicket,
  findMirroredExtraction,
  maxTicketSequence,
  persistExtractionLogPg,
  persistFinancialEntryPg,
  persistAttendancePg,
  persistHseIncidentPg,
  getPgPool,
  persistWeighbridgeTicketPg,
  voidWeighbridgeTicketPg,
  withPgTransaction,
  type PgExecutor,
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

const initialState: ErpServerState = {
  usdToAfn: DEFAULT_USD_TO_AFN,
  zones: [
    {
      id: "zone-ghr-01",
      code: "GHR-PIT-01",
      region: "Ghoryan",
      nameEn: "Ghoryan North Rock Pit",
      nameFa: "گودال سنگ نمک شمال غوریان",
      namePs: "د غوریان شمالي ډبرین کنده",
      zoneType: "PIT",
      gpsCoords: "34.3421° N, 61.4912° E",
      estimatedReservesMt: 420000,
      dailyTargetMt: 180,
      todayExtractedMt: 148.5,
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
      gpsCoords: "34.3389° N, 61.4875° E",
      estimatedReservesMt: 285000,
      dailyTargetMt: 110,
      todayExtractedMt: 94.0,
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
      gpsCoords: "34.6510° N, 61.1984° E",
      estimatedReservesMt: 165000,
      dailyTargetMt: 95,
      todayExtractedMt: 82.4,
      isActive: true,
    },
  ],
  extractionLogs: [
    {
      id: "ext-101",
      clientSyncId: "c1010000-0000-4000-8000-000000000101",
      zoneId: "zone-ghr-01",
      zoneCode: "GHR-PIT-01",
      shiftCode: "SHIFT_A_DAY",
      logDate: "2026-11-18",
      method: "ROCK_BLASTING_CUTTING",
      rawTonnageMt: 148.5,
      crewLeadName: "Eng.Ahmadullah Noori",
      equipmentCode: "EXC-CAT336-02",
      fuelUsedL: 310,
      engineHoursDelta: 7.5,
      moisturePct: 2.1,
      notes: "High-purity white rock seam reached at 18m bench.",
      offlineCreatedAt: "2026-11-18T06:30:00Z",
      syncedAt: "2026-11-18T06:32:10Z",
      syncState: "SYNCED",
    },
    {
      id: "ext-102",
      clientSyncId: "c1010000-0000-4000-8000-000000000102",
      zoneId: "zone-ghr-02",
      zoneCode: "GHR-TUN-02",
      shiftCode: "SHIFT_A_DAY",
      logDate: "2026-11-18",
      method: "ROCK_BLASTING_CUTTING",
      rawTonnageMt: 94.0,
      crewLeadName: "Zabihullah Karimi",
      equipmentCode: "LDR-KOM950-01",
      fuelUsedL: 220,
      engineHoursDelta: 6.8,
      moisturePct: 1.8,
      notes: "Ventilation dust check passed (PM10 within limit).",
      offlineCreatedAt: "2026-11-18T07:15:00Z",
      syncedAt: "2026-11-18T07:15:05Z",
      syncState: "SYNCED",
    },
    {
      id: "ext-103",
      clientSyncId: "c1010000-0000-4000-8000-000000000103",
      zoneId: "zone-khs-01",
      zoneCode: "KHS-PAN-03",
      shiftCode: "SHIFT_A_DAY",
      logDate: "2026-11-18",
      method: "SOLAR_EVAPORATION",
      rawTonnageMt: 82.4,
      crewLeadName: "Haji Gulabuddin",
      equipmentCode: "TRK-HINO-05",
      fuelUsedL: 145,
      engineHoursDelta: 5.5,
      moisturePct: 4.6,
      notes: "Harvested crust from east brine crystallizer.",
      offlineCreatedAt: "2026-11-18T08:05:00Z",
      syncedAt: "2026-11-18T08:12:00Z",
      syncState: "SYNCED",
    },
  ],
  weighbridgeTickets: [
    {
      id: "tkt-201",
      clientSyncId: "d2010000-0000-4000-8000-000000000201",
      ticketNumber: "KNT-2026-001842",
      direction: "OUTBOUND_DISPATCH",
      status: "ACTIVE",
      truckPlate: "HRT-48291",
      driverName: "Mohammad Naser",
      driverTazkira: "1398-0402-88412",
      counterpartyName: "Khorasan Food Industries (Mashhad)",
      paymentMethod: "HAWALA",
      hawalaRef: "Saraf Aria-Herat #HW-9921",
      zoneCode: "GHR-PIT-01",
      saltGrade: "REFINED_IODIZED_25KG",
      destinationType: "ISLAM_QALA_EXPORT",
      destinationDetail: "Islam Qala Customs Gate -> Mashhad",
      grossWeightKg: 38450,
      tareWeightKg: 13450,
      netWeightKg: 25000,
      unitPriceAfnPerMt: 6800,
      lockedUsdToAfn: 71.5,
      scaleDeviceId: "KANTA-GHR-01",
      qrPayloadHash: "8F2A91C4B0E3D7721940A12C",
      weighOutAt: "2026-11-18T07:45:00Z",
      operatorName: "Fardin Ahmadi",
      offlineCreatedAt: "2026-11-18T07:45:00Z",
      syncedAt: "2026-11-18T07:45:12Z",
      syncState: "SYNCED",
    },
    {
      id: "tkt-202",
      clientSyncId: "d2010000-0000-4000-8000-000000000202",
      ticketNumber: "KNT-2026-001843",
      direction: "OUTBOUND_DISPATCH",
      status: "ACTIVE",
      truckPlate: "HRT-19044",
      driverName: "Abdul Qadir",
      driverTazkira: "1400-0119-44210",
      counterpartyName: "Herat Central Salt Wholesalers",
      paymentMethod: "CASH",
      zoneCode: "GHR-TUN-02",
      saltGrade: "INDUSTRIAL_RAW_ROCK",
      destinationType: "HERAT_LOCAL",
      destinationDetail: "Herat Industrial Park Phase 2",
      grossWeightKg: 42100,
      tareWeightKg: 14100,
      netWeightKg: 28000,
      unitPriceAfnPerMt: 3200,
      lockedUsdToAfn: 71.5,
      scaleDeviceId: "KANTA-GHR-01",
      qrPayloadHash: "4C7E19D8A2F05B3188C2E019",
      weighOutAt: "2026-11-18T08:20:00Z",
      operatorName: "Fardin Ahmadi",
      offlineCreatedAt: "2026-11-18T08:20:00Z",
      syncedAt: "2026-11-18T08:20:08Z",
      syncState: "SYNCED",
    },
    {
      id: "tkt-203",
      clientSyncId: "d2010000-0000-4000-8000-000000000203",
      ticketNumber: "KNT-2026-001844",
      direction: "OUTBOUND_DISPATCH",
      status: "VOID_PENDING",
      truckPlate: "KBL-77310",
      driverName: "Shir Agha",
      driverTazkira: "1395-0881-12093",
      counterpartyName: "Mazar Livestock Co-op",
      paymentMethod: "BANK_TRANSFER",
      zoneCode: "KHS-PAN-03",
      saltGrade: "LIVESTOCK_SALT_BLOCK",
      destinationType: "TORGHUNDI_EXPORT",
      destinationDetail: "Torghundi Rail/Road Staging",
      grossWeightKg: 31200,
      tareWeightKg: 11200,
      netWeightKg: 20000,
      unitPriceAfnPerMt: 5400,
      lockedUsdToAfn: 71.5,
      scaleDeviceId: "KANTA-KHS-02",
      qrPayloadHash: "9A11D3F7E4C802B516D9F304",
      weighOutAt: "2026-11-18T08:50:00Z",
      operatorName: "Fardin Ahmadi",
      voidReason: "Truck axle hydraulic fault at gate; cargo transferred to HRT-55102.",
      offlineCreatedAt: "2026-11-18T08:50:00Z",
      syncedAt: "2026-11-18T08:50:15Z",
      syncState: "SYNCED",
    },
  ],
  auditLogs: [
    {
      id: "aud-01",
      tableName: "weighbridge_tickets",
      recordRef: "KNT-2026-001842",
      action: "INSERT",
      summary: "Issued 25.00 MT Refined Iodized (Islam Qala Export) — QR 8F2A91C4...",
      actorName: "Fardin Ahmadi",
      actorRole: "WEIGHBRIDGE_CLERK",
      createdAt: "2026-11-18T07:45:12Z",
    },
    {
      id: "aud-02",
      tableName: "weighbridge_tickets",
      recordRef: "KNT-2026-001844",
      action: "VOID_REQUEST",
      summary: "Clerk requested void: Truck axle hydraulic fault at gate.",
      actorName: "Fardin Ahmadi",
      actorRole: "WEIGHBRIDGE_CLERK",
      createdAt: "2026-11-18T08:54:00Z",
    },
  ],
  weeklySeries: [
    { day: "Sat", extractedMt: 295, processedMt: 240, dispatchedMt: 215 },
    { day: "Sun", extractedMt: 318, processedMt: 265, dispatchedMt: 248 },
    { day: "Mon", extractedMt: 340, processedMt: 280, dispatchedMt: 270 },
    { day: "Tue", extractedMt: 310, processedMt: 275, dispatchedMt: 260 },
    { day: "Wed", extractedMt: 355, processedMt: 298, dispatchedMt: 285 },
    { day: "Thu", extractedMt: 332, processedMt: 290, dispatchedMt: 274 },
    { day: "Fri", extractedMt: 324.9, processedMt: 282, dispatchedMt: 268 },
  ],
  warehouses: [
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
  ],
  warehouseStock: [
    {
      warehouseId: "wh-ghr-site",
      warehouseCode: "WH-GHR-SITE",
      saltGrade: "INDUSTRIAL_RAW_ROCK",
      quantityMt: 4820.5,
    },
    {
      warehouseId: "wh-ghr-site",
      warehouseCode: "WH-GHR-SITE",
      saltGrade: "REFINED_IODIZED_25KG",
      quantityMt: 612.0,
    },
    {
      warehouseId: "wh-hrt-depot",
      warehouseCode: "WH-HRT-CITY",
      saltGrade: "REFINED_IODIZED_25KG",
      quantityMt: 440.0,
    },
    {
      warehouseId: "wh-hrt-depot",
      warehouseCode: "WH-HRT-CITY",
      saltGrade: "REFINED_IODIZED_1KG",
      quantityMt: 118.5,
    },
    {
      warehouseId: "wh-isl-border",
      warehouseCode: "WH-ISQ-STG",
      saltGrade: "LIVESTOCK_SALT_BLOCK",
      quantityMt: 290.0,
    },
  ],
  processingBatches: [
    {
      id: "proc-01",
      batchCode: "PRC-2026-0412",
      intakeTonnageMt: 120.0,
      outputTonnageMt: 105.6,
      shrinkageMt: 14.4,
      saltGrade: "REFINED_IODIZED_25KG",
      iodinePpm: 42.5,
      moistureAfterPct: 0.45,
      warehouseId: "wh-hrt-depot",
      warehouseCode: "WH-HRT-CITY",
      supervisorName: "Eng. Jawid Sadat",
      processedAt: "2026-11-18T06:00:00Z",
    },
    {
      id: "proc-02",
      batchCode: "PRC-2026-0413",
      intakeTonnageMt: 85.0,
      outputTonnageMt: 78.2,
      shrinkageMt: 6.8,
      saltGrade: "LIVESTOCK_SALT_BLOCK",
      iodinePpm: 0,
      moistureAfterPct: 1.1,
      warehouseId: "wh-isl-border",
      warehouseCode: "WH-ISQ-STG",
      supervisorName: "Eng. Jawid Sadat",
      processedAt: "2026-11-18T08:10:00Z",
    },
  ],
  customers: [
    {
      id: "cust-01",
      code: "CUS-EXP-001",
      companyName: "Khorasan Food Industries (Mashhad)",
      customerType: "EXPORT_BUYER",
      phone: "+93 799 214 880",
      creditLimitAfn: 2500000,
      outstandingAfn: 480000,
      preferredCurrency: "USD",
    },
    {
      id: "cust-02",
      code: "CUS-HRT-014",
      companyName: "Herat Central Salt Wholesalers",
      customerType: "WHOLESALER",
      phone: "+93 700 412 091",
      creditLimitAfn: 1200000,
      outstandingAfn: 195000,
      preferredCurrency: "AFN",
    },
    {
      id: "cust-03",
      code: "CUS-GOV-003",
      companyName: "Western Provinces Municipal De-Icing Tender",
      customerType: "GOV_TENDER",
      phone: "+93 798 110 340",
      creditLimitAfn: 4000000,
      outstandingAfn: 920000,
      preferredCurrency: "AFN",
    },
  ],
  financialLedger: [
    {
      id: "fin-01",
      clientSyncId: "a1000000-0000-4000-8000-000000000011",
      entryType: "RECEIVABLE_PAYMENT",
      counterparty: "Khorasan Food Industries (Mashhad)",
      currency: "USD",
      amount: 4500,
      lockedUsdToAfn: 71.5,
      amountAfnEquiv: 321750,
      method: "HAWALA",
      hawalaSarafName: "Saraf Aria (Herat Chowk Gulha)",
      hawalaCode: "HW-9921-KHR",
      recordedBy: "Finance Officer",
      recordedAt: "2026-11-18T08:00:00Z",
    },
    {
      id: "fin-02",
      clientSyncId: "a1000000-0000-4000-8000-000000000012",
      entryType: "SUPPLIER_BILL",
      counterparty: "Herat Industrial Fuel & Diesel Co.",
      currency: "AFN",
      amount: 145000,
      lockedUsdToAfn: 71.5,
      amountAfnEquiv: 145000,
      method: "BANK_TRANSFER",
      bankRef: "AIB-TXN-884120",
      recordedBy: "Finance Officer",
      recordedAt: "2026-11-18T08:30:00Z",
    },
  ],
  mompRoyalties: [
    {
      id: "momp-01",
      periodLabel: "2026-11 (Current Cycle)",
      extractedMt: 2274.9,
      exportedMt: 640.0,
      royaltyRateAfnPerMt: 350,
      totalRoyaltyAfn: 796215,
      customsBorderRef: "ISQ-CUS-2026-4410",
      status: "PENDING",
    },
    {
      id: "momp-02",
      periodLabel: "2026-10 (Closed Cycle)",
      extractedMt: 8920.0,
      exportedMt: 2150.0,
      royaltyRateAfnPerMt: 350,
      totalRoyaltyAfn: 3122000,
      customsBorderRef: "ISQ-CUS-2026-3982",
      status: "PAID",
    },
  ],
  payrollRecords: [
    {
      id: "emp-01",
      employeeCode: "EMP-GHR-011",
      fullName: "Eng. Ahmadullah Noori",
      tazkiraNo: "1391-0512-33104",
      roleTitle: "Pit Shift Supervisor",
      daysWorked: 26,
      dailyWageAfn: 950,
      tonBonusAfn: 6400,
      overtimeAfn: 1800,
      advancesDeductionAfn: 2000,
      netPayableAfn: 30900,
    },
    {
      id: "emp-02",
      employeeCode: "EMP-GHR-024",
      fullName: "Zabihullah Karimi",
      tazkiraNo: "1396-0901-77215",
      roleTitle: "CAT 336 Excavator Operator",
      daysWorked: 26,
      dailyWageAfn: 850,
      tonBonusAfn: 4200,
      overtimeAfn: 1500,
      advancesDeductionAfn: 0,
      netPayableAfn: 27800,
    },
    {
      id: "emp-03",
      employeeCode: "EMP-KHS-008",
      fullName: "Haji Gulabuddin",
      tazkiraNo: "1388-0218-19044",
      roleTitle: "Solar Brine Pan Lead",
      daysWorked: 25,
      dailyWageAfn: 700,
      tonBonusAfn: 3100,
      overtimeAfn: 900,
      advancesDeductionAfn: 1500,
      netPayableAfn: 20000,
    },
    {
      id: "emp-04",
      employeeCode: "EMP-KNT-002",
      fullName: "Fardin Ahmadi",
      tazkiraNo: "1399-1104-60122",
      roleTitle: "Weighbridge (Kanta) Clerk",
      daysWorked: 26,
      dailyWageAfn: 680,
      tonBonusAfn: 0,
      overtimeAfn: 1200,
      advancesDeductionAfn: 1000,
      netPayableAfn: 17880,
    },
  ],
  hseIncidents: [
    {
      id: "hse-01",
      clientSyncId: "b2010000-0000-4000-8000-000000000301",
      zoneCode: "GHR-TUN-02",
      incidentType: "DUST_EXCEEDANCE",
      severity: "LOW",
      description: "Routine PM10 check after blasting; misting fans activated for 20 mins.",
      ppeCompliant: true,
      reportedBy: "HSE & Compliance",
      reportedAt: "2026-11-18T07:20:00Z",
    },
    {
      id: "hse-02",
      clientSyncId: "b2010000-0000-4000-8000-000000000302",
      zoneCode: "GHR-PIT-01",
      incidentType: "NEAR_MISS",
      severity: "MEDIUM",
      description: "Dump truck reversing alarm replaced immediately during Shift A inspection.",
      ppeCompliant: true,
      reportedBy: "HSE & Compliance",
      reportedAt: "2026-11-18T08:40:00Z",
    },
  ],
  fleetAssets: [
    {
      id: "flt-01",
      assetCode: "EXC-CAT336-02",
      name: "CAT 336D Hydraulic Excavator",
      category: "EXCAVATOR",
      engineHours: 4892.5,
      nextServiceHours: 5000,
      status: "OPERATIONAL",
      lastServiceDate: "2026-10-22",
      downtimeHoursMonth: 2.0,
    },
    {
      id: "flt-02",
      assetCode: "LDR-KOM950-01",
      name: "Komatsu WA470 Wheel Loader",
      category: "LOADER",
      engineHours: 3510.0,
      nextServiceHours: 3500,
      status: "SERVICE_DUE",
      lastServiceDate: "2026-09-14",
      downtimeHoursMonth: 6.5,
      lastNote: "500-hr hydraulic filter service overdue by 10 hrs.",
    },
    {
      id: "flt-03",
      assetCode: "CRUSH-METSO-01",
      name: "Metso Primary Jaw Crusher",
      category: "CRUSHER",
      engineHours: 6120.0,
      nextServiceHours: 6500,
      status: "OPERATIONAL",
      lastServiceDate: "2026-11-01",
      downtimeHoursMonth: 1.5,
    },
    {
      id: "flt-04",
      assetCode: "TRK-HINO-05",
      name: "Hino 700 25-Ton Dump Truck",
      category: "DUMP_TRUCK",
      engineHours: 2940.0,
      nextServiceHours: 3000,
      status: "MAINTENANCE",
      lastServiceDate: "2026-10-28",
      downtimeHoursMonth: 11.0,
      lastNote: "Rear leaf spring replacement in Ghoryan workshop.",
    },
  ],
  inventoryTransfers: [
    {
      id: "trf-01",
      transferCode: "TRF-2026-0192",
      type: "TRANSFER",
      fromWarehouseCode: "WH-GHR-SITE",
      toWarehouseCode: "WH-HRT-CITY",
      saltGrade: "REFINED_IODIZED_25KG",
      quantityMt: 65.0,
      reason: "Replenish Herat Industrial Park distribution stock",
      recordedBy: "Warehouse Officer",
      createdAt: "2026-11-18T07:10:00Z",
    },
    {
      id: "trf-02",
      transferCode: "ADJ-2026-0044",
      type: "SHRINKAGE_ADJUSTMENT",
      fromWarehouseCode: "WH-GHR-SITE",
      saltGrade: "INDUSTRIAL_RAW_ROCK",
      quantityMt: 8.5,
      reason: "Seasonal moisture loss audit on outdoor stockpile",
      recordedBy: "Warehouse Officer",
      createdAt: "2026-11-18T08:00:00Z",
    },
  ],
  contracts: [
    {
      id: "ctr-01",
      contractCode: "CTR-EXP-2026-01",
      customerName: "Khorasan Food Industries (Mashhad)",
      saltGrade: "REFINED_IODIZED_25KG",
      contractedMt: 1500,
      deliveredMt: 640,
      tierPriceAfnPerMt: 6800,
      currency: "USD",
      validUntil: "2027-03-31",
      status: "ACTIVE",
    },
    {
      id: "ctr-02",
      contractCode: "CTR-GOV-2026-04",
      customerName: "Western Provinces Municipal De-Icing Tender",
      saltGrade: "DEICING_CHEMICAL",
      contractedMt: 2000,
      deliveredMt: 820,
      tierPriceAfnPerMt: 3600,
      currency: "AFN",
      validUntil: "2027-02-28",
      status: "ACTIVE",
    },
  ],
  invoices: [
    {
      id: "inv-01",
      invoiceNumber: "INV-2026-0881",
      ticketNumber: "KNT-2026-001842",
      customerName: "Khorasan Food Industries (Mashhad)",
      quantityMt: 25.0,
      totalAfn: 170000,
      paidAfn: 120000,
      lockedUsdToAfn: 71.5,
      status: "PARTIAL",
      issuedAt: "2026-11-18T07:50:00Z",
    },
    {
      id: "inv-02",
      invoiceNumber: "INV-2026-0882",
      ticketNumber: "KNT-2026-001843",
      customerName: "Herat Central Salt Wholesalers",
      quantityMt: 28.0,
      totalAfn: 89600,
      paidAfn: 89600,
      lockedUsdToAfn: 71.5,
      status: "PAID",
      issuedAt: "2026-11-18T08:25:00Z",
    },
  ],
  attendanceRecords: [
    {
      id: "att-01",
      clientSyncId: "a1000000-0000-4000-8000-000000000001",
      employeeCode: "EMP-GHR-011",
      fullName: "Eng. Ahmadullah Noori",
      shiftCode: "SHIFT_A_DAY",
      method: "BIOMETRIC_FINGERPRINT",
      checkInAt: "2026-11-18T05:55:00Z",
      status: "PRESENT",
      syncState: "SYNCED",
    },
    {
      id: "att-02",
      clientSyncId: "a1000000-0000-4000-8000-000000000002",
      employeeCode: "EMP-GHR-024",
      fullName: "Zabihullah Karimi",
      shiftCode: "SHIFT_A_DAY",
      method: "TAZKIRA_RFID",
      checkInAt: "2026-11-18T06:04:00Z",
      status: "PRESENT",
      syncState: "SYNCED",
    },
  ],
  ppeIssuances: [
    {
      id: "ppe-01",
      employeeCode: "EMP-GHR-011",
      fullName: "Eng. Ahmadullah Noori",
      items: "N95 Dust Respirator (x5), Hard Hat, Safety Boots",
      issuedDate: "2026-11-15",
      inspector: "Dr. Zabiullah Rahimi",
    },
    {
      id: "ppe-02",
      employeeCode: "EMP-KHS-008",
      fullName: "Haji Gulabuddin",
      items: "UV Polarized Goggles, Salt-Resistant Rubber Boots, Gloves",
      issuedDate: "2026-11-16",
      inspector: "Dr. Zabiullah Rahimi",
    },
  ],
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

const STORE_PATH = process.env.ERP_STORE_PATH || path.join(process.cwd(), "data", "erp-store.json");

function stripDemo(state: ErpServerState) {
  state.weighbridgeTickets = state.weighbridgeTickets.filter(
    (ticket) => !ticket.ticketNumber.startsWith("KNT-")
  );
  state.customers = state.customers.filter((customer) => customer.code.startsWith("CUS-W-"));
  state.invoices = state.invoices.filter(
    (invoice) =>
      !invoice.ticketNumber?.startsWith("KNT-") && !invoice.invoiceNumber.startsWith("INV-2026-")
  );
  state.payrollRecords = state.payrollRecords.filter((row) => row.employeeCode.startsWith("EMP-W-"));
  state.financialLedger = state.financialLedger.filter(
    (entry) =>
      entry.clientSyncId !== "a1000000-0000-4000-8000-000000000011" &&
      entry.clientSyncId !== "a1000000-0000-4000-8000-000000000012"
  );
  state.auditLogs = state.auditLogs.filter((entry) => !entry.recordRef?.startsWith("KNT-"));
  state.extractionLogs = [];
  state.weeklySeries = [];
  state.warehouseStock = [];
  state.processingBatches = [];
  state.fleetAssets = [];
  state.inventoryTransfers = [];
  state.contracts = [];
  state.mompRoyalties = [];
  state.attendanceRecords = [];
  state.ppeIssuances = [];
  state.hseIncidents = [];
}

function loadPersistedState(): ErpServerState {
  let state: ErpServerState;
  try {
    const parsed = JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ STORE_PATH, "utf8")) as ErpServerState;
    state =
      parsed && Array.isArray(parsed.weighbridgeTickets) && Array.isArray(parsed.zones)
        ? parsed
        : freshState();
  } catch {
    state = freshState();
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

function freshState(): ErpServerState {
  const state = structuredClone(initialState);
  stripDemo(state);
  return state;
}

export function persistErpStore(sync = true) {
  try {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(erpStore));
    fs.renameSync(tmp, STORE_PATH);
  } catch (error) {
    if (!getPgPool()) throw error;
    console.error("ERP local cache write failed", error);
  }
  if (sync) return schedulePgPush(erpStore);
}

const globalForErp = globalThis as unknown as { erpStore?: ErpServerState };
export const erpStore: ErpServerState = globalForErp.erpStore ?? loadPersistedState();
globalForErp.erpStore = erpStore;

let hydration: Promise<void> | null = null;

export function ensureStoreHydrated(): Promise<void> {
  if (!hydration) {
    hydration = (async () => {
      try {
        const changed = await reconcileStore(erpStore);
        if (changed) persistErpStore(false);
      } catch (error) {
        hydration = null;
        console.error("ERP hydration failed", error);
        throw error;
      }
    })();
  }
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

interface StoreWriteContext {
  store: ErpServerState;
  executor: PgExecutor | null;
}

async function nextTicketNumber(store = erpStore, executor: PgExecutor | null = getPgPool()): Promise<string> {
  let max = 1844;
  for (const ticket of store.weighbridgeTickets) {
    const match = /^KNT-(\d{4})-(\d+)$/.exec(ticket.ticketNumber);
    if (match) max = Math.max(max, Number(match[2]));
  }
  max = Math.max(max, await maxTicketSequence(executor));
  return `KNT-${new Date().getUTCFullYear()}-${String(max + 1).padStart(6, "0")}`;
}

async function resolveTicketNumber(requested: string | undefined, store = erpStore, pool: PgExecutor | null = getPgPool()): Promise<string> {
  const serial = String(requested || "").trim();
  if (!serial) return nextTicketNumber(store, pool);
  if (serial.length < 3 || serial.length > 32 || !/^[A-Za-z0-9][A-Za-z0-9./-]*$/.test(serial)) {
    throw new Error("Write the scale serial as it appears on the kanta slip.");
  }
  if (store.weighbridgeTickets.some((ticket) => ticket.ticketNumber === serial)) {
    throw new Error("That scale serial is already on a ticket.");
  }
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
  actor: StoreActor,
  context?: StoreWriteContext
): Promise<WeighbridgeTicket> {
  const store = context?.store ?? erpStore;
  const executor = context ? context.executor : getPgPool();
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canCreateWeighbridge,
    "Role cannot issue weighbridge tickets."
  );
  const clientSyncId = requireText(input.clientSyncId, "clientSyncId");
  if (!context) {
    await syncBatchServer({ tickets: [input] }, actor);
    const saved = erpStore.weighbridgeTickets.find((ticket) => ticket.clientSyncId === clientSyncId);
    if (!saved) throw new Error("The ticket was not committed.");
    return saved;
  }
  const existing = store.weighbridgeTickets.find((t) => t.clientSyncId === clientSyncId);
  if (existing) return existing;

  const mirrored = await findMirroredTicket(clientSyncId, executor);
  if (mirrored) {
    store.weighbridgeTickets.unshift(mirrored);
    return mirrored;
  }

  if (input.status !== "ACTIVE") {
    throw new Error("New weighbridge tickets must be active. Use the void workflow for status changes.");
  }
  if (input.paymentMethod && !["CASH", "BANK_TRANSFER", "HAWALA"].includes(input.paymentMethod)) {
    throw new Error("Payment method is not recognized.");
  }
  const counterpartyName = String(input.counterpartyName || "").trim();
  let registeredBuyer: CustomerAccount | undefined;
  if (input.direction === "OUTBOUND_DISPATCH") {
    if (!counterpartyName) throw new Error("An outbound dispatch needs a registered buyer.");
    registeredBuyer = store.customers.find(
      (customer) => customer.companyName.toLowerCase() === counterpartyName.toLowerCase()
    );
    if (!registeredBuyer) throw new Error("Add the buyer before issuing an outbound dispatch.");
  }

  const grossWeightKg = requirePositive(input.grossWeightKg, "Gross weight");
  const tareWeightKg = requirePositive(input.tareWeightKg, "Tare weight");
  if (grossWeightKg <= tareWeightKg) {
    throw new Error("Gross weight must exceed Tare weight.");
  }

  const netWeightKg = grossWeightKg - tareWeightKg;
  const weighOutAt = input.weighOutAt || new Date().toISOString();
  const ticketNumber = await resolveTicketNumber(input.ticketNumber, store, executor);
  const qrPayloadHash = generateQrHash({
    ticketNumber,
    truckPlate: requireText(input.truckPlate, "Truck plate"),
    netWeightKg,
    weighOutAt,
  });

  const ticket: WeighbridgeTicket = {
    ...input,
    counterpartyName: registeredBuyer?.companyName || counterpartyName,
    status: "ACTIVE",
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
  }, executor);

  store.weighbridgeTickets.unshift(ticket);
  store.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "weighbridge_tickets",
    recordRef: ticket.ticketNumber,
    action: "INSERT",
    summary: `Issued ${(netWeightKg / 1000).toFixed(2)} MT (${ticket.saltGrade}) for ${ticket.truckPlate}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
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

  await persistErpStore();
  return ticket;
}

export async function addExtractionLogServer(
  input: Omit<ExtractionLog, "id" | "syncedAt" | "syncState">,
  actor: StoreActor,
  context?: StoreWriteContext
): Promise<ExtractionLog> {
  const store = context?.store ?? erpStore;
  const executor = context ? context.executor : getPgPool();
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canCreateExtractionLog,
    "Role cannot record extraction logs."
  );
  const clientSyncId = requireText(input.clientSyncId, "clientSyncId");
  if (!context) {
    await syncBatchServer({ extractions: [input] }, actor);
    const saved = erpStore.extractionLogs.find((log) => log.clientSyncId === clientSyncId);
    if (!saved) throw new Error("The extraction log was not committed.");
    return saved;
  }
  const existing = store.extractionLogs.find((e) => e.clientSyncId === clientSyncId);
  if (existing) return existing;

  const zone = store.zones.find(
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

  const inserted = await persistExtractionLogPg({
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
  }, executor);

  if (!inserted) {
    const mirrored = await findMirroredExtraction(clientSyncId, executor);
    if (!mirrored) throw new Error("The existing extraction log could not be loaded.");
    store.extractionLogs.unshift(mirrored);
    return mirrored;
  }

  store.extractionLogs.unshift(log);
  zone.todayExtractedMt = Number((zone.todayExtractedMt + log.rawTonnageMt).toFixed(2));
  const asset = store.fleetAssets.find((a) => a.assetCode === log.equipmentCode);
  if (asset && log.engineHoursDelta > 0) {
    asset.engineHours = Number((asset.engineHours + log.engineHoursDelta).toFixed(1));
    if (asset.engineHours >= asset.nextServiceHours && asset.status === "OPERATIONAL") {
      asset.status = "SERVICE_DUE";
    }
  }

  store.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "extraction_logs",
    recordRef: log.zoneCode,
    action: "INSERT",
    summary: `Logged ${log.rawTonnageMt} MT (${log.method}) by ${log.crewLeadName}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  return log;
}

export async function addProcessingBatchServer(
  input: Omit<ProcessingBatch, "id" | "batchCode" | "shrinkageMt" | "processedAt">,
  actor: StoreActor
): Promise<ProcessingBatch> {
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
  const rawStock = erpStore.warehouseStock.find(
    (stock) => stock.warehouseId === warehouse.id && stock.saltGrade === "INDUSTRIAL_RAW_ROCK"
  );
  if (!rawStock || rawStock.quantityMt < intakeTonnageMt) {
    throw new Error("Insufficient raw stock for this processing batch.");
  }

  const shrinkageMt = Number((intakeTonnageMt - outputTonnageMt).toFixed(2));
  const seq = 414 + erpStore.processingBatches.length;
  const batch: ProcessingBatch = {
    ...input,
    intakeTonnageMt,
    outputTonnageMt,
    warehouseId: warehouse.id,
    warehouseCode: warehouse.code,
    supervisorName: actor.name,
    id: `proc-${crypto.randomUUID().slice(0, 8)}`,
    batchCode: `PRC-2026-0${seq}`,
    shrinkageMt,
    processedAt: new Date().toISOString(),
  };
  let rawQuantity = Number((rawStock.quantityMt - intakeTonnageMt).toFixed(2));
  const outputStock = erpStore.warehouseStock.find((stock) => stock.warehouseId === warehouse.id && stock.saltGrade === batch.saltGrade);
  let outputQuantity = Number(((outputStock === rawStock ? rawQuantity : outputStock?.quantityMt || 0) + outputTonnageMt).toFixed(2));
  const pool = getPgPool();
  if (pool) {
    await withPgTransaction(pool, async (client) => {
      const stock = await client.query(
        "SELECT quantity_mt FROM warehouse_stock WHERE warehouse_code = $1 AND salt_grade = 'INDUSTRIAL_RAW_ROCK' FOR UPDATE",
        [warehouse.code]
      );
      if (!stock.rows[0] || Number(stock.rows[0].quantity_mt) < intakeTonnageMt) {
        throw new Error("Insufficient raw stock for this processing batch.");
      }
      rawQuantity = Number(stock.rows[0].quantity_mt) - intakeTonnageMt;
      await client.query(
        "UPDATE warehouse_stock SET quantity_mt = quantity_mt - $2, updated_at = NOW() WHERE warehouse_code = $1 AND salt_grade = 'INDUSTRIAL_RAW_ROCK'",
        [warehouse.code, intakeTonnageMt]
      );
      const output = await client.query(
        `INSERT INTO warehouse_stock (warehouse_code, salt_grade, quantity_mt) VALUES ($1,$2,$3)
         ON CONFLICT (warehouse_code, salt_grade) DO UPDATE SET quantity_mt = warehouse_stock.quantity_mt + $3, updated_at = NOW()
         RETURNING quantity_mt`,
        [warehouse.code, batch.saltGrade, outputTonnageMt]
      );
      outputQuantity = Number(output.rows[0].quantity_mt);
      const result = await client.query(
        `INSERT INTO processing_batches (batch_code, intake_tonnage_mt, output_tonnage_mt, salt_grade,
           iodine_ppm, moisture_after_pct, warehouse_id, supervisor_id)
         SELECT $1,$2,$3,$4::salt_grade,$5,$6,w.id,u.id FROM warehouses w CROSS JOIN users u
         WHERE w.code = $7 AND lower(u.email) = lower($8) AND u.is_active = TRUE RETURNING id`,
        [batch.batchCode, intakeTonnageMt, outputTonnageMt, batch.saltGrade, batch.iodinePpm, batch.moistureAfterPct, warehouse.code, actor.email]
      );
      if (!result.rows[0]) throw new Error("Warehouse or operator is not provisioned in PostgreSQL.");
    });
  }
  erpStore.processingBatches.unshift(batch);

  rawStock.quantityMt = rawQuantity;
  const existingStock = erpStore.warehouseStock.find(
    (s) => s.warehouseId === batch.warehouseId && s.saltGrade === batch.saltGrade
  );
  if (existingStock) {
    existingStock.quantityMt = outputQuantity;
  } else {
    erpStore.warehouseStock.push({
      warehouseId: batch.warehouseId,
      warehouseCode: batch.warehouseCode,
      saltGrade: batch.saltGrade,
      quantityMt: outputQuantity,
    });
  }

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
  persistErpStore(false);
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
  if (input.entryType === "SUPPLIER_BILL") {
    throw new Error("Record supplier bills from the Suppliers and AP Bills module.");
  }
  if (!["RECEIVABLE_PAYMENT", "ROYALTY_PAYMENT", "MINE_EXPENSE"].includes(input.entryType)) {
    throw new Error("Financial entry type is not recognized.");
  }
  if (input.currency !== "AFN" && input.currency !== "USD") {
    throw new Error("Currency must be AFN or USD.");
  }
  if (!["CASH", "BANK_TRANSFER", "HAWALA"].includes(input.method)) {
    throw new Error("Payment method is not recognized.");
  }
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
  const pool = getPgPool();
  let outstandingAfn: number | undefined;
  if (pool) {
    await withPgTransaction(pool, async (client) => {
      if (entry.entryType === "RECEIVABLE_PAYMENT") {
        const customer = erpStore.customers.find((item) => item.companyName.toLowerCase() === entry.counterparty.toLowerCase());
        if (!customer) throw new Error("Choose a registered buyer for this payment.");
        const result = await client.query(
          "UPDATE customers SET outstanding_afn = GREATEST(0, outstanding_afn - $2) WHERE code = $1 RETURNING outstanding_afn, company_name",
          [customer.code, amountAfnEquiv]
        );
        if (!result.rows[0]) throw new Error("That buyer is not in the database.");
        outstandingAfn = Number(result.rows[0].outstanding_afn);
        entry.counterparty = String(result.rows[0].company_name);
      }
      await persistFinancialEntryPg(entry, actor.email, client);
    });
  } else if (entry.entryType === "RECEIVABLE_PAYMENT" && !erpStore.customers.some((item) => item.companyName.toLowerCase() === entry.counterparty.toLowerCase())) {
    throw new Error("Choose a registered buyer for this payment.");
  }
  erpStore.financialLedger.unshift(entry);

  if (entry.entryType === "RECEIVABLE_PAYMENT") {
    const cust = erpStore.customers.find(
      (c) => c.companyName.toLowerCase() === entry.counterparty.toLowerCase()
    );
    if (cust) {
      cust.outstandingAfn = outstandingAfn ?? Math.max(0, cust.outstandingAfn - amountAfnEquiv);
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
  persistErpStore(false);
  return entry;
}

export async function updateRoyaltyStatusServer(
  royaltyId: string,
  status: "FILED" | "PAID",
  actor: StoreActor
): Promise<MompRoyaltyAssessment> {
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
  await persistErpStore();
  return item;
}

export async function addHseIncidentServer(
  input: Omit<HseIncident, "id" | "reportedAt">,
  actor: StoreActor,
  context?: StoreWriteContext
): Promise<HseIncident> {
  const store = context?.store ?? erpStore;
  assertCan(actor, ROLE_PERMISSIONS[actor.role].canLogHse, "Role cannot log HSE incidents.");
  const clientSyncId = input.clientSyncId || crypto.randomUUID();
  if (!context) {
    await syncBatchServer({ hse: [{ ...input, clientSyncId }] }, actor);
    const saved = erpStore.hseIncidents.find((incident) => incident.clientSyncId === clientSyncId);
    if (!saved) throw new Error("The incident was not committed.");
    return saved;
  }
  const existing = store.hseIncidents.find((item) => item.clientSyncId === clientSyncId);
  if (existing) return existing;
  if (!store.zones.some((zone) => zone.code === input.zoneCode)) throw new Error("Unknown mine zone.");
  const incident: HseIncident = {
    ...input,
    clientSyncId,
    description: requireText(input.description, "Incident description"),
    reportedBy: actor.name,
    id: `hse-${crypto.randomUUID().slice(0, 8)}`,
    reportedAt: new Date().toISOString(),
  };
  await persistHseIncidentPg(incident, actor.email, context ? context.executor : getPgPool());
  store.hseIncidents.unshift(incident);

  store.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "hse_incidents",
    recordRef: incident.zoneCode,
    action: "INSERT",
    summary: `HSE ${incident.severity} ${incident.incidentType}: ${incident.description.slice(0, 60)}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  return incident;
}

export async function logFleetMaintenanceServer(
  assetId: string,
  action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN",
  downtimeDeltaHrs: number,
  note: string,
  actor: StoreActor
): Promise<FleetAsset> {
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
  await persistErpStore();
  return asset;
}

export async function addInventoryTransferServer(
  input: Omit<InventoryTransfer, "id" | "transferCode" | "createdAt">,
  actor: StoreActor
): Promise<InventoryTransfer> {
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
  const destWh = erpStore.warehouses.find((w) => w.code === input.toWarehouseCode);
  const toStock = erpStore.warehouseStock.find((s) => s.warehouseCode === input.toWarehouseCode && s.saltGrade === input.saltGrade);
  if (input.type === "TRANSFER") {
    if (!input.toWarehouseCode) throw new Error("A transfer needs a destination warehouse.");
    if (input.toWarehouseCode === input.fromWarehouseCode) throw new Error("Choose a different destination warehouse.");
    if (!destWh) throw new Error("Destination warehouse was not found.");
  } else if (input.type !== "SHRINKAGE_ADJUSTMENT") {
    throw new Error("Transfer type is not recognized.");
  }
  const prefix = input.type === "TRANSFER" ? "TRF" : "ADJ";
  const record: InventoryTransfer = {
    ...input,
    quantityMt,
    recordedBy: actor.name,
    id: `trf-${crypto.randomUUID().slice(0, 8)}`,
    transferCode: `${prefix}-2026-0${200 + erpStore.inventoryTransfers.length}`,
    createdAt: new Date().toISOString(),
  };
  let remaining = Number((fromStock.quantityMt - quantityMt).toFixed(2));
  let destinationQuantity = Number(((toStock?.quantityMt || 0) + quantityMt).toFixed(2));
  const pool = getPgPool();
  if (pool) {
    await withPgTransaction(pool, async (client) => {
      const stock = await client.query(
        "SELECT quantity_mt FROM warehouse_stock WHERE warehouse_code = $1 AND salt_grade = $2 FOR UPDATE",
        [input.fromWarehouseCode, input.saltGrade]
      );
      if (!stock.rows[0] || Number(stock.rows[0].quantity_mt) < quantityMt) throw new Error("Insufficient stock of that grade in the source warehouse.");
      const updated = await client.query(
        "UPDATE warehouse_stock SET quantity_mt = quantity_mt - $3, updated_at = NOW() WHERE warehouse_code = $1 AND salt_grade = $2 RETURNING quantity_mt",
        [input.fromWarehouseCode, input.saltGrade, quantityMt]
      );
      remaining = Number(updated.rows[0].quantity_mt);
      if (input.type === "TRANSFER") {
        const destination = await client.query(
          `INSERT INTO warehouse_stock (warehouse_code, salt_grade, quantity_mt) VALUES ($1,$2,$3)
           ON CONFLICT (warehouse_code, salt_grade) DO UPDATE SET quantity_mt = warehouse_stock.quantity_mt + $3, updated_at = NOW()
           RETURNING quantity_mt`,
          [input.toWarehouseCode, input.saltGrade, quantityMt]
        );
        destinationQuantity = Number(destination.rows[0].quantity_mt);
      }
      await client.query(
        `INSERT INTO inventory_transfers (transfer_code, transfer_type, from_warehouse, to_warehouse, salt_grade, quantity_mt, reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [record.transferCode, input.type, input.fromWarehouseCode, input.toWarehouseCode || null, input.saltGrade, quantityMt, input.reason]
      );
    });
  }
  fromStock.quantityMt = remaining;
  if (input.type === "TRANSFER" && destWh) {
    if (toStock) toStock.quantityMt = destinationQuantity;
    else erpStore.warehouseStock.push({ warehouseId: destWh.id, warehouseCode: destWh.code, saltGrade: input.saltGrade, quantityMt: destinationQuantity });
  }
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
  persistErpStore(false);
  return record;
}

export async function addContractServer(
  input: Omit<TonnageContract, "id" | "contractCode" | "deliveredMt" | "status">,
  actor: StoreActor
): Promise<TonnageContract> {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can create contracts."
  );
  const contract: TonnageContract = {
    ...input,
    id: `ctr-${crypto.randomUUID().slice(0, 8)}`,
    contractCode: `CTR-2026-0${10 + erpStore.contracts.length}`,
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
  await persistErpStore();
  return contract;
}

export async function recordInvoicePaymentServer(
  invoiceId: string,
  paymentAfn: number,
  actor: StoreActor,
  settlement: { method?: FinancialEntry["method"]; reference?: string } = {}
): Promise<InvoiceRecord> {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can record invoice payments."
  );
  const inv = erpStore.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new Error("Invoice not found");
  const payment = requirePositive(paymentAfn, "Payment");
  const method = settlement.method ?? "CASH";
  if (!["CASH", "BANK_TRANSFER", "HAWALA"].includes(method)) throw new Error("Payment method is not recognized.");
  const reference = method === "CASH" ? "" : requireText(settlement.reference, "Payment reference");
  const debitAccount = method === "CASH" ? "1000" : method === "BANK_TRANSFER" ? "1010" : "1020";
  const pool = getPgPool();
  let appliedPayment = Math.min(payment, Math.max(0, inv.totalAfn - inv.paidAfn));
  let lockedRate = inv.lockedUsdToAfn || erpStore.usdToAfn;
  const paymentEntryId = crypto.randomUUID();
  let totalAfn = inv.totalAfn;
  let paidAfn = inv.paidAfn;
  let outstandingAfn: number | undefined;
  let customerCode: string | undefined;
  const journal: JournalRecord = {
    entryNumber: `JE-${paymentEntryId.replace(/-/g, "").slice(0, 28)}`,
    entryDate: new Date().toISOString(),
    memo: `Invoice payment ${inv.invoiceNumber}`,
    debitAccountCode: debitAccount,
    creditAccountCode: "1200",
    amountAfn: appliedPayment,
  };
  if (inv.status === "VOIDED") throw new Error("A voided invoice cannot receive payments.");

  if (pool) {
    await withPgTransaction(pool, async (client) => {
      const result = await client.query(
        `SELECT i.subtotal_amount, i.paid_afn, i.locked_usd_to_afn, i.status,
                i.customer_id, c.code, c.company_name, c.outstanding_afn
         FROM invoices i
         JOIN customers c ON c.id = i.customer_id
         WHERE i.invoice_number = $1
         FOR UPDATE`,
        [inv.invoiceNumber]
      );
      const row = result.rows[0];
      if (!row) throw new Error("Invoice is not in the database.");
      if (row.status === "VOIDED") throw new Error("A voided invoice cannot receive payments.");
      const total = Number(row.subtotal_amount);
      const paid = Number(row.paid_afn);
      totalAfn = total;
      paidAfn = paid;
      customerCode = String(row.code);
      appliedPayment = Math.min(payment, Math.max(0, total - paid));
      if (appliedPayment === 0) throw new Error("Invoice is already paid.");
      lockedRate = Number(row.locked_usd_to_afn) || lockedRate;
      const nextStatus = paid + appliedPayment >= total ? "PAID" : "PARTIAL";
      await client.query(
        `UPDATE invoices SET paid_afn = paid_afn + $2, status = $3 WHERE invoice_number = $1`,
        [inv.invoiceNumber, appliedPayment, nextStatus]
      );
      const balance = await client.query(
        `UPDATE customers SET outstanding_afn = GREATEST(0, outstanding_afn - $2)
         WHERE id = $1 RETURNING outstanding_afn`,
        [row.customer_id, appliedPayment]
      );
      outstandingAfn = Number(balance.rows[0].outstanding_afn);
      const operator = await client.query(
        "SELECT id FROM users WHERE lower(email) = lower($1) AND is_active = TRUE LIMIT 1",
        [actor.email]
      );
      if (!operator.rows[0]?.id) throw new Error("Operator is not provisioned in PostgreSQL.");
      await client.query(
        `INSERT INTO financial_ledger (
           client_sync_id, invoice_id, entry_type, counterparty, currency,
           amount, locked_usd_to_afn, amount_afn_equiv, method, hawala_code, bank_ref, recorded_by
         )
         SELECT $1, i.id, 'RECEIVABLE_PAYMENT', c.company_name, 'AFN', $2, $3, $2,
                $4::payment_method, $5, $6, $7
         FROM invoices i JOIN customers c ON c.id = i.customer_id
         WHERE i.invoice_number = $8`,
        [paymentEntryId, appliedPayment, lockedRate, method, method === "HAWALA" ? reference : null, method === "BANK_TRANSFER" ? reference : null, operator.rows[0].id, inv.invoiceNumber]
      );
      const posted = await client.query(
        "INSERT INTO journal_entries (entry_number, memo, posted_by) VALUES ($1,$2,$3) RETURNING id",
        [journal.entryNumber, journal.memo, operator.rows[0].id]
      );
      await client.query(
        `INSERT INTO journal_lines (journal_id, account_code, debit_afn, credit_afn)
         VALUES ($1,$3,$2,0),($1,'1200',0,$2)`,
        [posted.rows[0].id, appliedPayment, debitAccount]
      );
    });
  }

  if (appliedPayment === 0) throw new Error("Invoice is already paid.");
  inv.totalAfn = totalAfn;
  inv.paidAfn = paidAfn + appliedPayment;
  inv.status = inv.paidAfn >= inv.totalAfn ? "PAID" : "PARTIAL";
  inv.lockedUsdToAfn = lockedRate;
  const customer = erpStore.customers.find(
    (item) => customerCode ? item.code === customerCode : item.companyName.toLowerCase() === inv.customerName.toLowerCase()
  );
  if (customer) customer.outstandingAfn = outstandingAfn ?? Math.max(0, customer.outstandingAfn - appliedPayment);
  journal.amountAfn = appliedPayment;
  erpStore.journals.unshift(journal);
  const debit = erpStore.glAccounts.find((item) => item.code === debitAccount);
  const credit = erpStore.glAccounts.find((item) => item.code === "1200");
  if (debit) debit.debitAfn += appliedPayment;
  if (credit) credit.creditAfn += appliedPayment;
  erpStore.financialLedger.unshift({
    id: `fin-${paymentEntryId.slice(0, 8)}`,
    clientSyncId: paymentEntryId,
    entryType: "RECEIVABLE_PAYMENT",
    counterparty: inv.customerName,
    currency: "AFN",
    amount: appliedPayment,
    lockedUsdToAfn: lockedRate,
    amountAfnEquiv: appliedPayment,
    method,
    hawalaCode: method === "HAWALA" ? reference : undefined,
    bankRef: method === "BANK_TRANSFER" ? reference : undefined,
    recordedBy: actor.name,
    recordedAt: new Date().toISOString(),
  });

  erpStore.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "contracts_invoices",
    recordRef: inv.invoiceNumber,
    action: "STATUS_UPDATE",
    summary: `Recorded ${appliedPayment} AFN payment on ${inv.invoiceNumber} -> ${inv.status}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  persistErpStore(false);
  return inv;
}

export async function addAttendanceServer(
  input: Omit<AttendanceRecord, "id" | "syncState">,
  actor: StoreActor,
  context?: StoreWriteContext
): Promise<AttendanceRecord> {
  const store = context?.store ?? erpStore;
  const perms = ROLE_PERMISSIONS[actor.role];
  assertCan(
    actor,
    perms.canLogHse || perms.canManagePayroll || perms.canCreateExtractionLog,
    "Role cannot record attendance."
  );
  const clientSyncId = requireText(input.clientSyncId, "clientSyncId");
  if (!context) {
    await syncBatchServer({ attendance: [input] }, actor);
    const saved = erpStore.attendanceRecords.find((record) => record.clientSyncId === clientSyncId);
    if (!saved) throw new Error("The attendance record was not committed.");
    return saved;
  }
  const existing = store.attendanceRecords.find(
    (a) => a.clientSyncId === input.clientSyncId
  );
  if (existing) return existing;

  const rec: AttendanceRecord = {
    ...input,
    clientSyncId: requireText(input.clientSyncId, "clientSyncId"),
    employeeCode: requireText(input.employeeCode, "Employee code"),
    fullName: requireText(input.fullName, "Full name"),
    id: `att-${crypto.randomUUID().slice(0, 8)}`,
    syncState: "SYNCED",
  };
  if (!Number.isFinite(new Date(rec.checkInAt).getTime())) throw new Error("A valid check-in time is required.");
  await persistAttendancePg(rec, actor.email, context ? context.executor : getPgPool());
  store.attendanceRecords.unshift(rec);
  store.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tableName: "attendance",
    recordRef: rec.employeeCode,
    action: "INSERT",
    summary: `${rec.fullName} checked in (${rec.method}) — ${rec.status}`,
    actorName: actor.name,
    actorRole: actor.role,
    createdAt: new Date().toISOString(),
  });
  return rec;
}

export async function addPpeIssuanceServer(
  input: Omit<PpeIssuance, "id">,
  actor: StoreActor
): Promise<PpeIssuance> {
  assertCan(actor, ROLE_PERMISSIONS[actor.role].canLogHse, "Role cannot issue PPE records.");
  const rec: PpeIssuance = {
    ...input,
    inspector: actor.name,
    id: `ppe-${crypto.randomUUID().slice(0, 8)}`,
  };
  erpStore.ppeIssuances.unshift(rec);
  await persistErpStore();
  return rec;
}

export async function setExchangeRateServer(rate: number, actor: StoreActor): Promise<number> {
  assertCan(
    actor,
    ROLE_PERMISSIONS[actor.role].canManageFinance,
    "Only Mine Owner or Finance Officer can lock the FX rate."
  );
  const locked = requirePositive(rate, "FX rate");
  erpStore.usdToAfn = locked;
  await persistErpStore();
  return locked;
}

let batchSyncQueue: Promise<void> = Promise.resolve();

export async function syncBatchServer(body: Record<string, unknown>, actor: StoreActor) {
  const previous = batchSyncQueue;
  let release = () => {};
  batchSyncQueue = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  try {
    return await applySyncBatch(body, actor);
  } finally {
    release();
  }
}

async function applySyncBatch(body: Record<string, unknown>, actor: StoreActor) {
  function records<T>(key: string): T[] {
    const value = body[key] ?? [];
    if (!Array.isArray(value) || value.some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
      throw new Error(`${key} must be an array of records.`);
    }
    return value as T[];
  }
  const tickets = records<WeighbridgeTicket>("tickets");
  const extractions = records<ExtractionLog>("extractions");
  const attendance = records<AttendanceRecord>("attendance");
  const hse = records<HseIncident>("hse");
  const perms = ROLE_PERMISSIONS[actor.role];
  const skipped: string[] = [];
  if (tickets.length && !perms.canCreateWeighbridge) skipped.push("tickets");
  if (extractions.length && !perms.canCreateExtractionLog) skipped.push("extractions");
  if (attendance.length && !perms.canLogHse && !perms.canManagePayroll && !perms.canCreateExtractionLog) skipped.push("attendance");
  if (hse.length && !perms.canLogHse) skipped.push("hse");

  const before = structuredClone(erpStore);
  const staged = structuredClone(before);
  const result = {
    syncedTicketSyncIds: [] as string[],
    syncedExtractionSyncIds: [] as string[],
    syncedAttendanceSyncIds: [] as string[],
    syncedHseSyncIds: [] as string[],
    skipped,
  };
  const save = async (executor: PgExecutor | null) => {
    const context = { store: staged, executor };
    if (!skipped.includes("tickets")) for (const ticket of tickets) {
      const saved = await addWeighbridgeTicketServer(ticket, actor, context);
      result.syncedTicketSyncIds.push(saved.clientSyncId);
    }
    if (!skipped.includes("extractions")) for (const log of extractions) {
      const saved = await addExtractionLogServer(log, actor, context);
      result.syncedExtractionSyncIds.push(saved.clientSyncId);
    }
    if (!skipped.includes("attendance")) for (const record of attendance) {
      const saved = await addAttendanceServer(record, actor, context);
      result.syncedAttendanceSyncIds.push(saved.clientSyncId);
    }
    if (!skipped.includes("hse")) for (const incident of hse) {
      const saved = await addHseIncidentServer(incident, actor, context);
      if (saved.clientSyncId) result.syncedHseSyncIds.push(saved.clientSyncId);
    }
    if (executor) {
      for (const zone of staged.zones) {
        const delta = zone.todayExtractedMt - (before.zones.find((item) => item.code === zone.code)?.todayExtractedMt ?? zone.todayExtractedMt);
        if (delta) await executor.query("UPDATE mine_zones SET today_extracted_mt = today_extracted_mt + $2 WHERE code = $1", [zone.code, delta]);
      }
      for (const asset of staged.fleetAssets) {
        const delta = asset.engineHours - (before.fleetAssets.find((item) => item.assetCode === asset.assetCode)?.engineHours ?? asset.engineHours);
        if (delta) await executor.query(
          `UPDATE equipment_fleet SET engine_hours = engine_hours + $2,
             status = CASE WHEN engine_hours + $2 >= next_service_hours AND status = 'OPERATIONAL' THEN 'SERVICE_DUE' ELSE status END
           WHERE asset_code = $1`,
          [asset.assetCode, delta]
        );
      }
    }
  };
  const pool = getPgPool();
  if (pool) await withPgTransaction(pool, save);
  else await save(null);

  function mergeAdded<T>(target: T[], source: T[], baseline: T[], key: (item: T) => string) {
    const existing = new Set([...target, ...baseline].map(key));
    const added = source.filter((item) => !existing.has(key(item)));
    target.unshift(...added);
    return added;
  }
  mergeAdded(erpStore.weighbridgeTickets, staged.weighbridgeTickets, before.weighbridgeTickets, (item) => item.clientSyncId);
  const addedExtractions = mergeAdded(erpStore.extractionLogs, staged.extractionLogs, before.extractionLogs, (item) => item.clientSyncId);
  mergeAdded(erpStore.attendanceRecords, staged.attendanceRecords, before.attendanceRecords, (item) => item.clientSyncId);
  mergeAdded(erpStore.hseIncidents, staged.hseIncidents, before.hseIncidents, (item) => item.clientSyncId || item.id);
  mergeAdded(erpStore.auditLogs, staged.auditLogs, before.auditLogs, (item) => item.id);
  for (const log of addedExtractions) {
    const zone = erpStore.zones.find((item) => item.code === log.zoneCode);
    if (zone) zone.todayExtractedMt = Number((zone.todayExtractedMt + log.rawTonnageMt).toFixed(2));
    const asset = erpStore.fleetAssets.find((item) => item.assetCode === log.equipmentCode);
    if (asset && log.engineHoursDelta > 0) {
      asset.engineHours = Number((asset.engineHours + log.engineHoursDelta).toFixed(1));
      if (asset.engineHours >= asset.nextServiceHours && asset.status === "OPERATIONAL") asset.status = "SERVICE_DUE";
    }
  }
  persistErpStore(false);
  return result;
}


