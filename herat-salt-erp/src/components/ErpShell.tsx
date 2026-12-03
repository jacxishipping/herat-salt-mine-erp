"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DataTableLocale } from "@/components/DataTable";
import {
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  Factory,
  HardHat,
  Handshake,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Moon,
  Menu,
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
  X,
} from "lucide-react";
import {
  AppSettings,
  AttendanceRecord,
  AuditLogEntry,
  CurrencyCode,
  ConsumableItem,
  CustomerAccount,
  DEFAULT_APP_SETTINGS,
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
import { Dialog } from "@/components/Dialog";
import { UiLanguage } from "@/components/AsyncForm";
import { UI_TEXT } from "@/lib/ui-text";
import { normalizeTableText } from "@/lib/data-table";
import { tabFromHash, type ActiveTab } from "@/lib/navigation";
import { clientFetch, responseError } from "@/lib/client-request";
import { applyTranslationOverrides } from "@/lib/runtime-translations";

const NavigationSearch = createContext("");

export function ErpShell() {
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  return hydrated ? <ErpClientShell /> : null;
}

function subscribeToHydration() {
  return () => {};
}

function ErpClientShell() {
  const [savedSession] = useState(() => {
    try {
      const raw = sessionStorage.getItem("herat-erp-session");
      if (!raw) return null;
      const saved = JSON.parse(raw) as { token: string; role: UserRole; fullName: string };
      return saved.token && saved.role in ROLE_PERMISSIONS ? saved : null;
    } catch {
      return null;
    }
  });
  const [theme, setTheme] = useState<"dark" | "light">(() => localStorage.getItem("herat-erp-theme") === "light" ? "light" : "dark");
  const [lang, setLang] = useState<LangCode>(() => {
    const saved = localStorage.getItem("herat-erp-language");
    return saved === "fa" || saved === "ps" ? saved : "en";
  });
  const [currency, setCurrency] = useState<CurrencyCode>("AFN");
  const [role, setRole] = useState<UserRole | null>(savedSession?.role ?? null);
  const [jwtToken, setJwtToken] = useState<string | null>(savedSession?.token ?? null);
  const [operatorLabel, setOperatorLabel] = useState<string | null>(savedSession?.fullName ?? null);
  const [showLogin, setShowLogin] = useState(!savedSession);
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => tabFromHash(window.location.hash));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [navigationQuery, setNavigationQuery] = useState("");
  const mainRef = useRef<HTMLElement>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [connection, setConnection] = useState<"checking" | "connected" | "local" | "degraded" | "unreachable">("checking");
  const loadSequence = useRef(0);

  const [isOfflineSimulated, setIsOfflineSimulated] = useState(false);
  const [isBrowserOnline, setIsBrowserOnline] = useState(() => navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const syncInFlight = useRef(false);

  const [usdToAfn, setUsdToAfn] = useState(71.5);
  const [zones, setZones] = useState<MineZone[]>([]);
  const [fleetAssets, setFleetAssets] = useState<FleetAsset[]>([]);
  const [extractionLogs, setExtractionLogs] = useState<ExtractionLog[]>([]);
  const [tickets, setTickets] = useState<WeighbridgeTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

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

  const t = applyTranslationOverrides(TRANSLATIONS[lang], translationCatalog[lang]);
  const t2 = applyTranslationOverrides(PHASE2_TRANSLATIONS[lang], translationCatalog[lang]);
  const ui = applyTranslationOverrides(UI_TEXT[lang], translationCatalog[lang]);
  const effectiveOnline = isBrowserOnline && !isOfflineSimulated;

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (jwtToken) h.Authorization = `Bearer ${jwtToken}`;
    return h;
  }, [jwtToken]);

  const persistSession = useCallback(
    (auth: { token: string; role: UserRole; fullName: string }) => {
      sessionStorage.setItem("herat-erp-session", JSON.stringify(auth));
      setHasLoaded(false);
      setLoadError(null);
      setOperationError(null);
      setJwtToken(auth.token);
      setRole(auth.role);
      setOperatorLabel(auth.fullName);
      setShowLogin(false);
    },
    []
  );

  const signOut = useCallback(() => {
    sessionStorage.removeItem("herat-erp-session");
    window.location.reload();
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMsg(msg);
    toastTimer.current = setTimeout(() => setToastMsg(null), 5000);
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    const navigate = () => {
      setActiveTab(tabFromHash(window.location.hash));
      setDrawerOpen(false);
      requestAnimationFrame(() => mainRef.current?.focus());
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 901px)");
    const close = () => { if (media.matches) setDrawerOpen(false); };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);

  useEffect(() => {
    document.title = `${navTitle(activeTab, lang)} | Herat Salt ERP`;
  }, [activeTab, lang]);

  useEffect(() => {
    if (!effectiveOnline) return;
    let cancelled = false;
    let inFlight = false;
    const check = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await clientFetch("/api/v1/health", { cache: "no-store" });
        if (!response.ok) throw new Error(`Health check failed (${response.status})`);
        const health = await response.json();
        if (!cancelled) setConnection(health.status !== "OK" || health.database?.error ? "degraded" : health.database?.connected ? "connected" : "local");
      } catch {
        if (!cancelled) setConnection("unreachable");
      } finally { inFlight = false; }
    };
    const initial = setTimeout(() => { setConnection("checking"); void check(); }, 0);
    const interval = setInterval(check, 30_000);
    return () => { cancelled = true; clearTimeout(initial); clearInterval(interval); };
  }, [effectiveOnline]);

  useEffect(() => {
    document.documentElement.dir = t.dir;
    document.documentElement.lang = lang;
  }, [lang, t.dir]);

  const changeLanguage = useCallback((next: LangCode) => {
    setLang(next);
    localStorage.setItem("herat-erp-language", next);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("herat-erp-theme", theme);
  }, [theme]);

  const loadErpState = useCallback(async () => {
    const sequence = ++loadSequence.current;
    if (!jwtToken) return;
    setIsLoading(true);
    try {
      const pending = await getPendingQueue();
      if (sequence !== loadSequence.current) return;
      setPendingCount(
        pending.tickets.length +
          pending.extractions.length +
          pending.attendance.length +
          pending.hse.length
      );
      if (!effectiveOnline) throw new Error(ui.offline);
      const res = await clientFetch("/api/v1/erp/state", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      if (sequence !== loadSequence.current) return;
      if (res.status === 401) {
        sessionStorage.removeItem("herat-erp-session");
        setJwtToken(null);
        setRole(null);
        setOperatorLabel(null);
        setShowLogin(true);
        setHasLoaded(false);
        setLoadError(ui.expired);
        return;
      }
      if (!res.ok) throw new Error(await responseError(res, lang));
      const data = await res.json();
      if (sequence !== loadSequence.current) return;
      setUsdToAfn(data.usdToAfn);
      setZones(data.zones || []);
      setFleetAssets(data.fleetAssets || []);
      setAuditLogs(data.auditLogs || []);
      setWarehouses(data.warehouses || []);
      setWarehouseStock(data.warehouseStock || []);
      setInventoryTransfers(data.inventoryTransfers || []);
      setProcessingBatches(data.processingBatches || []);
      setCustomers(data.customers || []);
      setContracts(data.contracts || []);
      setInvoices(data.invoices || []);
      setFinancialLedger(data.financialLedger || []);
      setMineExpenses(data.mineExpenses || []);
      setGlAccounts(data.glAccounts || []);
      setJournals(data.journals || []);
      setSupplierBills(data.supplierBills || []);
      setQcLabTests(data.qcLabTests || []);
      setExportShipments(data.exportShipments || []);
      setConsumables(data.consumables || []);
      setGovernmentObligations(data.governmentObligations || []);
      if (data.appSettings) setAppSettings(data.appSettings);
      if (data.translationCatalog) setTranslationCatalog(data.translationCatalog);
      setMompRoyalties(data.mompRoyalties || []);
      setPayrollRecords(data.payrollRecords || []);
      setPpeIssuances(data.ppeIssuances || []);

      setTickets([...pending.tickets, ...(data.weighbridgeTickets || [])]);
      setExtractionLogs([...pending.extractions, ...(data.extractionLogs || [])]);
      setAttendanceRecords([...pending.attendance, ...(data.attendanceRecords || [])]);
      setHseIncidents([...pending.hse, ...(data.hseIncidents || [])]);
      setHasLoaded(true);
      setLoadedAt(new Date().toISOString());
      setLoadError(null);
    } catch (error) {
      if (sequence === loadSequence.current) setLoadError(`${ui.loadFailed} ${error instanceof Error ? error.message : ""}`);
    } finally {
      if (sequence === loadSequence.current) setIsLoading(false);
    }
  }, [jwtToken, effectiveOnline, lang, ui]);

  useEffect(() => {
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const initialLoad = setTimeout(loadErpState, 0);
    return () => {
      clearTimeout(initialLoad);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      loadSequence.current += 1;
    };
  }, [loadErpState]);

  const handleSyncQueue = useCallback(async () => {
    if (!effectiveOnline || !jwtToken || syncInFlight.current) return;
    syncInFlight.current = true;
    setSyncError(null);
    try {
      const pending = await getPendingQueue();
      const total =
        pending.tickets.length +
        pending.extractions.length +
        pending.attendance.length +
        pending.hse.length;
      if (total === 0) {
        setPendingCount(0);
        return;
      }

      setIsSyncing(true);
      const res = await clientFetch("/api/v1/sync/batch", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          actorRole: role,
          tickets: pending.tickets,
          extractions: pending.extractions,
          attendance: pending.attendance,
          hse: pending.hse,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Offline synchronization failed.");
      await clearSyncedQueue(
        result.syncedTicketSyncIds,
        result.syncedExtractionSyncIds,
        result.syncedAttendanceSyncIds,
        result.syncedHseSyncIds
      );
      await loadErpState();
      const synced = result.syncedTicketSyncIds.length + result.syncedExtractionSyncIds.length + result.syncedAttendanceSyncIds.length + result.syncedHseSyncIds.length;
      showToast(`Reconciled ${synced} offline record(s)${result.skipped.length ? "; some records need a different role" : ""}`);
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : ui.syncFailed);
    } finally {
      syncInFlight.current = false;
      setIsSyncing(false);
    }
  }, [effectiveOnline, jwtToken, role, authHeaders, loadErpState, showToast, ui]);

  useEffect(() => {
    if (effectiveOnline && pendingCount > 0) {
      const initial = setTimeout(handleSyncQueue, 0);
      const retry = setInterval(handleSyncQueue, 30_000);
      return () => {
        clearTimeout(initial);
        clearInterval(retry);
      };
    }
  }, [effectiveOnline, pendingCount, handleSyncQueue]);

  const loadSettings = useCallback(async () => {
    const res = await clientFetch("/api/v1/settings", { headers: authHeaders(), cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load settings");
    return data;
  }, [authHeaders]);

  async function handleCreateTicket(
    input: Omit<
      WeighbridgeTicket,
      | "id"
      | "ticketNumber"
      | "netWeightKg"
      | "qrPayloadHash"
      | "syncedAt"
      | "syncState"
    > & { ticketNumber?: string }
  ) {
    if (!effectiveOnline) {
      const netWeightKg = input.grossWeightKg - input.tareWeightKg;
      const offlineTicket: WeighbridgeTicket = {
        ...input,
        id: `offline-${input.clientSyncId.slice(0, 8)}`,
        ticketNumber: input.ticketNumber || `KNT-OFF-${Math.floor(1000 + Math.random() * 9000)}`,
        netWeightKg,
        qrPayloadHash: `OFFLINE-${input.clientSyncId.slice(0, 12).toUpperCase()}`,
        syncState: "PENDING_SYNC",
      };
      await queueOfflineTicket(offlineTicket);
      setTickets((prev) => [offlineTicket, ...prev]);
      setPendingCount((c) => c + 1);
      showToast("Saved ticket to IndexedDB offline queue");
      return;
    }

    const res = await clientFetch("/api/v1/weighbridge/tickets", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ ticket: input, actorRole: role }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Ticket was not issued");
    await loadErpState();
    showToast("Weighbridge ticket issued & QR sealed");
  }

  async function handleVoidAction(
    ticketId: string,
    action: "REQUEST" | "APPROVE",
    reason: string
  ) {
    const res = await clientFetch(`/api/v1/weighbridge/tickets/${ticketId}/void`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        action,
        reason,
        actorName: operatorLabel || "Operator",
        actorRole: role,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Void action rejected");
    await loadErpState();
    showToast(action === "APPROVE" ? "Ticket void approved" : "Void requested");
  }

  async function handleCreateExtraction(
    input: Omit<ExtractionLog, "id" | "syncedAt" | "syncState">
  ) {
    if (!effectiveOnline) {
      const offlineLog: ExtractionLog = {
        ...input,
        id: `offline-${input.clientSyncId.slice(0, 8)}`,
        syncState: "PENDING_SYNC",
      };
      await queueOfflineExtraction(offlineLog);
      setExtractionLogs((prev) => [offlineLog, ...prev]);
      setPendingCount((c) => c + 1);
      showToast("Saved extraction log to offline IndexedDB");
      return;
    }

    const res = await clientFetch("/api/v1/extraction-logs", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ log: input, actorRole: role }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("Shift extraction log recorded");
  }

  async function handleFleetMaintenance(
    assetId: string,
    action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN",
    downtimeDeltaHrs: number,
    note: string
  ) {
    const res = await clientFetch("/api/v1/fleet", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        assetId,
        action,
        downtimeDeltaHrs,
        note,
        actorRole: role,
        actorName: operatorLabel || "Operator",
      }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast(`Fleet updated: ${action}`);
  }

  async function handleCreateBatch(
    batch: Omit<ProcessingBatch, "id" | "batchCode" | "shrinkageMt" | "processedAt">
  ) {
    const res = await clientFetch("/api/v1/processing", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ batch, actorRole: role }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("Processing batch recorded & stockpile updated");
  }

  async function handleCreateTransfer(
    transfer: Omit<InventoryTransfer, "id" | "transferCode" | "createdAt" | "recordedBy">
  ) {
    const res = await clientFetch("/api/v1/inventory/transfer", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        transfer,
        actorRole: role,
        actorName: operatorLabel || "Operator",
      }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("Inventory transfer / shrinkage recorded");
  }

  async function handleCreateFinancialEntry(
    entry: Omit<FinancialEntry, "id" | "amountAfnEquiv" | "recordedAt">
  ) {
    const res = await clientFetch("/api/v1/finance", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ entry, actorRole: role }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("Settlement posted to financial ledger");
  }

  async function handleUpdateRoyaltyStatus(
    royaltyId: string,
    status: "FILED" | "PAID"
  ) {
    const res = await clientFetch("/api/v1/finance", {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({
        royaltyId,
        status,
        actorName: operatorLabel || "Operator",
        actorRole: role,
      }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast(`MoMP Royalty marked ${status}`);
  }

  async function handleRecordInvoicePayment(
    invoiceId: string,
    paymentAfn: number
  ) {
    const res = await clientFetch("/api/v1/contracts", {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({
        invoiceId,
        paymentAfn,
        actorName: operatorLabel || "Operator",
        actorRole: role,
      }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("Invoice balance settled");
  }

  async function handleCreateHseIncident(
    incident: Omit<HseIncident, "id" | "reportedAt">
  ) {
    if (!effectiveOnline) {
      const offlineInc: HseIncident = {
        ...incident,
        id: `offline-hse-${Date.now()}`,
        clientSyncId: crypto.randomUUID(),
        reportedAt: new Date().toISOString(),
        syncState: "PENDING_SYNC",
      };
      await queueOfflineHse(offlineInc);
      setHseIncidents((prev) => [offlineInc, ...prev]);
      setPendingCount((c) => c + 1);
      showToast("Saved HSE report to offline IndexedDB");
      return;
    }

    const res = await clientFetch("/api/v1/hse", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ incident, actorRole: role }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("HSE safety report logged");
  }

  async function handleCheckInAttendance(
    rec: Omit<AttendanceRecord, "id" | "syncState">
  ) {
    if (!effectiveOnline) {
      const offlineAtt: AttendanceRecord = {
        ...rec,
        id: `offline-att-${Date.now()}`,
        syncState: "PENDING_SYNC",
      };
      await queueOfflineAttendance(offlineAtt);
      setAttendanceRecords((prev) => [offlineAtt, ...prev]);
      setPendingCount((c) => c + 1);
      showToast("Biometric check-in queued offline");
      return;
    }

    const res = await clientFetch("/api/v1/attendance", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ attendance: rec, actorRole: role }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("Biometric attendance logged");
  }

  async function handleIssuePpe(rec: Omit<PpeIssuance, "id" | "inspector">) {
    const res = await clientFetch("/api/v1/attendance", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        ppe: rec,
        actorRole: role,
        actorName: operatorLabel || "Operator",
      }),
    });
    if (!res.ok) throw new Error(await responseError(res, lang));
    await loadErpState();
    showToast("PPE kit issuance recorded");
  }

  function handleExportWorkbook() {
    exportErpWorkbookXlsx({
      tickets,
      extractionLogs,
      warehouseStock,
      financialLedger,
      mompRoyalties,
      payrollRecords,
      hseIncidents,
    });
    showToast("Exported multi-sheet Excel (.xlsx) audit workbook");
  }

  async function runOperation(action: string, body: Record<string, unknown>) {
    setOperationError(null);
    try {
    const res = await clientFetch("/api/v1/operations", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ action, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Save failed");
    }
    showToast(data.message || "Saved");
    await loadErpState();
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : ui.saveFailed);
      throw error;
    }
  }

  const perms = role ? ROLE_PERMISSIONS[role] : null;
  const navLabel: Record<ActiveTab, string> = {
    dashboard: t.nav.dashboard,
    weighbridge: t.nav.weighbridge,
    extraction: t.nav.extraction,
    processing: t.nav.processing,
    finance: t.nav.finance,
    sales: t.nav.sales,
    customers: t.nav.customers,
    qc: t.nav.qc,
    stores: t.nav.stores,
    exports: t.nav.exports,
    accounting: t.nav.accounting,
    expenses: t.nav.expenses,
    suppliers: t.nav.suppliers,
    obligations: t.nav.obligations,
    reports: t.nav.reports,
    settings: t.nav.settings,
    hr_hse: t.nav.hrHse,
    audit: t.nav.auditLogs,
  };
  const activeLabel = navLabel[activeTab];
  const matchesNavigation = (Object.keys(navLabel) as ActiveTab[]).some((tab) => matchesNav(navigationQuery, `${navLabel[tab]} ${tab}`));
  const statusLabel = !isBrowserOnline ? ui.offline : isOfflineSimulated ? ui.simulated : ui[connection];

  const sidebarContent = <NavigationSearch.Provider value={navigationQuery}>
        <div className="flex items-center gap-2.5 px-2 mb-5">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-semibold text-xs shrink-0"
            style={{ background: "var(--accent)" }}
          >
            HS
          </div>

          <div className="min-w-0">
            <div className="font-semibold text-[13px] leading-tight truncate">
              {t.brandName}
            </div>
            <div
              className="mono text-[10.5px] truncate"
              style={{ color: "var(--text-muted)" }}
            >
              {t.brandSub}
            </div>
          </div>
        </div>

        <label className="navigation-search">
          <span className="sr-only">{ui.searchNavigation}</span>
          <input type="search" className="field w-full" placeholder={ui.searchNavigation} value={navigationQuery} onChange={(event) => setNavigationQuery(event.target.value)} />
        </label>
        {!matchesNavigation && <p className="text-sm px-2 py-3" role="status">{ui.noNavigation}</p>}

        <div
          className="text-[10.5px] font-medium uppercase tracking-wider px-2.5 mb-1"
          style={{ color: "var(--text-muted)" }}
        >
          {ui.operations}
        </div>
        <nav aria-label={ui.operations} className="flex flex-col gap-0.5 mb-3">
          <NavBtn
            active={activeTab === "dashboard"}
            href="#dashboard"
            icon={<LayoutDashboard className="h-3.5 w-3.5" />}
            label={t.nav.dashboard}
          />
          <NavBtn
            active={activeTab === "weighbridge"}
            href="#weighbridge"
            icon={<Scale className="h-3.5 w-3.5" />}
            label={t.nav.weighbridge}
          />
          <NavBtn
            active={activeTab === "extraction"}
            href="#extraction"
            icon={<Mountain className="h-3.5 w-3.5" />}
            label={t.nav.extraction}
          />
          <NavBtn
            active={activeTab === "processing"}
            href="#processing"
            icon={<Factory className="h-3.5 w-3.5" />}
            label={t.nav.processing}
          />
          <NavBtn
            active={activeTab === "qc"}
            href="#qc"
            icon={<TestTube2 className="h-3.5 w-3.5" />}
            label={t.nav.qc}
          />
          <NavBtn
            active={activeTab === "stores"}
            href="#stores"
            icon={<Package className="h-3.5 w-3.5" />}
            label={t.nav.stores}
          />
          <NavBtn
            active={activeTab === "exports"}
            href="#exports"
            icon={<Truck className="h-3.5 w-3.5" />}
            label={t.nav.exports}
          />
        </nav>

        <div
          className="text-[10.5px] font-medium uppercase tracking-wider px-2.5 mb-1"
          style={{ color: "var(--text-muted)" }}
        >
          {ui.governance}
        </div>
        <nav aria-label={ui.governance} className="flex flex-col gap-0.5 mb-4">
          <NavBtn
            active={activeTab === "finance"}
            href="#finance"
            icon={<Landmark className="h-3.5 w-3.5" />}
            label={t.nav.finance}
          />
          <NavBtn
            active={activeTab === "sales"}
            href="#sales"
            icon={<ClipboardList className="h-3.5 w-3.5" />}
            label={t.nav.sales}
          />
          <NavBtn
            active={activeTab === "customers"}
            href="#customers"
            icon={<Users className="h-3.5 w-3.5" />}
            label={t.nav.customers}
          />
          <NavBtn
            active={activeTab === "accounting"}
            href="#accounting"
            icon={<BookOpen className="h-3.5 w-3.5" />}
            label={t.nav.accounting}
          />
          <NavBtn
            active={activeTab === "expenses"}
            href="#expenses"
            icon={<Receipt className="h-3.5 w-3.5" />}
            label={t.nav.expenses}
          />
          <NavBtn
            active={activeTab === "suppliers"}
            href="#suppliers"
            icon={<Handshake className="h-3.5 w-3.5" />}
            label={t.nav.suppliers}
          />
          <NavBtn
            active={activeTab === "obligations"}
            href="#obligations"
            icon={<Building2 className="h-3.5 w-3.5" />}
            label={t.nav.obligations}
          />
          <NavBtn
            active={activeTab === "reports"}
            href="#reports"
            icon={<BarChart3 className="h-3.5 w-3.5" />}
            label={t.nav.reports}
          />
          <NavBtn
            active={activeTab === "settings"}
            href="#settings"
            icon={<Settings className="h-3.5 w-3.5" />}
            label={t.nav.settings}
          />
          <NavBtn
            active={activeTab === "hr_hse"}
            href="#hr_hse"
            icon={<HardHat className="h-3.5 w-3.5" />}
            label={t.nav.hrHse}
          />
          <NavBtn
            active={activeTab === "audit"}
            href="#audit"
            icon={<ShieldCheck className="h-3.5 w-3.5" />}
            label={t.nav.auditLogs}
          />
        </nav>

        {/* Control Link Status Card */}
        <div className="mt-auto pt-2 space-y-2.5">
          <button
            onClick={() => { setDrawerOpen(false); setShowLogin(true); }}
            className="btn w-full justify-center text-xs"
          >
            <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
            {jwtToken ? operatorLabel : ui.signIn}
          </button>

          <div className="surface p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {ui.syncLink}
              </span>
              {effectiveOnline && connection === "connected" ? (
                <span className="pulse-dot" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-amber-400" />
              )}
            </div>
            <div
              className={`text-xs font-semibold ${
                effectiveOnline && connection === "connected" ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {statusLabel}
            </div>
            <div
              className="flex items-center justify-between pt-2 text-[11px]"
              style={{ borderTop: "1px solid var(--border-hair)" }}
            >
              <span style={{ color: "var(--text-muted)" }}>
                {t.topbar.simulateOffline}
              </span>
              <button
                onClick={() => {
                  setIsOfflineSimulated((v) => !v);
                }}
                className={`toggle ${isOfflineSimulated ? "on" : ""}`}
                aria-label={t.topbar.simulateOffline}
                role="switch"
                aria-checked={isOfflineSimulated}
              />
            </div>
          </div>
        </div>
    </NavigationSearch.Provider>;

  const closeNavigation = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest("a.nav-item")) {
      setDrawerOpen(false);
      setNavigationQuery("");
      requestAnimationFrame(() => mainRef.current?.focus());
    }
  };

  return (
    <UiLanguage.Provider value={lang}>
    <DataTableLocale.Provider value={lang}>
    <div className="erp-shell">
      <a href="#main-content" className="skip-link" onClick={(event) => { event.preventDefault(); mainRef.current?.focus(); }}>{ui.skip}</a>
      <aside aria-label={ui.navigation} className="erp-sidebar no-print" onClick={closeNavigation}>{sidebarContent}</aside>
      {drawerOpen && <Dialog label={ui.navigation} onClose={() => setDrawerOpen(false)} className="navigation-dialog">
        <div className="drawer-heading"><strong>{ui.navigation}</strong><button className="btn btn-icon" aria-label={ui.close} onClick={() => setDrawerOpen(false)}><X size={18} /></button></div>
        <div className="mobile-navigation" onClick={closeNavigation}>{sidebarContent}</div>
      </Dialog>}

      {/* Main Content Area */}
      <div className="flex flex-col min-w-0">
        <header
          className="h-auto min-h-12 py-2 px-5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 no-print"
          style={{
            background: "var(--bg-main)",
            borderBottom: "1px solid var(--border-hair)",
          }}
        >
          <div className="flex items-center gap-2 text-sm min-w-0">
            <button className="btn btn-icon navigation-trigger" aria-label={ui.openNavigation} aria-haspopup="dialog" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}><Menu size={18} /></button>
            <span style={{ color: "var(--text-muted)" }}>{t.brandName}</span>
            <span style={{ color: "var(--text-muted)" }}>/</span>
            <span className="font-medium">{activeLabel}</span>

            {pendingCount > 0 && (
              <button
                onClick={handleSyncQueue}
                disabled={!effectiveOnline || isSyncing}
                className="btn btn-primary py-1 px-2.5 text-xs ms-2"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`}
                />
                {isSyncing
                  ? t.topbar.syncing
                  : `${t.topbar.syncNow} (${pendingCount})`}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="chip text-xs">
              {role ? t.roles[role] : ui.signedOut}
            </span>
            {role ? (
              <button type="button" onClick={signOut} className="btn py-1 px-2.5 text-xs">
                {ui.signOut}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowLogin(true)}
                className="btn btn-primary py-1 px-2.5 text-xs"
              >
                <KeyRound className="h-3 w-3" />
                {ui.signIn}
              </button>
            )}

            <div
              className="inline-flex p-0.5 rounded-lg gap-0.5"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-hair)",
              }}
            >
              <button
                onClick={() => setCurrency("AFN")}
                aria-pressed={currency === "AFN"}
                className={`chip py-1 px-2 ${currency === "AFN" ? "active" : ""}`}
              >
                AFN ؋
              </button>
              <button
                onClick={() => setCurrency("USD")}
                aria-pressed={currency === "USD"}
                className={`chip py-1 px-2 ${currency === "USD" ? "active" : ""}`}
              >
                USD $
              </button>
            </div>

            <div
              className="inline-flex p-0.5 rounded-lg gap-0.5"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-hair)",
              }}
            >
              <button
                onClick={() => changeLanguage("en")}
                aria-pressed={lang === "en"}
                className={`chip py-1 px-2 ${lang === "en" ? "active" : ""}`}
              >
                EN
              </button>
              <button
                onClick={() => changeLanguage("fa")}
                aria-pressed={lang === "fa"}
                className={`chip py-1 px-2 ${lang === "fa" ? "active" : ""}`}
              >
                دری
              </button>
              <button
                onClick={() => changeLanguage("ps")}
                aria-pressed={lang === "ps"}
                className={`chip py-1 px-2 ${lang === "ps" ? "active" : ""}`}
              >
                پښتو
              </button>
            </div>

            <button
              onClick={() => {
                const next = theme === "dark" ? "light" : "dark";
                setTheme(next);
                showToast(`Switched to ${next} mode`);
              }}
              className="btn btn-icon"
              title="Toggle Light / Dark Theme"
              aria-label="Toggle Light / Dark Theme"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </header>

        <main id="main-content" ref={mainRef} tabIndex={-1} aria-label={activeLabel} className="erp-main p-6 max-w-[1200px] w-full mx-auto flex-1">
          {role && <div className="records-toolbar">
            <h1>{activeLabel}</h1>
            <div className="flex items-center gap-3 flex-wrap">
              {loadedAt && <span>{ui.stale}: {new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang === "fa" ? "fa-AF" : "ps-AF", { hour: "2-digit", minute: "2-digit" }).format(new Date(loadedAt))}</span>}
              <button className="btn" disabled={isLoading || !effectiveOnline} onClick={() => void loadErpState()}><RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />{ui.refresh}</button>
            </div>
          </div>}
          {isLoading && <p className="form-feedback mb-4" role="status">{hasLoaded ? ui.refreshing : ui.loading}</p>}
          {loadError && <div className="form-feedback form-error mb-4" role="alert"><p>{loadError}</p><button className="btn mt-2" disabled={isLoading || !effectiveOnline} onClick={() => void loadErpState()}>{ui.retry}</button></div>}
          {syncError && <div className="form-feedback form-error mb-4" role="alert"><p>{syncError}</p><button className="btn mt-2" disabled={isSyncing || !effectiveOnline} onClick={() => void handleSyncQueue()}>{ui.retry}</button></div>}
          {operationError && <div className="form-feedback form-error mb-4" role="alert">{operationError}</div>}
          {!role ? (
            <div className="surface p-8 text-sm">
              Sign in with a mine operator account to open the Ghoryan and Kuhsan ledger.
            </div>
          ) : null}
          {role && hasLoaded && <>
          {role && activeTab === "dashboard" && (
            <ExecutiveDashboard
              t={t}
              lang={lang}
              currency={currency}
              usdToAfn={usdToAfn}
              role={role}
              zones={zones}
              extractionLogs={extractionLogs}
              tickets={tickets}
              processingBatches={processingBatches}
              royaltyRateAfnPerMt={appSettings.mompRoyaltyRateAfnPerMt}
            />
          )}
          {role && activeTab === "weighbridge" && (
            <WeighbridgeModule
              t={t}
              lang={lang}
              currency={currency}
              usdToAfn={usdToAfn}
              role={role}
              tickets={tickets}
              customers={customers}
              zones={zones}
              scaleDeviceId={appSettings.scaleDeviceId}
              onCreateTicket={handleCreateTicket}
              onVoidAction={handleVoidAction}
            />
          )}
          {role && activeTab === "extraction" && (
            <ExtractionModule
              t={t}
              lang={lang}
              role={role}
              zones={zones}
              fleetAssets={fleetAssets}
              extractionLogs={extractionLogs}
              onCreateExtraction={handleCreateExtraction}
              onFleetMaintenance={handleFleetMaintenance}
            />
          )}
          {role && activeTab === "processing" && (
            <ProcessingInventoryModule
              t={t}
              t2={t2}
              lang={lang}
              role={role}
              warehouses={warehouses}
              warehouseStock={warehouseStock}
              tickets={tickets}
              inventoryTransfers={inventoryTransfers}
              processingBatches={processingBatches}
              onCreateBatch={handleCreateBatch}
              onCreateTransfer={handleCreateTransfer}
            />
          )}
          {role && activeTab === "settings" && (
            <SettingsModule
              role={role}
              lang={lang}
              onLanguageChange={changeLanguage}
              loadSettings={loadSettings}
              saveSettings={async (body) => {
                const res = await clientFetch("/api/v1/settings", {
                  method: "POST",
                  headers: authHeaders(),
                  body: JSON.stringify(body),
                });
                const data = await res.json();
                return res.ok ? null : data.error || "Save failed";
              }}
              onChanged={loadErpState}
            />
          )}
          {role && activeTab === "reports" && (
            <ReportsModule
              role={role}
              tickets={tickets}
              customers={customers}
              mineExpenses={mineExpenses}
            />
          )}
          {role && perms && isParityTab(activeTab) && (
            <ParityPage
              tab={activeTab}
              canFinance={perms.canManageFinance}
              canProcess={perms.canManageProcessing}
              canInventory={perms.canManageInventory}
              canExport={perms.canCreateWeighbridge || perms.canManageFinance}
              customers={customers}
              contracts={contracts}
              invoices={invoices}
              tickets={tickets}
              zones={zones}
              glAccounts={glAccounts}
              journals={journals}
              supplierBills={supplierBills}
              qcLabTests={qcLabTests}
              exportShipments={exportShipments}
              consumables={consumables}
              governmentObligations={governmentObligations}
              mineExpenses={mineExpenses}
              onRun={runOperation}
            />
          )}
          {role && activeTab === "finance" && (
            <FinanceSalesModule
              t={t}
              t2={t2}
              currency={currency}
              usdToAfn={usdToAfn}
              role={role}
              customers={customers}
              contracts={contracts}
              invoices={invoices}
              financialLedger={financialLedger}
              mompRoyalties={mompRoyalties}
              onCreateEntry={handleCreateFinancialEntry}
              onUpdateRoyaltyStatus={handleUpdateRoyaltyStatus}
              onRecordInvoicePayment={handleRecordInvoicePayment}
              onExportCsv={handleExportWorkbook}
            />
          )}
          {role && perms && activeTab === "hr_hse" && (
            <div className="space-y-4">
            <LaborDesk
              records={payrollRecords}
              zones={zones}
              canPayroll={perms.canManagePayroll}
              canFinance={perms.canManageFinance}
              onRun={runOperation}
            />
            <HrHseModule
              t={t}
              t2={t2}
              currency={currency}
              usdToAfn={usdToAfn}
              role={role}
              zones={zones}
              payrollRecords={payrollRecords}
              attendanceRecords={attendanceRecords}
              ppeIssuances={ppeIssuances}
              hseIncidents={hseIncidents}
              onCreateIncident={handleCreateHseIncident}
              onCheckInAttendance={handleCheckInAttendance}
              onIssuePpe={handleIssuePpe}
            />
            </div>
          )}
          {role && activeTab === "audit" && (
            <AuditLogModule t={t} role={role} logs={auditLogs} />
          )}
          </>}
        </main>
      </div>

      {showLogin && (
        <LoginModal
          onClose={() => setShowLogin(false)}
          onSuccess={(auth) => {
            persistSession(auth);
            showToast(`Signed in as ${auth.fullName}`);
          }}
        />
      )}

      {toastMsg && (
        <div role="status" className="erp-toast fixed bottom-5 end-5 z-50 surface modal-card px-3.5 py-2 text-sm font-medium shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
    </DataTableLocale.Provider>
    </UiLanguage.Provider>
  );
}

function NavBtn({
  active,
  href,
  icon,
  label,
}: {
  active: boolean;
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  const query = useContext(NavigationSearch);
  if (!matchesNav(query, `${label} ${href}`)) return null;
  return (
    <a href={href} aria-current={active ? "page" : undefined} className={`nav-item ${active ? "active" : ""}`}>
      {icon}
      <span>{label}</span>
    </a>
  );
}

function matchesNav(query: string, label: string) {
  const normalized = normalizeTableText(label);
  return normalizeTableText(query).split(/\s+/).every((part) => normalized.includes(part));
}

function navTitle(tab: ActiveTab, lang: LangCode) {
  const nav = TRANSLATIONS[lang].nav;
  return tab === "hr_hse" ? nav.hrHse : tab === "audit" ? nav.auditLogs : nav[tab];
}
