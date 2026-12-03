import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_NAVIGATION_ORDER,
  moveNavigationItem,
  normalizeNavigationOrder,
  parseNavigationOrder,
} from "../src/lib/navigation-order.mjs";

test("saved navigation orders are restored with unknown, duplicate, and missing IDs repaired", () => {
  const order = parseNavigationOrder(JSON.stringify({
    operations: ["processing", "unknown", "processing", "dashboard"],
    financeGovernance: ["audit"],
  }));

  assert.deepEqual(order.operations, [
    "processing", "dashboard", "weighbridge", "extraction", "qc", "stores", "exports",
  ]);
  assert.deepEqual(order.financeGovernance, [
    "audit", "finance", "sales", "customers", "accounting", "expenses", "suppliers", "obligations", "reports", "settings", "hr_hse",
  ]);
});

test("malformed and missing preferences fall back to the full default order", () => {
  assert.deepEqual(parseNavigationOrder("{"), DEFAULT_NAVIGATION_ORDER);
  assert.deepEqual(normalizeNavigationOrder(null), DEFAULT_NAVIGATION_ORDER);
});

test("navigation items move before or after a target only inside their own section", () => {
  const movedUp = moveNavigationItem(DEFAULT_NAVIGATION_ORDER, "operations", "processing", "weighbridge", "before");
  assert.deepEqual(movedUp.operations.slice(0, 4), ["dashboard", "processing", "weighbridge", "extraction"]);

  const movedDown = moveNavigationItem(DEFAULT_NAVIGATION_ORDER, "financeGovernance", "finance", "sales", "after");
  assert.deepEqual(movedDown.financeGovernance.slice(0, 3), ["sales", "finance", "customers"]);

  const crossSectionMove = moveNavigationItem(DEFAULT_NAVIGATION_ORDER, "operations", "dashboard", "finance", "after");
  assert.equal(crossSectionMove, DEFAULT_NAVIGATION_ORDER);
});
