import test from "node:test";
import assert from "node:assert/strict";
import { loadSources } from "./helpers/source-loader.mjs";

const sources = loadSources();
const { dashboardMetrics, mineDate } = sources.load("lib/dashboard.ts");
const { tabFromHash } = sources.load("lib/navigation.ts");
const now = new Date("2026-12-01T00:25:00Z");
const extraction = (logDate, rawTonnageMt, fuelUsedL = 10) => ({ logDate, rawTonnageMt, fuelUsedL });
const batch = (processedAt, outputTonnageMt) => ({ processedAt, outputTonnageMt });
const ticket = (weighOutAt, overrides = {}) => ({ weighOutAt, status: "ACTIVE", direction: "OUTBOUND_DISPATCH", netWeightKg: 2500, unitPriceAfnPerMt: 1000, ...overrides });

test("dashboard uses Kabul dates and recorded output rather than historical totals or hardcoded processing", () => {
  const result = dashboardMetrics(
    [extraction("2026-12-01", 30, 12), extraction("2026-11-30", 200, 60), extraction("2025-12-01", 999, 999)],
    [batch("2026-11-30T20:00:00Z", 18), batch("2026-12-01T00:00:00Z", 7), batch("2026-11-29T10:00:00Z", 120)],
    [ticket("2026-11-30T21:00:00Z"), ticket("2026-11-29T21:00:00Z"), ticket("2026-12-01T00:00:00Z", { status: "VOIDED" }), ticket("2026-12-01T00:00:00Z", { direction: "INBOUND_INTAKE" })],
    now,
  );
  assert.equal(result.today, "2026-12-01");
  assert.equal(result.extractedMt, 30);
  assert.equal(result.processedMt, 25);
  assert.equal(result.dispatchedMt, 2.5);
  assert.equal(result.revenueAfn, 2500);
  assert.equal(result.fuelL, 12);
  assert.equal(result.daily.length, 7);
  assert.equal(result.daily[0].day, "2026-11-25");
  assert.equal(result.daily[5].extractedMt, 200);
  assert.equal(result.daily[4].processedMt, 120);
});

test("throughput covers the past sixty minutes and excludes future and invalid records", () => {
  const result = dashboardMetrics([], [
    batch("2026-12-01T00:20:00Z", 5),
    batch("2026-11-30T23:25:01Z", 10),
    batch("2026-11-30T23:25:00Z", 100),
    batch("2026-12-01T00:26:00Z", 200),
    batch("invalid", 400),
  ], [ticket("2026-12-01T00:26:00Z"), ticket("invalid")], now);
  assert.equal(result.recentBatchCount, 2);
  assert.equal(result.recentProcessedMt, 15);
  assert.equal(result.processedMt, 115);
  assert.equal(result.dispatchedMt, 0);
  assert.equal(result.revenueAfn, 0);
});

test("an empty dashboard has seven dated zero buckets and handles the mine midnight boundary", () => {
  assert.equal(mineDate("2026-11-30T19:29:59Z"), "2026-11-30");
  assert.equal(mineDate("2026-11-30T19:30:00Z"), "2026-12-01");
  assert.equal(mineDate("2026-11-30"), "2026-11-30");
  assert.equal(mineDate("invalid"), "");
  const result = dashboardMetrics([], [], [], new Date("2027-01-01T00:00:00Z"));
  assert.equal(result.daily[0].day, "2026-12-26");
  assert.equal(result.daily[6].day, "2027-01-01");
  assert.ok(result.daily.every((point) => point.extractedMt === 0 && point.processedMt === 0 && point.dispatchedMt === 0));
});

test("deep links accept known pages and safely fall back for unknown fragments", () => {
  for (const value of ["#processing", "#/processing"]) assert.equal(tabFromHash(value), "processing");
  assert.equal(tabFromHash("#hr_hse"), "hr_hse");
  assert.equal(tabFromHash("#unknown"), "dashboard");
  assert.equal(tabFromHash(""), "dashboard");
});

