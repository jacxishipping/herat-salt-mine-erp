"use client";

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DataTableLocale, DataTableTranslationOverrides } from "@/components/DataTable";
import {
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  Factory,
  GripVertical,
  HardHat,
  Handshake,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Menu,
  Moon,
  X,
  Mountain,
  Package,
  Receipt,
  RefreshCw,
  Scale,
  Settings,
  ShieldCheck,
  Sun,
  TestTube2,
  Truck,
  Users,
} from "lucide-react";
import {
  AppSettings,
  AttendanceRecord,
  AuditLogEntry,
  CurrencyCode,
  ConsumableItem,
  CustomerAccount,
  DEFAULT_APP_SETTINGS,
  DailyProductionPoint,
  EmployeePayrollRecord,
  ExportShipment,
  ExtractionLog,
  FinancialEntry,
  FleetAsset,
  GlAccount,
  GovernmentObligation,
  HseIncident,
  InventoryTransfer,
  InvoiceRecord,
  JournalRecord,
  LangCode,
  MineExpense,
  MineZone,
  MompRoyaltyAssessment,
  PpeIssuance,
  ProcessingBatch,
  QcLabTest,
  SupplierBill,
  TonnageContract,
  TranslationCatalog,
  UserRole,
  Warehouse,
  WarehouseStockItem,
  WeighbridgeTicket,
} from "@/types/erp";
import { TRANSLATIONS } from "@/lib/i18n";
import {
  moveNavigationItem,
  NAVIGATION_ORDER_STORAGE_KEY,
  parseNavigationOrder,
} from "@/lib/navigation-order.mjs";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { PHASE2_TRANSLATIONS } from "@/lib/i18n-phase2";
import {
  clearSyncedQueue,
  getPendingQueue,
  queueOfflineAttendance,
  queueOfflineExtraction,
  queueOfflineHse,
  queueOfflineTicket,
} from "@/lib/offline-db";
import { exportErpWorkbookXlsx } from "@/lib/export-reports";
import { ExecutiveDashboard } from "./ExecutiveDashboard";
import { WeighbridgeModule } from "./WeighbridgeModule";
import { ExtractionModule } from "./ExtractionModule";
import { ProcessingInventoryModule } from "./ProcessingInventoryModule";
import { FinanceSalesModule } from "./FinanceSalesModule";
import { ReportsModule } from "./ReportsModule";
import { SettingsModule } from "./SettingsModule";
import { isParityTab, LaborDesk, ParityPage } from "./ParityModules";
import { HrHseModule } from "./HrHseModule";
import { AuditLogModule } from "./AuditLogModule";
import { LoginModal } from "./LoginModal";
import { UiLanguage, UiTextOverrides } from "./AsyncForm";
import { applyTranslationOverrides, formatTranslationTemplate } from "@/lib/runtime-translations";

function subscribeOnlineStatus(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}
function getOnlineStatus() { return navigator.onLine; }

function subscribeToSession(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("herat-erp-session-change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("herat-erp-session-change", onChange);
  };
}
function getSessionSnapshot() {
  try { return sessionStorage.getItem("herat-erp-session"); } catch { return null; }
}

let inMemoryLanguage: LangCode = "en";

function subscribeToLanguagePreference(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("herat-erp-language-change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("herat-erp-language-change", onChange);
  };
}

function getLanguagePreference(): LangCode {
  try {
    const saved = window.localStorage.getItem("herat-erp-language");
    if (saved === "fa" || saved === "ps") {
      inMemoryLanguage = saved;
      return saved;
    }
    inMemoryLanguage = "en";
    return "en";
  } catch {
    return inMemoryLanguage;
  }
}

let inMemoryNavigationOrderRaw: string | null | undefined;

function subscribeToNavigationOrder(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("herat-erp-navigation-order-change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("herat-erp-navigation-order-change", onChange);
  };
}

function getNavigationOrderSnapshot(): string | null {
  if (inMemoryNavigationOrderRaw !== undefined) return inMemoryNavigationOrderRaw;
  try {
    return window.localStorage.getItem(NAVIGATION_ORDER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveNavigationOrderSnapshot(raw: string): boolean {
  try {
    window.localStorage.setItem(NAVIGATION_ORDER_STORAGE_KEY, raw);
    inMemoryNavigationOrderRaw = undefined;
  } catch {
    inMemoryNavigationOrderRaw = raw;
    window.dispatchEvent(new Event("herat-erp-navigation-order-change"));
    return false;
  }
  window.dispatchEvent(new Event("herat-erp-navigation-order-change"));
  return true;
}

async function responsePayload(response: Response, fallback: string): Promise<Record<string, unknown>> {
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(typeof payload.error === "string" ? payload.error : fallback);
  }
  return payload;
}

function parseSession(raw: string | null): { token: string; role: UserRole; fullName: string } | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value.token !== "string" || !value.token || typeof value.role !== "string") return null;
    if (!(value.role in ROLE_PERMISSIONS)) return null;
    const role = value.role as UserRole;
    return { token: value.token, role, fullName: String(value.fullName || "") };
  } catch { return null; }
}

type ActiveTab =
  | "dashboard"
  | "weighbridge"
  | "extraction"
  | "processing"
  | "finance"
  | "sales" | "customers" | "qc" | "stores" | "exports"
  | "accounting" | "expenses" | "suppliers" | "obligations"
  | "reports" | "settings" | "hr_hse" | "audit";

type NavigationSectionId = "operations" | "financeGovernance";
type NavigationPlacement = "before" | "after";
type NavigationOrder = Record<NavigationSectionId, ActiveTab[]>;

export function ErpShell() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const lang = useSyncExternalStore(subscribeToLanguagePreference, getLanguagePreference, (): LangCode => "en");
  const setLang = useCallback((next: LangCode) => {
    inMemoryLanguage = next;
    try {
      window.localStorage.setItem("herat-erp-language", next);
    } catch {
      // Storage may be disabled; language selection remains available for the current session.
    }
    window.dispatchEvent(new Event("herat-erp-language-change"));
  }, []);
  const [currency, setCurrency] = useState<CurrencyCode>("AFN");
  const sessionSnapshot = useSyncExternalStore(subscribeToSession, getSessionSnapshot, () => null);
  const session = useMemo(() => parseSession(sessionSnapshot), [sessionSnapshot]);
  const role = session?.role ?? null;
  const jwtToken = session?.token ?? null;
  const operatorLabel = session?.fullName ?? null;
  const [showLogin, setShowLogin] = useState(false);
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const navigationOrderRaw = useSyncExternalStore(subscribeToNavigationOrder, getNavigationOrderSnapshot, () => null);
  const navigationOrder = useMemo(() => parseNavigationOrder(navigationOrderRaw), [navigationOrderRaw]);
  const [draggedNavigationItem, setDraggedNavigationItem] = useState<{ sectionId: NavigationSectionId; tab: ActiveTab } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ sectionId: NavigationSectionId; tab: ActiveTab; placement: NavigationPlacement } | null>(null);
  const [navigationAnnouncement, setNavigationAnnouncement] = useState("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isOfflineSimulated, setIsOfflineSimulated] = useState(false);
  const isBrowserOnline = useSyncExternalStore(subscribeOnlineStatus, getOnlineStatus, () => true);
  const [isSyncing, setIsSyncing] = useState(false);

  const [usdToAfn, setUsdToAfn] = useState(71.5);
  const [zones, setZones] = useState<MineZone[]>([]);
  const [fleetAssets, setFleetAssets] = useState<FleetAsset[]>([]);
  const [extractionLogs, setExtractionLogs] = useState<ExtractionLog[]>([]);
  const [tickets, setTickets] = useState<WeighbridgeTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [weeklySeries, setWeeklySeries] = useState<DailyProductionPoint[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseStock, setWarehouseStock] = useState<WarehouseStockItem[]>([]);
  const [inventoryTransfers, setInventoryTransfers] = useState<InventoryTransfer[]>([]);
  const [processingBatches, setProcessingBatches] = useState<ProcessingBatch[]>([]);
  const [customers, setCustomers] = useState<CustomerAccount[]>([]);
  const [contracts, setContracts] = useState<TonnageContract[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [financialLedger, setFinancialLedger] = useState<FinancialEntry[]>([]);
  const [mineExpenses, setMineExpenses] = useState<MineExpense[]>([]);
  const [glAccounts, setGlAccounts] = useState<GlAccount[]>([]);
  const [journals, setJournals] = useState<JournalRecord[]>([]);
  const [supplierBills, setSupplierBills] = useState<SupplierBill[]>([]);
  const [qcLabTests, setQcLabTests] = useState<QcLabTest[]>([]);
  const [exportShipments, setExportShipments] = useState<ExportShipment[]>([]);
  const [consumables, setConsumables] = useState<ConsumableItem[]>([]);
  const [governmentObligations, setGovernmentObligations] = useState<GovernmentObligation[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [translationCatalog, setTranslationCatalog] = useState<TranslationCatalog>({ en: {}, fa: {}, ps: {} });
  const [mompRoyalties, setMompRoyalties] = useState<MompRoyaltyAssessment[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<EmployeePayrollRecord[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [ppeIssuances, setPpeIssuances] = useState<PpeIssuance[]>([]);
  const [hseIncidents, setHseIncidents] = useState<HseIncident[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [isLoadingState, setIsLoadingState] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const t = applyTranslationOverrides(TRANSLATIONS[lang], translationCatalog[lang]);
  const t2 = applyTranslationOverrides(PHASE2_TRANSLATIONS[lang], translationCatalog[lang]);
  const uiOverrides = translationCatalog[lang];
  const effectiveOnline = isBrowserOnline && !isOfflineSimulated;

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (jwtToken) h.Authorization = `Bearer ${jwtToken}`;
    return h;
  }, [jwtToken]);

  const persistSession = useCallback((auth: { token: string; role: UserRole; fullName: string }) => {
    sessionStorage.setItem("herat-erp-session", JSON.stringify(auth));
    window.dispatchEvent(new Event("herat-erp-session-change"));
    setShowLogin(false);
  }, []);

  const signOut = useCallback(() => {
    sessionStorage.removeItem("herat-erp-session");
    window.dispatchEvent(new Event("herat-erp-session-change"));
    setActiveTab("dashboard");
    setShowLogin(false);
  }, []);

  const navigateTo = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);
    setIsNavOpen(false);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 2400);
  }, []);

  useEffect(() => {
    document.documentElement.dir = t.dir;
    document.documentElement.lang = lang;
  }, [lang, t.dir]);
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const loadErpState = useCallback(async () => {
    setIsLoadingState(true);
    setLoadError(null);
    const pending = await getPendingQueue();
    setPendingCount(
      pending.tickets.length + pending.extractions.length + pending.attendance.length + pending.hse.length
    );
    if (!jwtToken) { setIsLoadingState(false); return; }
    try {
      const res = await fetch("/api/v1/erp/state", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      if (res.status === 401) {
        sessionStorage.removeItem("herat-erp-session");
        window.dispatchEvent(new Event("herat-erp-session-change"));
        setShowLogin(true);
        return;
      }
      if (!res.ok) throw new Error(t.shell.failedToFetchErpState);
      const data = await res.json();
      setUsdToAfn(data.usdToAfn); setZones(data.zones || []); setFleetAssets(data.fleetAssets || []);
      setWeeklySeries(data.weeklySeries || []); setAuditLogs(data.auditLogs || []);
      if (role && ROLE_PERMISSIONS[role].canViewAuditLogs) {
        const auditResponse = await fetch("/api/v1/audit-logs", { cache: "no-store", headers: { Authorization: `Bearer ${jwtToken}` } });
        if (auditResponse.ok) { const auditData = await auditResponse.json(); setAuditLogs(auditData.auditLogs || []); }
      }
      setWarehouses(data.warehouses || []); setWarehouseStock(data.warehouseStock || []);
      setInventoryTransfers(data.inventoryTransfers || []); setProcessingBatches(data.processingBatches || []);
      setCustomers(data.customers || []); setContracts(data.contracts || []); setInvoices(data.invoices || []);
      setFinancialLedger(data.financialLedger || []); setMineExpenses(data.mineExpenses || []);
      setGlAccounts(data.glAccounts || []); setJournals(data.journals || []); setSupplierBills(data.supplierBills || []);
      setQcLabTests(data.qcLabTests || []); setExportShipments(data.exportShipments || []);
      setConsumables(data.consumables || []); setGovernmentObligations(data.governmentObligations || []);
      if (data.appSettings) setAppSettings(data.appSettings);
      setMompRoyalties(data.mompRoyalties || []); setPayrollRecords(data.payrollRecords || []);
      if (data.translationCatalog) setTranslationCatalog(data.translationCatalog);
      setPpeIssuances(data.ppeIssuances || []);
      setTickets([...pending.tickets, ...(data.weighbridgeTickets || [])]);
      setExtractionLogs([...pending.extractions, ...(data.extractionLogs || [])]);
      setAttendanceRecords([...pending.attendance, ...(data.attendanceRecords || [])]);
      setHseIncidents([...pending.hse, ...(data.hseIncidents || [])]);
    } catch (error) {
      if (effectiveOnline) { setLoadError(error instanceof Error ? error.message : t.shell.couldNotRefreshErpData); }
    } finally { setIsLoadingState(false); }
  }, [effectiveOnline, jwtToken, role, t.shell.couldNotRefreshErpData, t.shell.failedToFetchErpState]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadErpState(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadErpState]);

  const handleSyncQueue = useCallback(async () => {
    if (!effectiveOnline) return;
    const pending = await getPendingQueue();
    const total = pending.tickets.length + pending.extractions.length + pending.attendance.length + pending.hse.length;
    if (total === 0) { setPendingCount(0); return; }
    setIsSyncing(true);
    try {
      const res = await fetch("/api/v1/sync/batch", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ actorRole: role, tickets: pending.tickets, extractions: pending.extractions, attendance: pending.attendance, hse: pending.hse }),
      });
      const result = await responsePayload(res, t.shell.feedback.offlineSyncFailed);
      await clearSyncedQueue(
        Array.isArray(result.syncedTicketSyncIds) ? result.syncedTicketSyncIds as string[] : [],
        Array.isArray(result.syncedExtractionSyncIds) ? result.syncedExtractionSyncIds as string[] : [],
        Array.isArray(result.syncedAttendanceSyncIds) ? result.syncedAttendanceSyncIds as string[] : [],
        Array.isArray(result.syncedHseSyncIds) ? result.syncedHseSyncIds as string[] : []
      );
      await loadErpState();
      showToast(formatTranslationTemplate(t.shell.feedback.reconciledOfflineRecords, { count: total }));
    } finally { setIsSyncing(false); }
  }, [effectiveOnline, role, authHeaders, loadErpState, showToast, t.shell.feedback.offlineSyncFailed, t.shell.feedback.reconciledOfflineRecords]);

  useEffect(() => {
    if (!effectiveOnline || pendingCount === 0) return;
    const timer = window.setTimeout(() => { void handleSyncQueue(); }, 0);
    return () => window.clearTimeout(timer);
  }, [effectiveOnline, pendingCount, handleSyncQueue]);

  async function handleCreateTicket(input: Omit<WeighbridgeTicket, "id" | "ticketNumber" | "netWeightKg" | "qrPayloadHash" | "syncedAt" | "syncState"> & { ticketNumber?: string }) {
    if (!effectiveOnline) {
      const netWeightKg = input.grossWeightKg - input.tareWeightKg;
      const offlineTicket: WeighbridgeTicket = {
        ...input, id: `offline-${input.clientSyncId.slice(0, 8)}`,
        ticketNumber: input.ticketNumber || `KNT-OFF-${Math.floor(1000 + Math.random() * 9000)}`,
        netWeightKg, qrPayloadHash: `OFFLINE-${input.clientSyncId.slice(0, 12).toUpperCase()}`,
        syncState: "PENDING_SYNC",
      };
      await queueOfflineTicket(offlineTicket);
      setTickets((prev) => [offlineTicket, ...prev]);
      setPendingCount((c) => c + 1);
      showToast(t.shell.feedback.ticketSavedOffline);
      return;
    }
    const res = await fetch("/api/v1/weighbridge/tickets", {
      method: "POST", headers: authHeaders(),
      body: JSON.stringify({ ticket: input, actorRole: role }),
    });
    await responsePayload(res, t.shell.feedback.ticketNotIssued);
    await loadErpState();
    showToast(t.shell.feedback.ticketIssued);
  }

  async function handleVoidAction(ticketId: string, action: "REQUEST" | "APPROVE", reason: string) {
    const res = await fetch(`/api/v1/weighbridge/tickets/${ticketId}/void`, {
      method: "POST", headers: authHeaders(),
      body: JSON.stringify({ action, reason, actorName: operatorLabel || "Operator", actorRole: role }),
    });
    await responsePayload(res, t.shell.feedback.voidActionRejected);
    await loadErpState();
    showToast(action === "APPROVE" ? t.shell.feedback.ticketVoidApproved : t.shell.feedback.voidRequested);
  }

  async function handleCreateExtraction(input: Omit<ExtractionLog, "id" | "syncedAt" | "syncState">) {
    if (!effectiveOnline) {
      const offlineLog: ExtractionLog = { ...input, id: `offline-${input.clientSyncId.slice(0, 8)}`, syncState: "PENDING_SYNC" };
      await queueOfflineExtraction(offlineLog);
      setExtractionLogs((prev) => [offlineLog, ...prev]); setPendingCount((c) => c + 1);
      showToast(t.shell.feedback.extractionSavedOffline); return;
    }
    const res = await fetch("/api/v1/extraction-logs", { method: "POST", headers: authHeaders(), body: JSON.stringify({ log: input, actorRole: role }) });
    await responsePayload(res, t.shell.feedback.extractionSaveFailed); await loadErpState(); showToast(t.shell.feedback.extractionRecorded);
  }

  async function handleFleetMaintenance(assetId: string, action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN", downtimeDeltaHrs: number, note: string) {
    const res = await fetch("/api/v1/fleet", { method: "POST", headers: authHeaders(), body: JSON.stringify({ assetId, action, downtimeDeltaHrs, note, actorRole: role, actorName: operatorLabel || "Operator" }) });
    await responsePayload(res, t.shell.feedback.fleetUpdateFailed); await loadErpState(); showToast(formatTranslationTemplate(t.shell.feedback.fleetUpdated, { action }));
  }

  async function handleCreateBatch(batch: Omit<ProcessingBatch, "id" | "batchCode" | "shrinkageMt" | "processedAt">) {
    const res = await fetch("/api/v1/processing", { method: "POST", headers: authHeaders(), body: JSON.stringify({ batch, actorRole: role }) });
    await responsePayload(res, t.shell.feedback.processingBatchFailed); await loadErpState(); showToast(t.shell.feedback.processingBatchRecorded);
  }

  async function handleCreateTransfer(transfer: Omit<InventoryTransfer, "id" | "transferCode" | "createdAt" | "recordedBy">) {
    const res = await fetch("/api/v1/inventory/transfer", { method: "POST", headers: authHeaders(), body: JSON.stringify({ transfer, actorRole: role, actorName: operatorLabel || "Operator" }) });
    await responsePayload(res, t.shell.feedback.inventoryTransferFailed); await loadErpState(); showToast(t.shell.feedback.inventoryTransferRecorded);
  }

  async function handleCreateFinancialEntry(entry: Omit<FinancialEntry, "id" | "amountAfnEquiv" | "recordedAt">) {
    const res = await fetch("/api/v1/finance", { method: "POST", headers: authHeaders(), body: JSON.stringify({ entry, actorRole: role }) });
    await responsePayload(res, t.shell.feedback.financialEntrySaveFailed); await loadErpState(); showToast(t.shell.feedback.settlementPosted);
  }

  async function handleUpdateRoyaltyStatus(royaltyId: string, status: "FILED" | "PAID") {
    const res = await fetch("/api/v1/finance", { method: "PATCH", headers: authHeaders(), body: JSON.stringify({ royaltyId, status, actorName: operatorLabel || "Operator", actorRole: role }) });
    await responsePayload(res, t.shell.feedback.royaltyStatusUpdateFailed); await loadErpState(); showToast(formatTranslationTemplate(t.shell.feedback.royaltyMarked, { status }));
  }

  async function handleRecordInvoicePayment(invoiceId: string, paymentAfn: number) {
    const res = await fetch("/api/v1/contracts", { method: "PATCH", headers: authHeaders(), body: JSON.stringify({ invoiceId, paymentAfn, actorName: operatorLabel || "Operator", actorRole: role }) });
    await responsePayload(res, t.shell.feedback.invoicePaymentSaveFailed); await loadErpState(); showToast(t.shell.feedback.invoiceSettled);
  }

  async function handleCreateHseIncident(incident: Omit<HseIncident, "id" | "reportedAt">) {
    if (!effectiveOnline) {
      const offlineInc: HseIncident = { ...incident, id: `offline-hse-${Date.now()}`, clientSyncId: crypto.randomUUID(), reportedAt: new Date().toISOString(), syncState: "PENDING_SYNC" };
      await queueOfflineHse(offlineInc); setHseIncidents((prev) => [offlineInc, ...prev]); setPendingCount((c) => c + 1);
      showToast(t.shell.feedback.hseReportSavedOffline); return;
    }
    const res = await fetch("/api/v1/hse", { method: "POST", headers: authHeaders(), body: JSON.stringify({ incident, actorRole: role }) });
    await responsePayload(res, t.shell.feedback.hseReportSaveFailed); await loadErpState(); showToast(t.shell.feedback.hseReportLogged);
  }

  async function handleCheckInAttendance(rec: Omit<AttendanceRecord, "id" | "syncState">) {
    if (!effectiveOnline) {
      const offlineAtt: AttendanceRecord = { ...rec, id: `offline-att-${Date.now()}`, syncState: "PENDING_SYNC" };
      await queueOfflineAttendance(offlineAtt); setAttendanceRecords((prev) => [offlineAtt, ...prev]); setPendingCount((c) => c + 1);
      showToast(t.shell.feedback.attendanceQueuedOffline); return;
    }
    const res = await fetch("/api/v1/attendance", { method: "POST", headers: authHeaders(), body: JSON.stringify({ attendance: rec, actorRole: role }) });
    await responsePayload(res, t.shell.feedback.attendanceSaveFailed); await loadErpState(); showToast(t.shell.feedback.attendanceLogged);
  }

  async function handleIssuePpe(rec: Omit<PpeIssuance, "id" | "inspector">) {
    const res = await fetch("/api/v1/attendance", { method: "POST", headers: authHeaders(), body: JSON.stringify({ ppe: rec, actorRole: role, actorName: operatorLabel || "Operator" }) });
    await responsePayload(res, t.shell.feedback.ppeIssuanceSaveFailed); await loadErpState(); showToast(t.shell.feedback.ppeIssuanceRecorded);
  }

  function handleExportWorkbook() {
    exportErpWorkbookXlsx({ tickets, extractionLogs, warehouseStock, financialLedger, mompRoyalties, payrollRecords, hseIncidents });
    showToast(t.shell.feedback.workbookExported);
  }

  async function runOperation(action: string, body: Record<string, unknown>) {
    const res = await fetch("/api/v1/operations", { method: "POST", headers: authHeaders(), body: JSON.stringify({ action, ...body }) });
    const data = await responsePayload(res, t.shell.feedback.saveFailed);
    showToast(typeof data.message === "string" ? data.message : t.shell.feedback.saved);
    await loadErpState();
  }

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/v1/settings", { headers: authHeaders(), cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || t.shell.feedback.settingsLoadFailed);
    return data;
  }, [authHeaders, t.shell.feedback.settingsLoadFailed]);

  const saveSettings = useCallback(async (body: Record<string, unknown>) => {
    const res = await fetch("/api/v1/settings", { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
    const data = await res.json();
    return res.ok ? null : data.error || t.shell.feedback.settingsSaveFailed;
  }, [authHeaders, t.shell.feedback.settingsSaveFailed]);

  const perms = role ? ROLE_PERMISSIONS[role] : null;

  const canAccessTab = (tab: ActiveTab) => {
    if (!role || !perms) return tab === "dashboard";
    switch (tab) {
      case "dashboard": return true;
      case "weighbridge": return perms.canCreateWeighbridge;
      case "extraction": return perms.canCreateExtractionLog;
      case "processing": return perms.canManageProcessing || perms.canManageInventory;
      case "qc": return perms.canManageProcessing;
      case "stores": return perms.canManageInventory;
      case "exports": return perms.canCreateWeighbridge || perms.canManageFinance;
      case "finance": case "sales": case "customers": case "accounting": case "expenses": case "suppliers": case "obligations": return perms.canViewFinancials;
      case "reports": return perms.canViewFinancials;
      case "settings": return role === "MINE_OWNER";
      case "hr_hse": return perms.canManagePayroll || perms.canLogHse;
      case "audit": return perms.canViewAuditLogs;
      default: return false;
    }
  };

  const navLabel: Record<ActiveTab, string> = {
    dashboard: t.nav.dashboard, weighbridge: t.nav.weighbridge, extraction: t.nav.extraction,
    processing: t.nav.processing, finance: t.nav.finance, sales: t.nav.sales, customers: t.nav.customers,
    qc: t.nav.qc, stores: t.nav.stores, exports: t.nav.exports, accounting: t.nav.accounting,
    expenses: t.nav.expenses, suppliers: t.nav.suppliers, obligations: t.nav.obligations,
    reports: t.nav.reports, settings: t.nav.settings, hr_hse: t.nav.hrHse, audit: t.nav.auditLogs,
  };
  const navIcon: Record<ActiveTab, React.ReactNode> = {
    dashboard: <LayoutDashboard className="h-4 w-4" />,
    weighbridge: <Scale className="h-4 w-4" />,
    extraction: <Mountain className="h-4 w-4" />,
    processing: <Factory className="h-4 w-4" />,
    finance: <Landmark className="h-4 w-4" />,
    sales: <ClipboardList className="h-4 w-4" />,
    customers: <Users className="h-4 w-4" />,
    accounting: <BookOpen className="h-4 w-4" />,
    expenses: <Receipt className="h-4 w-4" />,
    suppliers: <Handshake className="h-4 w-4" />,
    obligations: <Building2 className="h-4 w-4" />,
    reports: <BarChart3 className="h-4 w-4" />,
    settings: <Settings className="h-4 w-4" />,
    hr_hse: <HardHat className="h-4 w-4" />,
    audit: <ShieldCheck className="h-4 w-4" />,
    qc: <TestTube2 className="h-4 w-4" />,
    stores: <Package className="h-4 w-4" />,
    exports: <Truck className="h-4 w-4" />,
  };
  const persistNavigationOrder = (order: NavigationOrder) => {
    const raw = JSON.stringify(order);
    if (!saveNavigationOrderSnapshot(raw)) showToast(t.shell.navigationOrderSaveFailed);
  };
  const reorderNavigationItem = (
    sectionId: NavigationSectionId,
    item: ActiveTab,
    target: ActiveTab,
    placement: NavigationPlacement,
  ) => {
    const nextOrder = moveNavigationItem(navigationOrder, sectionId, item, target, placement);
    if (nextOrder === navigationOrder) return;

    persistNavigationOrder(nextOrder);
    const visibleItems = nextOrder[sectionId].filter(canAccessTab);
    setNavigationAnnouncement(formatTranslationTemplate(t.shell.navigationItemMoved, {
      item: navLabel[item],
      position: visibleItems.indexOf(item) + 1,
    }));
  };
  const renderNavigationSection = (sectionId: NavigationSectionId, label: string, navClassName: string) => {
    const visibleItems = navigationOrder[sectionId].filter(canAccessTab);
    return (
      <React.Fragment key={sectionId}>
        <div className="nav-section-label">{label}</div>
        <nav className={navClassName} aria-label={label}>
          {visibleItems.map((tab, index) => (
            <NavBtn
              key={tab}
              active={activeTab === tab}
              onClick={() => navigateTo(tab)}
              icon={navIcon[tab]}
              label={navLabel[tab]}
              reorderLabel={formatTranslationTemplate(t.shell.reorderNavigationItem, { item: navLabel[tab] })}
              tab={tab}
              sectionId={sectionId}
              previousTab={visibleItems[index - 1]}
              nextTab={visibleItems[index + 1]}
              canReorder={visibleItems.length > 1}
              isDragging={draggedNavigationItem?.sectionId === sectionId && draggedNavigationItem.tab === tab}
              isDropEnabled={draggedNavigationItem?.sectionId === sectionId}
              dropIndicator={dropTarget?.sectionId === sectionId && dropTarget.tab === tab ? dropTarget.placement : undefined}
              onDragStart={() => setDraggedNavigationItem({ sectionId, tab })}
              onDragOver={(placement) => {
                if (draggedNavigationItem?.tab !== tab) setDropTarget({ sectionId, tab, placement });
              }}
              onDrop={(placement) => {
                const draggedItem = draggedNavigationItem;
                if (draggedItem?.sectionId === sectionId) {
                  reorderNavigationItem(sectionId, draggedItem.tab, tab, placement);
                }
                setDraggedNavigationItem(null);
                setDropTarget(null);
              }}
              onDragEnd={() => {
                setDraggedNavigationItem(null);
                setDropTarget(null);
              }}
              onKeyboardMove={(direction) => {
                const target = direction < 0 ? visibleItems[index - 1] : visibleItems[index + 1];
                if (target) reorderNavigationItem(sectionId, tab, target, direction < 0 ? "before" : "after");
              }}
            />
          ))}
        </nav>
      </React.Fragment>
    );
  };
  const activeLabel = navLabel[activeTab];

  return (
    <UiLanguage.Provider value={lang}>
    <UiTextOverrides.Provider value={uiOverrides}>
    <DataTableLocale.Provider value={lang}>
    <DataTableTranslationOverrides.Provider value={translationCatalog[lang]}>
    <div className="erp-shell">
      {/* Sidebar */}
      <aside className={`erp-sidebar no-print ${isNavOpen ? "mobile-open" : ""}`}>
        {/* Brand */}
        <div className="flex items-center gap-3 px-1 mb-6">
          <div className="brand-mark">HS</div>
          <div className="min-w-0">
            <div className="font-semibold text-[14px] leading-tight truncate">{t.brandName}</div>
            <div className="mono text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>{t.brandSub}</div>
          </div>
        </div>

        {renderNavigationSection("operations", t.shell.operations, "flex flex-col gap-0.5 mb-1")}
        {renderNavigationSection("financeGovernance", t.shell.financeGovernance, "flex flex-col gap-0.5 mb-4")}
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{navigationAnnouncement}</div>

        {/* Connection status */}
        <div className="mt-auto pt-3 space-y-3">
          <button onClick={() => setShowLogin(true)} className="btn w-full justify-center text-xs">
            <KeyRound className="h-3.5 w-3.5" />
            {jwtToken ? formatTranslationTemplate(t.shell.jwtSessionLabel, { name: operatorLabel ?? "" }) : t.shell.operatorJwtSignIn}
          </button>

          <div className="surface p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{t.shell.siteSyncLink}</span>
              {effectiveOnline ? <span className="pulse-dot" /> : <span className="w-2 h-2 rounded-full bg-amber-400" />}
            </div>
            <div className={`text-xs font-semibold ${effectiveOnline ? "text-emerald-400" : "text-amber-400"}`}>
              {effectiveOnline ? t.topbar.online : t.topbar.offlineSite}
            </div>
            <div className="flex items-center justify-between pt-2 text-[11px]" style={{ borderTop: "1px solid var(--border-hair)" }}>
              <span style={{ color: "var(--text-muted)" }}>{t.topbar.simulateOffline}</span>
              <button
                onClick={() => {
                  setIsOfflineSimulated((v) => !v);
                  showToast(!isOfflineSimulated ? t.shell.offlineModeEnabled : t.shell.reconnectedToCentralServer);
                }}
                className={`toggle ${isOfflineSimulated ? "on" : ""}`}
                aria-label={t.shell.simulateOfflineLabel}
              />
            </div>
          </div>
        </div>
      </aside>

      {isNavOpen && (
        <button type="button" className="mobile-nav-scrim no-print" aria-label={t.shell.closeNavigation} onClick={() => setIsNavOpen(false)} />
      )}

      {/* Main Area */}
      <div className="flex flex-col min-w-0">
        <header
          className="h-auto min-h-12 py-2.5 px-5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20 no-print"
          style={{ background: "var(--bg-main)", borderBottom: "1px solid var(--border-hair)" }}
        >
          <div className="flex items-center gap-2 text-xs min-w-0">
            <button type="button" className="btn btn-icon mobile-menu-button" aria-label={isNavOpen ? t.shell.closeNavigation : t.shell.openNavigation} onClick={() => setIsNavOpen((open) => !open)}>
              {isNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <span style={{ color: "var(--text-muted)" }}>{t.brandName}</span>
            <span style={{ color: "var(--text-muted)" }}>/</span>
            <span className="font-medium">{activeLabel}</span>
            {pendingCount > 0 && (
              <button onClick={handleSyncQueue} disabled={!effectiveOnline || isSyncing} className="btn btn-primary py-1 px-2.5 text-xs ms-2">
                <RefreshCw className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`} />
                {isSyncing ? t.topbar.syncing : `${t.topbar.syncNow} (${pendingCount})`}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="chip text-xs">{role ? t.roles[role] : t.shell.signedOut}</span>
            {role ? (
              <button type="button" onClick={signOut} className="btn py-1 px-2.5 text-xs">{t.shell.signOut}</button>
            ) : (
              <button type="button" onClick={() => setShowLogin(true)} className="btn btn-primary py-1 px-2.5 text-xs">
                <KeyRound className="h-3 w-3" /> {t.shell.signIn}
              </button>
            )}
            <div className="inline-flex p-0.5 rounded-lg gap-0.5" style={{ background: "var(--bg-input)", border: "1px solid var(--border-hair)" }}>
              <button onClick={() => setCurrency("AFN")} className={`chip py-1 px-2 ${currency === "AFN" ? "active" : ""}`}>AFN ؋</button>
              <button onClick={() => setCurrency("USD")} className={`chip py-1 px-2 ${currency === "USD" ? "active" : ""}`}>USD $</button>
            </div>
            <div className="inline-flex p-0.5 rounded-lg gap-0.5" style={{ background: "var(--bg-input)", border: "1px solid var(--border-hair)" }}>
              <button onClick={() => setLang("en")} className={`chip py-1 px-2 ${lang === "en" ? "active" : ""}`}>EN</button>
              <button onClick={() => setLang("fa")} className={`chip py-1 px-2 ${lang === "fa" ? "active" : ""}`}>دری</button>
              <button onClick={() => setLang("ps")} className={`chip py-1 px-2 ${lang === "ps" ? "active" : ""}`}>پښتو</button>
            </div>
            <button onClick={() => { const next = theme === "dark" ? "light" : "dark"; setTheme(next); showToast(formatTranslationTemplate(t.shell.switchedTheme, { theme: next === "dark" ? t.shell.darkTheme : t.shell.lightTheme })); }} className="btn btn-icon" title={t.shell.toggleTheme}>
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        <main className="p-5 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto flex-1">
          {role && isLoadingState && (
            <div className="surface px-4 py-3 mb-4 flex items-center gap-2 text-xs" role="status">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>{t.shell.refreshingMineData}</span>
            </div>
          )}
          {role && loadError && (
            <div className="surface px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3 text-xs border-rose-400/30" role="alert">
              <span className="text-rose-300">{loadError}</span>
              <button type="button" className="btn btn-danger py-1 px-2.5" onClick={() => void loadErpState()}>{t.shell.tryAgain}</button>
            </div>
          )}
          {!role ? (
            <div className="surface p-8 text-sm">
              <div className="flex items-start gap-4">
                <ShieldCheck className="h-6 w-6 mt-0.5 shrink-0" />
                <div>
                  <h1 className="font-semibold text-base">{t.shell.signInToContinue}</h1>
                  <p className="mt-1" style={{ color: "var(--text-secondary)" }}>{t.shell.approvedOperatorAccount}</p>
                  <button type="button" className="btn btn-primary mt-4" onClick={() => setShowLogin(true)}><KeyRound className="h-3.5 w-3.5" />{t.shell.openSecureSignIn}</button>
                </div>
              </div>
            </div>
          ) : null}
          {role && activeTab === "dashboard" && (
            <ExecutiveDashboard t={t} lang={lang} currency={currency} usdToAfn={usdToAfn} role={role} zones={zones} extractionLogs={extractionLogs} tickets={tickets} weeklySeries={weeklySeries} royaltyRateAfnPerMt={appSettings.mompRoyaltyRateAfnPerMt} />
          )}
          {role && activeTab === "weighbridge" && (
            <WeighbridgeModule t={t} lang={lang} currency={currency} usdToAfn={usdToAfn} role={role} tickets={tickets} customers={customers} zones={zones} scaleDeviceId={appSettings.scaleDeviceId} onCreateTicket={handleCreateTicket} onVoidAction={handleVoidAction} />
          )}
          {role && activeTab === "extraction" && (
            <ExtractionModule t={t} lang={lang} role={role} zones={zones} fleetAssets={fleetAssets} extractionLogs={extractionLogs} onCreateExtraction={handleCreateExtraction} onFleetMaintenance={handleFleetMaintenance} />
          )}
          {role && activeTab === "processing" && (
            <ProcessingInventoryModule t={t} t2={t2} lang={lang} role={role} warehouses={warehouses} warehouseStock={warehouseStock} tickets={tickets} inventoryTransfers={inventoryTransfers} processingBatches={processingBatches} onCreateBatch={handleCreateBatch} onCreateTransfer={handleCreateTransfer} />
          )}
          {role && activeTab === "settings" && (
            <SettingsModule t={t} t2={t2} role={role} lang={lang} onLanguageChange={setLang} loadSettings={loadSettings} saveSettings={saveSettings} onChanged={loadErpState} />
          )}
          {role && activeTab === "reports" && (
            <ReportsModule t={t} t2={t2} role={role} tickets={tickets} customers={customers} mineExpenses={mineExpenses} />
          )}
          {role && perms && isParityTab(activeTab) && (
            <ParityPage t={t} t2={t2} tab={activeTab} canFinance={perms.canManageFinance} canProcess={perms.canManageProcessing} canInventory={perms.canManageInventory} canExport={perms.canCreateWeighbridge || perms.canManageFinance} customers={customers} contracts={contracts} invoices={invoices} tickets={tickets} zones={zones} glAccounts={glAccounts} journals={journals} supplierBills={supplierBills} qcLabTests={qcLabTests} exportShipments={exportShipments} consumables={consumables} governmentObligations={governmentObligations} mineExpenses={mineExpenses} onRun={runOperation} />
          )}
          {role && activeTab === "finance" && (
            <FinanceSalesModule t={t} t2={t2} currency={currency} usdToAfn={usdToAfn} role={role} customers={customers} contracts={contracts} invoices={invoices} financialLedger={financialLedger} mompRoyalties={mompRoyalties} onCreateEntry={handleCreateFinancialEntry} onUpdateRoyaltyStatus={handleUpdateRoyaltyStatus} onRecordInvoicePayment={handleRecordInvoicePayment} onExportCsv={handleExportWorkbook} />
          )}
          {role && perms && activeTab === "hr_hse" && (
            <div className="space-y-5">
              <LaborDesk t2={t2} records={payrollRecords} zones={zones} canPayroll={perms.canManagePayroll} canFinance={perms.canManageFinance} onRun={runOperation} />
              <HrHseModule t={t} t2={t2} currency={currency} usdToAfn={usdToAfn} role={role} zones={zones} payrollRecords={payrollRecords} attendanceRecords={attendanceRecords} ppeIssuances={ppeIssuances} hseIncidents={hseIncidents} onCreateIncident={handleCreateHseIncident} onCheckInAttendance={handleCheckInAttendance} onIssuePpe={handleIssuePpe} />
            </div>
          )}
          {role && activeTab === "audit" && (
            <AuditLogModule t={t} role={role} logs={auditLogs} />
          )}
        </main>
      </div>

      {(showLogin || !jwtToken) && (
        <LoginModal text={t.login} canClose={Boolean(jwtToken)} onClose={() => setShowLogin(false)} onSuccess={(auth) => { persistSession(auth); showToast(formatTranslationTemplate(t.shell.signedInAs, { name: auth.fullName })); }} />
      )}

      {toastMsg && (
        <div className="fixed bottom-5 end-5 z-50 surface px-3.5 py-2 text-xs font-medium shadow-xl modal-card">
          {toastMsg}
        </div>
      )}
    </div>
    </DataTableTranslationOverrides.Provider>
    </DataTableLocale.Provider>
    </UiTextOverrides.Provider>
    </UiLanguage.Provider>
  );
}

function NavBtn({
  active,
  onClick,
  icon,
  label,
  reorderLabel,
  tab,
  sectionId,
  previousTab,
  nextTab,
  canReorder,
  isDragging,
  isDropEnabled,
  dropIndicator,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onKeyboardMove,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  reorderLabel: string;
  tab: ActiveTab;
  sectionId: NavigationSectionId;
  previousTab?: ActiveTab;
  nextTab?: ActiveTab;
  canReorder: boolean;
  isDragging: boolean;
  isDropEnabled: boolean;
  dropIndicator?: NavigationPlacement;
  onDragStart: () => void;
  onDragOver: (placement: NavigationPlacement) => void;
  onDrop: (placement: NavigationPlacement) => void;
  onDragEnd: () => void;
  onKeyboardMove: (direction: -1 | 1) => void;
}) {
  const dropPlacement = (clientY: number, top: number, height: number): NavigationPlacement =>
    clientY < top + height / 2 ? "before" : "after";

  return (
    <div
      className={`nav-item-row ${isDragging ? "dragging" : ""} ${dropIndicator ? `drop-${dropIndicator}` : ""}`}
      onDragOver={(event) => {
        if (!isDropEnabled) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const rect = event.currentTarget.getBoundingClientRect();
        onDragOver(dropPlacement(event.clientY, rect.top, rect.height));
      }}
      onDrop={(event) => {
        if (!isDropEnabled) return;
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        onDrop(dropPlacement(event.clientY, rect.top, rect.height));
      }}
    >
      <button type="button" onClick={onClick} className={`nav-item ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
        {icon}
        <span className="truncate">{label}</span>
      </button>
      <button
        type="button"
        className="nav-reorder-handle"
        draggable={canReorder}
        disabled={!canReorder}
        aria-label={reorderLabel}
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        title={reorderLabel}
        onKeyDown={(event) => {
          if (!event.altKey) return;
          if (event.key === "ArrowUp" && previousTab) {
            event.preventDefault();
            onKeyboardMove(-1);
          } else if (event.key === "ArrowDown" && nextTab) {
            event.preventDefault();
            onKeyboardMove(1);
          }
        }}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", `${sectionId}:${tab}`);
          onDragStart();
        }}
        onDragEnd={onDragEnd}
      >
        <GripVertical className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
