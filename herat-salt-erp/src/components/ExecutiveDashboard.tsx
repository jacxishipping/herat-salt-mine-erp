"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  DollarSign,
  Fuel,
  Landmark,
  Lock,
  Mountain,
  Scale,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  CurrencyCode,
  ProcessingBatch,
  ExtractionLog,
  MineZone,
  UserRole,
  WeighbridgeTicket,
} from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { dashboardMetrics, MINE_TIME_ZONE } from "@/lib/dashboard";
import { UI_TEXT } from "@/lib/ui-text";

interface ExecutiveDashboardProps {
  t: TranslationDict;
  currency: CurrencyCode;
  usdToAfn: number;
  role: UserRole;
  zones: MineZone[];
  extractionLogs: ExtractionLog[];
  tickets: WeighbridgeTicket[];
  processingBatches: ProcessingBatch[];
  lang: "en" | "fa" | "ps";
  royaltyRateAfnPerMt?: number;
}

export function ExecutiveDashboard({
  t,
  currency,
  usdToAfn,
  role,
  zones,
  extractionLogs,
  tickets,
  processingBatches,
  lang,
  royaltyRateAfnPerMt = 350,
}: ExecutiveDashboardProps) {
  const perms = ROLE_PERMISSIONS[role];
  const seesProduction = role !== "WEIGHBRIDGE_CLERK";
  const seesWarehouse = perms.canManageInventory || perms.canViewFinancials || perms.canCreateExtractionLog;
  const seesTickets = role !== "HSE_COMPLIANCE_OFFICER";
  const ui = UI_TEXT[lang];
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const metrics = dashboardMetrics(extractionLogs, processingBatches, tickets, now);
  const weeklySeries = metrics.daily;
  const totalExtractedToday = metrics.extractedMt;
  const totalFuelToday = metrics.fuelL;
  const fuelPerMt =
    totalExtractedToday > 0 ? totalFuelToday / totalExtractedToday : 0;

  const activeOutboundTickets = metrics.todaysTickets;
  const totalDispatchedMt = metrics.dispatchedMt;
  const totalRevenueAfn = metrics.revenueAfn;
  const processedTodayMt = metrics.processedMt;
  const activeZones = zones.filter((zone) => zone.isActive).map((zone) => ({ ...zone, todayExtractedMt: metrics.todaysExtractions.filter((log) => log.zoneId === zone.id).reduce((sum, log) => sum + log.rawTonnageMt, 0) }));
  const locale = lang === "en" ? "en-GB" : lang === "fa" ? "fa-AF" : "ps-AF";
  const number = (value: number, digits = 1) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
  const pendingMompRoyaltyAfn = totalExtractedToday * royaltyRateAfnPerMt;

  const maxChartVal = Math.max(
    ...weeklySeries.map((d) =>
      Math.max(d.extractedMt, d.processedMt, d.dispatchedMt)
    ),
    1
  );

  return (
    <div className="space-y-6 anim-enter">
      {/* Compliance Alert Banner */}
      <div
        className="surface p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{
          borderColor: "rgba(16,185,129,0.3)",
          background: "rgba(16,185,129,0.06)",
        }}
      >
        <div className="flex items-start gap-3">
          <span className="pulse-dot mt-1.5" />
          <div>
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              {ui.records}
            </p>
            <p
              className="text-xs mt-0.5"
              style={{ color: "var(--text-secondary)" }}
            >
              {new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: MINE_TIME_ZONE }).format(now)} · {ui.mineTime}
            </p>
          </div>
        </div>
        <div
          className="mono text-xs px-2.5 py-1 rounded-md shrink-0"
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-hair)",
          }}
        >
          1 USD = {usdToAfn.toFixed(2)} AFN
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          title={t.kpi.extractedToday}
          value={seesProduction ? `${formatNumber(totalExtractedToday, 1)} ${t.common.mt}` : ui.restricted}
          locked={!seesProduction}
          sub={`${number(activeZones.length, 0)} ${t.kpi.activeZones}`}
          icon={<Mountain className="h-4 w-4 text-indigo-400" />}
        />
        <KpiCard
          title={t.kpi.processedToday}
          value={seesWarehouse ? `${formatNumber(processedTodayMt, 1)} ${t.common.mt}` : ui.restricted}
          locked={!seesWarehouse}
          sub=""
          icon={<Activity className="h-4 w-4 text-sky-400" />}
        />
        <KpiCard
          title={t.kpi.dispatchedToday}
          value={seesTickets ? `${formatNumber(totalDispatchedMt, 2)} ${t.common.mt}` : ui.restricted}
          locked={!seesTickets}
          sub={`${number(activeOutboundTickets.length, 0)} ${ui.tickets}`}
          icon={<Scale className="h-4 w-4 text-emerald-400" />}
        />
        <KpiCard
          title={t.kpi.revenueToday}
          value={
            perms.canViewFinancials
              ? formatCurrency(totalRevenueAfn, currency, usdToAfn)
              : ui.restricted
          }
          locked={!perms.canViewFinancials}
          sub={perms.canViewFinancials ? "" : t.common.noPermission}
          icon={<DollarSign className="h-4 w-4 text-emerald-400" />}
        />
      </div>

      {/* Secondary KPI + Animated Sparkline Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title={t.kpi.fuelEfficiency}
          value={seesProduction ? `${formatNumber(fuelPerMt, 2)} ${t.common.liters}/${t.common.mt}` : ui.restricted}
          locked={!seesProduction}
          sub={`${formatNumber(totalFuelToday, 0)} ${t.common.liters} Diesel`}
          icon={<Fuel className="h-4 w-4 text-amber-400" />}
        />
        <KpiCard
          title={t.kpi.mompRoyalty}
          value={
            perms.canViewFinancials || perms.canViewCompliance
              ? formatCurrency(pendingMompRoyaltyAfn, currency, usdToAfn)
              : ui.restricted
          }
          locked={!perms.canViewFinancials && !perms.canViewCompliance}
          sub={`${royaltyRateAfnPerMt} AFN / MT (MoMP Assessment)`}
          icon={<Landmark className="h-4 w-4 text-indigo-400" />}
        />
        <div className="surface surface-lift p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span
              className="text-xs font-medium flex items-center gap-1.5"
              style={{ color: "var(--text-secondary)" }}
            >
              <TrendingUp className="h-3.5 w-3.5 text-indigo-400" />
              {ui.throughput}
            </span>
          </div>
          <p className="text-xl font-semibold tnum">{seesWarehouse ? `${number(metrics.recentProcessedMt)} ${t.common.mt}` : ui.restricted}</p>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{number(metrics.recentBatchCount, 0)} {ui.batches}</p>
        </div>
      </div>

      {/* Chart & Zone Quotas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 7-Day Production vs Dispatch */}
        <div className="lg:col-span-2 surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              {t.kpi.productionVsDispatch}
            </h3>
            <div className="flex items-center gap-4 text-xs" style={{ color: "var(--text-secondary)" }}>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs" style={{ background: "var(--accent)" }} />
                {t.kpi.extractedLabel}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" />
                {t.kpi.processedLabel}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" />
                {t.kpi.dispatchedLabel}
              </span>
            </div>
          </div>

          {!weeklySeries.some((point) => point.extractedMt || point.processedMt || point.dispatchedMt) && <p className="text-sm mb-3" style={{ color: "var(--text-secondary)" }}>{ui.noProduction}</p>}
          <div
            aria-hidden="true"
            className="grid grid-cols-7 gap-3 items-end h-52 pt-4 pb-2"
            style={{ borderBottom: "1px solid var(--border-hair)" }}
          >
            {weeklySeries.map((pt) => {
              const hExt = Math.round((pt.extractedMt / maxChartVal) * 100);
              const hProc = Math.round((pt.processedMt / maxChartVal) * 100);
              const hDisp = Math.round((pt.dispatchedMt / maxChartVal) * 100);
              return (
                <div
                  key={pt.day}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                >
                  <div className="flex items-end gap-1 w-full justify-center h-40">
                    <div
                      title={`${t.kpi.extractedLabel}: ${pt.extractedMt} MT`}
                      style={{ height: `${hExt}%`, background: "var(--accent)" }}
                      className="w-2.5 sm:w-3.5 rounded-t transition-all"
                    />
                    <div
                      title={`${t.kpi.processedLabel}: ${pt.processedMt} MT`}
                      style={{ height: `${hProc}%` }}
                      className="w-2.5 sm:w-3.5 rounded-t bg-sky-400 transition-all"
                    />
                    <div
                      title={`${t.kpi.dispatchedLabel}: ${pt.dispatchedMt} MT`}
                      style={{ height: `${hDisp}%` }}
                      className="w-2.5 sm:w-3.5 rounded-t bg-emerald-400 transition-all"
                    />
                  </div>
                  <span className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: MINE_TIME_ZONE }).format(new Date(`${pt.day}T12:00:00+04:30`))}
                  </span>
                </div>
              );
            })}
          </div>
          <table className="sr-only">
            <caption>{t.kpi.productionVsDispatch} ({t.common.mt}) · {ui.mineTime}</caption>
            <thead><tr><th>{ui.mineTime}</th><th>{t.kpi.extractedLabel}</th><th>{t.kpi.processedLabel}</th><th>{t.kpi.dispatchedLabel}</th></tr></thead>
            <tbody>{weeklySeries.map((point) => <tr key={point.day}><th>{point.day}</th><td>{number(point.extractedMt)}</td><td>{number(point.processedMt)}</td><td>{number(point.dispatchedMt)}</td></tr>)}</tbody>
          </table>
        </div>

        {/* Active Mine Zones Quota Card */}
        <div className="surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              {t.kpi.activeZones}
            </h3>
          </div>
          <div className="space-y-4">
            {activeZones.length === 0 && <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{ui.noZones}</p>}
            {activeZones.map((zone) => {
              const pct = Math.min(
                100,
                zone.dailyTargetMt > 0 ? Math.round((zone.todayExtractedMt / zone.dailyTargetMt) * 100) : 0
              );
              const zoneName =
                lang === "fa"
                  ? zone.nameFa
                  : lang === "ps"
                  ? zone.namePs
                  : zone.nameEn;
              return (
                <div key={zone.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium truncate max-w-[170px]">{zoneName}</span>
                    <span className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {formatNumber(zone.todayExtractedMt, 1)} / {zone.dailyTargetMt} {t.common.mt}
                    </span>
                  </div>
                  <div
                    className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ background: "var(--bg-elevated)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        background: pct >= 85 ? "#10B981" : "var(--accent)",
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] mono" style={{ color: "var(--text-muted)" }}>
                    <span>{zone.code} · {zone.region}</span>
                    <span>{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{ui.noTelemetry}</p>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon,
  locked,
  live,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  locked?: boolean;
  live?: boolean;
}) {
  return (
    <div className="surface surface-lift p-4 flex flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
          {title}
        </span>
        <div className="flex items-center gap-2">
          {live && <span className="pulse-dot" />}
          {locked ? <Lock className="h-4 w-4 text-slate-500" /> : icon}
        </div>
      </div>
      <div>
        <div
          className={`font-semibold mono tnum ${
            locked ? "text-xs text-slate-500" : "text-xl"
          }`}
        >
          {value}
        </div>
        <p className="text-[11.5px] mt-1" style={{ color: "var(--text-muted)" }}>
          {sub}
        </p>
      </div>
    </div>
  );
}
