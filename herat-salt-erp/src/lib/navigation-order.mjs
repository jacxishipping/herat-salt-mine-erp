/** @typedef {"operations" | "financeGovernance"} NavigationSectionId */
/** @typedef {"dashboard" | "weighbridge" | "extraction" | "processing" | "finance" | "sales" | "customers" | "qc" | "stores" | "exports" | "accounting" | "expenses" | "suppliers" | "obligations" | "reports" | "settings" | "hr_hse" | "audit"} NavigationTab */
/** @typedef {Record<NavigationSectionId, NavigationTab[]>} NavigationOrder */

export const NAVIGATION_ORDER_STORAGE_KEY = "herat-erp-navigation-order-v1";

/** @type {Record<NavigationSectionId, NavigationTab[]>} */
export const DEFAULT_NAVIGATION_ORDER = {
  operations: ["dashboard", "weighbridge", "extraction", "processing", "qc", "stores", "exports"],
  financeGovernance: ["finance", "sales", "customers", "accounting", "expenses", "suppliers", "obligations", "reports", "settings", "hr_hse", "audit"],
};

/** @type {Record<NavigationSectionId, NavigationTab[]>} */
const SECTION_TABS = {
  operations: DEFAULT_NAVIGATION_ORDER.operations,
  financeGovernance: DEFAULT_NAVIGATION_ORDER.financeGovernance,
};

/**
 * @param {NavigationSectionId} section
 * @param {unknown} value
 * @returns {NavigationTab[]}
 */
function normalizeSection(section, value) {
  const allowed = new Set(SECTION_TABS[section]);
  const result = [];

  if (Array.isArray(value)) {
    for (const candidate of value) {
      if (typeof candidate === "string" && allowed.has(candidate) && !result.includes(candidate)) {
        result.push(candidate);
      }
    }
  }

  for (const tab of SECTION_TABS[section]) {
    if (!result.includes(tab)) result.push(tab);
  }

  return result;
}

/**
 * @param {unknown} value
 * @returns {NavigationOrder}
 */
export function normalizeNavigationOrder(value) {
  const source = typeof value === "object" && value !== null && !Array.isArray(value)
    ? /** @type {Record<string, unknown>} */ (value)
    : {};

  return {
    operations: normalizeSection("operations", source.operations),
    financeGovernance: normalizeSection("financeGovernance", source.financeGovernance),
  };
}

/**
 * @param {string | null} raw
 * @returns {NavigationOrder}
 */
export function parseNavigationOrder(raw) {
  if (!raw) return normalizeNavigationOrder(null);
  try {
    return normalizeNavigationOrder(JSON.parse(raw));
  } catch {
    return normalizeNavigationOrder(null);
  }
}

/**
 * @param {NavigationOrder} order
 * @param {NavigationSectionId} section
 * @param {NavigationTab} item
 * @param {NavigationTab} target
 * @param {"before" | "after"} placement
 * @returns {NavigationOrder}
 */
export function moveNavigationItem(order, section, item, target, placement) {
  const allowed = SECTION_TABS[section];
  if (!allowed?.includes(item) || !allowed.includes(target) || item === target) return order;

  const items = [...order[section]];
  const sourceIndex = items.indexOf(item);
  const targetIndex = items.indexOf(target);
  if (sourceIndex < 0 || targetIndex < 0) return order;

  items.splice(sourceIndex, 1);
  const insertionIndex = items.indexOf(target) + (placement === "after" ? 1 : 0);
  items.splice(insertionIndex, 0, item);

  return { ...order, [section]: items };
}
