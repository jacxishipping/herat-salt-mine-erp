import { ROLE_PERMISSIONS } from "@/lib/rbac";
import type { ErpServerState } from "@/lib/server-store";
import { UserRole } from "@/types/erp";

function visible<T>(allowed: boolean, rows: T[]): T[] {
  return allowed ? rows : [];
}

/** Returns only the ledger slices this role is allowed to read. */
export function projectStateForRole(
  state: ErpServerState,
  role: UserRole
): ErpServerState {
  const perms = ROLE_PERMISSIONS[role];
  const seesProduction = role !== "WEIGHBRIDGE_CLERK";
  const seesWarehouse =
    perms.canManageInventory || perms.canViewFinancials || perms.canCreateExtractionLog;
  const seesTickets = role !== "HSE_COMPLIANCE_OFFICER";
  const seesPeople =
    perms.canManagePayroll || perms.canLogHse || perms.canCreateExtractionLog;

  return {
    ...state,
    fleetAssets: visible(seesProduction, state.fleetAssets),
    extractionLogs: visible(seesProduction, state.extractionLogs),
    weighbridgeTickets: visible(seesTickets, state.weighbridgeTickets),
    auditLogs: visible(perms.canViewAuditLogs, state.auditLogs),
    warehouses: visible(seesWarehouse, state.warehouses),
    warehouseStock: visible(seesWarehouse, state.warehouseStock),
    inventoryTransfers: visible(seesWarehouse, state.inventoryTransfers),
    processingBatches: visible(seesWarehouse, state.processingBatches),
    customers: visible(perms.canViewFinancials, state.customers),
    contracts: visible(perms.canViewFinancials, state.contracts),
    invoices: visible(perms.canViewFinancials, state.invoices),
    financialLedger: visible(perms.canViewFinancials, state.financialLedger),
    mompRoyalties: visible(perms.canViewFinancials, state.mompRoyalties),
    payrollRecords: visible(perms.canManagePayroll, state.payrollRecords),
    attendanceRecords: visible(seesPeople, state.attendanceRecords),
    ppeIssuances: visible(perms.canLogHse, state.ppeIssuances),
    hseIncidents: visible(perms.canLogHse, state.hseIncidents),
    mineExpenses: visible(perms.canViewFinancials, state.mineExpenses || []),
    appSettings: state.appSettings,
    translationCatalog: role === "MINE_OWNER" ? state.translationCatalog : { en: {}, fa: {}, ps: {} },
    operators: role === "MINE_OWNER" ? state.operators || [] : [],
    glAccounts: visible(perms.canViewFinancials, state.glAccounts || []),
    journals: visible(perms.canViewFinancials, state.journals || []),
    supplierBills: visible(perms.canViewFinancials, state.supplierBills || []),
    governmentObligations: visible(perms.canViewFinancials, state.governmentObligations || []),
    qcLabTests: visible(seesProduction, state.qcLabTests || []),
    consumables: visible(seesWarehouse, state.consumables || []),
    exportShipments: visible(seesTickets, state.exportShipments || []),
  };
}
