"use client";

import React, { useMemo } from "react";
import { DataTable } from "@/components/DataTable";
import { Lock } from "lucide-react";
import { CustomerAccount, MineExpense, UserRole, WeighbridgeTicket } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { Phase2Dict } from "@/lib/i18n-phase2";
import { formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface ReportsModuleProps {
  t: TranslationDict; t2: Phase2Dict; role: UserRole;
  tickets: WeighbridgeTicket[]; customers: CustomerAccount[]; mineExpenses: MineExpense[];
}

export function ReportsModule({ t, t2, role, tickets, customers, mineExpenses }: ReportsModuleProps) {
  const perms = ROLE_PERMISSIONS[role];

  const sales = useMemo(() => {
    const rows = new Map<string, { buyer: string; loads: number; netKg: number; valueAfn: number }>();
    for (const ticket of tickets) {
      if (ticket.status === "VOIDED") continue;
      const buyer = ticket.counterpartyName || t2.reports.unknownBuyer;
      const row = rows.get(buyer) || { buyer, loads: 0, netKg: 0, valueAfn: 0 };
      row.loads += 1; row.netKg += ticket.netWeightKg; row.valueAfn += (ticket.netWeightKg / 1000) * ticket.unitPriceAfnPerMt;
      rows.set(buyer, row);
    }
    return [...rows.values()].sort((a, b) => b.valueAfn - a.valueAfn);
  }, [tickets, t2.reports.unknownBuyer]);

  const categories = useMemo(() => {
    const rows = new Map<string, { category: string; count: number; amountAfn: number }>();
    for (const expense of mineExpenses) {
      const row = rows.get(expense.category) || { category: expense.category, count: 0, amountAfn: 0 };
      row.count += 1; row.amountAfn += expense.amountAfn;
      rows.set(expense.category, row);
    }
    return [...rows.values()].sort((a, b) => b.amountAfn - a.amountAfn);
  }, [mineExpenses]);

  if (!perms.canViewFinancials) {
    return (
      <div className="surface p-10 text-center space-y-3 anim-enter">
        <Lock className="mx-auto h-5 w-5 text-slate-400" />
        <h3 className="text-sm font-semibold">{t2.reports.title}</h3>
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{t2.reports.restrictedDescription}</p>
      </div>
    );
  }

  const dispatchedKg = sales.reduce((sum, row) => sum + row.netKg, 0);
  const dispatchedAfn = sales.reduce((sum, row) => sum + row.valueAfn, 0);
  const outstandingAfn = customers.reduce((sum, row) => sum + row.outstandingAfn, 0);
  const expenseAfn = mineExpenses.reduce((sum, row) => sum + row.amountAfn, 0);

  return (
    <div className="space-y-6 anim-enter">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{t2.reports.title}</h2>
        <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{t2.reports.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Summary label={t2.reports.dispatchedSalt} value={`${formatNumber(dispatchedKg / 1000, 2)} ${t.common.mt}`} />
        <Summary label={t2.reports.dispatchValue} value={`${formatNumber(dispatchedAfn, 0)} ؋`} />
        <Summary label={t2.reports.buyerBalances} value={`${formatNumber(outstandingAfn, 0)} ؋`} />
        <Summary label={t2.reports.financialReports} value={`${formatNumber(expenseAfn, 0)} ؋`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface overflow-hidden">
          <div className="table-header-icon"><span>{t2.reports.dispatchedByBuyer}</span></div>
          <div className="table-wrap">
            <DataTable tableId="buyer-dispatch-report" name={t2.reports.dispatchedByBuyer} numericColumns={[1, 2, 3]} className="w-full text-start text-xs">
              <thead><tr><th>{t2.reports.buyer}</th><th>{t2.reports.loads}</th><th>{t2.reports.netMt}</th><th>{t2.reports.value}</th></tr></thead>
              <tbody>{sales.map((row) => <tr key={row.buyer}><td className="px-4 py-2">{row.buyer}</td><td className="px-4 py-2 mono">{row.loads}</td><td className="px-4 py-2 mono">{formatNumber(row.netKg / 1000, 2)}</td><td className="px-4 py-2 mono">{formatNumber(row.valueAfn, 0)} ؋</td></tr>)}</tbody>
            </DataTable>
          </div>
        </div>
        <div className="surface overflow-hidden">
          <div className="table-header-icon"><span>{t2.reports.financialReportsByCategory}</span></div>
          <div className="table-wrap">
            <DataTable tableId="expense-category-report" name={t2.reports.financialReportsByCategory} numericColumns={[1, 2]} className="w-full text-start text-xs">
              <thead><tr><th>{t2.reports.report}</th><th>{t2.reports.lines}</th><th>{t2.reports.amount}</th></tr></thead>
              <tbody>{categories.map((row) => <tr key={row.category}><td className="px-4 py-2">{t2.reports.expenseCategories[row.category] || row.category}</td><td className="px-4 py-2 mono">{row.count}</td><td className="px-4 py-2 mono">{formatNumber(row.amountAfn, 0)} ؋</td></tr>)}</tbody>
            </DataTable>
          </div>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
          <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{t2.reports.reportLines}</span>
        </div>
        <div className="table-wrap">
          <DataTable tableId="expense-report-lines" name={t2.reports.reportLines} numericColumns={[4]} dateColumns={[0]} className="w-full text-start text-xs">
            <thead><tr><th>{t2.reports.date}</th><th>{t2.reports.report}</th><th>{t2.reports.payee}</th><th>{t2.reports.description}</th><th>{t2.reports.amount}</th></tr></thead>
            <tbody>{mineExpenses.map((expense) => <tr key={expense.expenseCode}><td className="px-4 py-2 mono whitespace-nowrap">{expense.recordedAt.slice(0, 10)}</td><td className="px-4 py-2 whitespace-nowrap">{t2.reports.expenseCategories[expense.category] || expense.category}</td><td className="px-4 py-2">{expense.payee}</td><td className="px-4 py-2">{expense.description}</td><td className="px-4 py-2 mono whitespace-nowrap">{formatNumber(expense.amountAfn, 0)} ؋</td></tr>)}</tbody>
          </DataTable>
        </div>
      </div>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div className="surface p-4"><p className="text-xs" style={{ color: "var(--text-muted)" }}>{label}</p><p className="mono text-lg font-semibold mt-1">{value}</p></div>;
}
