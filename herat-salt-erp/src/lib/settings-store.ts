import { StoreActor } from "@/lib/actor";
import { hashPasswordScrypt } from "@/lib/db";
import {
  isUserRole,
  readAppSettings,
  readOperators,
  readTranslationCatalog,
  writeAppSettings,
  writeCustomer,
  writeOperator,
  writeWarehouse,
  writeZone,
  writeTranslationCatalog,
} from "@/lib/settings-db";
import { BUILT_IN_TRANSLATION_KEYS, validateTranslationCatalog } from "@/lib/runtime-translations";
import { erpStore, persistErpStore } from "@/lib/server-store";
import {
  AppSettings,
  CustomerAccount,
  DEFAULT_APP_SETTINGS,
  MineZone,
  OperatorAccount,
  TranslationCatalog,
  Warehouse,
} from "@/types/erp";

function requireOwner(actor: StoreActor) {
  if (actor.role !== "MINE_OWNER") {
    throw new Error("RBAC: Only the mine owner can change settings.");
  }
}

function text(value: unknown, label: string): string {
  const next = String(value ?? "").trim();
  if (!next) throw new Error(`${label} is required.`);
  return next;
}

function nonNegative(value: unknown, label: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be zero or greater.`);
  return n;
}

export async function refreshSettingsStore(): Promise<void> {
  const settings = await readAppSettings();
  if (settings) erpStore.appSettings = settings;
  const translationCatalog = await readTranslationCatalog();
  if (translationCatalog) erpStore.translationCatalog = translationCatalog;
  const operators = await readOperators();
  if (operators.length > 0) erpStore.operators = operators;
}

export async function saveTranslationSettings(
  actor: StoreActor,
  input: unknown
): Promise<TranslationCatalog> {
  requireOwner(actor);
  const catalog = validateTranslationCatalog(input, BUILT_IN_TRANSLATION_KEYS);
  erpStore.translationCatalog = catalog;
  await writeTranslationCatalog(catalog);
  persistErpStore(false);
  return catalog;
}

export async function saveCompanySettings(
  actor: StoreActor,
  input: AppSettings & { usdToAfn: number }
): Promise<{ appSettings: AppSettings; usdToAfn: number }> {
  requireOwner(actor);
  const appSettings: AppSettings = {
    companyName: text(input.companyName, "Company name"),
    mompLicenseNo: text(input.mompLicenseNo, "MoMP license"),
    taxIdTin: text(input.taxIdTin, "Tax ID"),
    scaleDeviceId: text(input.scaleDeviceId, "Scale device"),
    mompRoyaltyRateAfnPerMt: nonNegative(input.mompRoyaltyRateAfnPerMt, "Royalty rate"),
    defaultMarginPct: nonNegative(input.defaultMarginPct, "Margin"),
  };
  const usdToAfn = Number(input.usdToAfn);
  if (!Number.isFinite(usdToAfn) || usdToAfn <= 0) throw new Error("Exchange rate must be greater than zero.");
  erpStore.appSettings = appSettings;
  erpStore.usdToAfn = usdToAfn;
  await writeAppSettings(appSettings, usdToAfn, actor.id);
  persistErpStore(false);
  return { appSettings, usdToAfn };
}

export async function saveZoneSettings(actor: StoreActor, input: MineZone): Promise<MineZone> {
  requireOwner(actor);
  const zone = erpStore.zones.find((item) => item.code === String(input.code || "").trim());
  if (!zone) throw new Error("That quarry zone is not in the ledger.");
  if (input.region !== "Ghoryan" && input.region !== "Kuhsan") throw new Error("Region must be Ghoryan or Kuhsan.");
  if (!["PIT", "TUNNEL", "BRINE_PAN"].includes(input.zoneType)) throw new Error("Zone type is not recognized.");
  zone.region = input.region;
  zone.nameEn = text(input.nameEn, "English name");
  zone.nameFa = text(input.nameFa, "Dari name");
  zone.namePs = text(input.namePs, "Pashto name");
  zone.zoneType = input.zoneType;
  zone.gpsCoords = String(input.gpsCoords || "").trim();
  zone.estimatedReservesMt = nonNegative(input.estimatedReservesMt, "Reserves");
  zone.dailyTargetMt = nonNegative(input.dailyTargetMt, "Daily target");
  zone.isActive = Boolean(input.isActive);
  await writeZone(zone);
  persistErpStore(false);
  return zone;
}

export async function saveWarehouseSettings(actor: StoreActor, input: Warehouse): Promise<Warehouse> {
  requireOwner(actor);
  const warehouse = erpStore.warehouses.find((item) => item.code === String(input.code || "").trim());
  if (!warehouse) throw new Error("That warehouse is not in the ledger.");
  if (!["ON_SITE_STOCKPILE", "HERAT_CITY_DEPOT", "BORDER_STAGING"].includes(input.locationType)) {
    throw new Error("Warehouse location is not recognized.");
  }
  const capacity = nonNegative(input.capacityMt, "Capacity");
  if (capacity <= 0) throw new Error("Capacity must be greater than zero.");
  warehouse.nameEn = text(input.nameEn, "English name");
  warehouse.nameFa = text(input.nameFa, "Dari name");
  warehouse.namePs = text(input.namePs, "Pashto name");
  warehouse.locationType = input.locationType;
  warehouse.capacityMt = capacity;
  await writeWarehouse(warehouse);
  persistErpStore(false);
  return warehouse;
}

export async function saveCustomerSettings(
  actor: StoreActor,
  input: CustomerAccount
): Promise<CustomerAccount> {
  requireOwner(actor);
  const customer = erpStore.customers.find((item) => item.code === String(input.code || "").trim());
  if (!customer) throw new Error("That buyer is not in the ledger.");
  if (!["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"].includes(input.customerType)) {
    throw new Error("Buyer type is not recognized.");
  }
  if (input.preferredCurrency !== "AFN" && input.preferredCurrency !== "USD") {
    throw new Error("Currency must be AFN or USD.");
  }
  customer.companyName = text(input.companyName, "Buyer name");
  customer.customerType = input.customerType;
  customer.phone = String(input.phone || "").trim();
  customer.creditLimitAfn = nonNegative(input.creditLimitAfn, "Credit limit");
  customer.outstandingAfn = nonNegative(input.outstandingAfn, "Outstanding");
  customer.preferredCurrency = input.preferredCurrency;
  await writeCustomer(customer);
  persistErpStore(false);
  return customer;
}

export async function saveOperatorSettings(
  actor: StoreActor,
  input: OperatorAccount & { password?: string }
): Promise<OperatorAccount> {
  requireOwner(actor);
  const email = text(input.email, "Email").toLowerCase();
  if (!email.includes("@")) throw new Error("Operator email is not valid.");
  if (!isUserRole(String(input.role))) throw new Error("Operator role is not recognized.");
  const operator: OperatorAccount = {
    email,
    fullName: text(input.fullName, "Operator name"),
    role: input.role,
    isActive: Boolean(input.isActive),
    phone: String(input.phone || "").trim(),
  };
  const existing = erpStore.operators.find((item) => item.email.toLowerCase() === email);
  const password = String(input.password || "");
  if (!existing && password.length < 8) throw new Error("A new operator needs a password of at least 8 characters.");
  if (password && password.length < 8) throw new Error("Password must be at least 8 characters.");
  if (actor.email.toLowerCase() === email && !operator.isActive) {
    throw new Error("You cannot deactivate the account you are signed in with.");
  }
  const remainingOwners = erpStore.operators.filter(
    (item) => item.email.toLowerCase() !== email && item.role === "MINE_OWNER" && item.isActive
  );
  if (operator.role !== "MINE_OWNER" || !operator.isActive) {
    if (remainingOwners.length === 0 && (existing?.role === "MINE_OWNER" || !existing)) {
      if (existing?.role === "MINE_OWNER") throw new Error("The mine needs at least one active owner.");
    }
  }
  if (
    existing?.role === "MINE_OWNER" &&
    (operator.role !== "MINE_OWNER" || !operator.isActive) &&
    remainingOwners.length === 0
  ) {
    throw new Error("The mine needs at least one active owner.");
  }
  await writeOperator(operator, password ? hashPasswordScrypt(password) : null);
  if (existing) Object.assign(existing, operator);
  else erpStore.operators.push(operator);
  erpStore.operators.sort((a, b) => a.email.localeCompare(b.email));
  persistErpStore(false);
  return operator;
}

export function settingsSnapshot() {
  return {
    appSettings: erpStore.appSettings || { ...DEFAULT_APP_SETTINGS },
    usdToAfn: erpStore.usdToAfn,
    translationCatalog: erpStore.translationCatalog || { en: {}, fa: {}, ps: {} },
    zones: erpStore.zones,
    warehouses: erpStore.warehouses,
    customers: erpStore.customers,
    operators: erpStore.operators,
  };
}
