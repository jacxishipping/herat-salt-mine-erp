"use client";

import React, { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import {
  CustomerAccount,
  MineExpense,
  UserRole,
  WeighbridgeTicket,
} from "@/types/erp";
import { formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

const CATEGORY_LABELS: Record<string, string> = {
  EQUIPMENT_REPAIR: "Equipment repair",
  CONTRACTOR_PAYMENT: "Contractor payments",
  OFFICE_ADMIN: "Herat office",
  ROAD_TRANSPORT: "Transport fares",
  DIESEL_GENERATOR: "Diesel and generator",
  CREW_FOOD_CAMP: "Crew food and camp",
  MOBILE_AIRTIME: "Mobile cards",
  MEDICAL: "Medical",
  OVERTIME: "Overtime",
  BANK_CHARGE: "Bank charges",
  STAFF_WELFARE: "Staff welfare",
};

interface ReportsModuleProps {
  role: UserRole;
  tickets: WeighbridgeTicket[];
  customers: CustomerAccount[];
  mineExpenses: MineExpense[];
}

export function ReportsModule({
  role,
  tickets,
  customers,
  mineExpenses,
}: ReportsModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const [query, setQuery] = useState("");

  const sales = useMemo(() => {
    const rows = new Map<string, { buyer: string; loads: number; netKg: number; valueAfn: number }>();
    for (const ticket of tickets) {
      if (ticket.status === "VOIDED") continue;
      const buyer = ticket.counterpartyName || "Unknown buyer";
      const row = rows.get(buyer) || { buyer, loads: 0, netKg: 0, valueAfn: 0 };
      row.loads += 1;
      row.netKg += ticket.netWeightKg;
      row.valueAfn += (ticket.netWeightKg / 1000) * ticket.unitPriceAfnPerMt;
      rows.set(buyer, row);
    }
    return [...rows.values()].sort((a, b) => b.valueAfn - a.valueAfn);
  }, [tickets]);

  const categories = useMemo(() => {
    const rows = new Map<string, { category: string; count: number; amountAfn: number }>();
    for (const expense of mineExpenses) {
      const row = rows.get(expense.category) || {
        category: expense.category,
        count: 0,
        amountAfn: 0,
      };
      row.count += 1;
      row.amountAfn += expense.amountAfn;
      rows.set(expense.category, row);
    }
    return [...rows.values()].sort((a, b) => b.amountAfn - a.amountAfn);
  }, [mineExpenses]);

  const filteredExpenses = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = needle
      ? mineExpenses.filter((expense) =>
          `${expense.payee} ${expense.description} ${expense.category} ${expense.receiptRef}`
            .toLowerCase()
            .includes(needle)
        )
      : mineExpenses;
    return rows.slice(0, 80);
  }, [mineExpenses, query]);

  if (!perms.canViewFinancials) {
    return (
      <div className="surface p-10 text-center space-y-3 anim-enter">
        <Lock className="mx-auto h-5 w-5 text-slate-400" />
        <h3 className="text-sm font-semibold">Stock & Reports</h3>
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          Mine Owner and Finance Officer can open the scale-book stock and the financial reports.
        </p>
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
        <h2 className="text-[20px] font-semibold tracking-tight">Stock & Reports</h2>
        <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
          Dispatched salt from the scale books, buyer balances, and the imported financial reports.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Summary label="Dispatched salt" value={`${formatNumber(dispatchedKg / 1000, 2)} MT`} />
        <Summary label="Dispatch value" value={`${formatNumber(dispatchedAfn, 0)} ؋`} />
        <Summary label="Buyer balances" value={`${formatNumber(outstandingAfn, 0)} ؋`} />
        <Summary label="Financial reports" value={`${formatNumber(expenseAfn, 0)} ؋`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface overflow-hidden">
          <Header title="Dispatched salt by buyer" />
          <table className="w-full text-start text-xs">
            <thead>
              <tr style={{ color: "var(--text-muted)" }}>
                <th className="px-4 py-2 font-medium">Buyer</th>
                <th className="px-4 py-2 font-medium">Loads</th>
                <th className="px-4 py-2 font-medium">Net MT</th>
                <th className="px-4 py-2 font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((row) => (
                <tr key={row.buyer} style={{ borderTop: "1px solid var(--border-hair)" }}>
                  <td className="px-4 py-2">{row.buyer}</td>
                  <td className="px-4 py-2 mono">{row.loads}</td>
                  <td className="px-4 py-2 mono">{formatNumber(row.netKg / 1000, 2)}</td>
                  <td className="px-4 py-2 mono">{formatNumber(row.valueAfn, 0)} ؋</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="surface overflow-hidden">
          <Header title="Financial reports by category" />
          <table className="w-full text-start text-xs">
            <thead>
              <tr style={{ color: "var(--text-muted)" }}>
                <th className="px-4 py-2 font-medium">Report</th>
                <th className="px-4 py-2 font-medium">Lines</th>
                <th className="px-4 py-2 font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((row) => (
                <tr key={row.category} style={{ borderTop: "1px solid var(--border-hair)" }}>
                  <td className="px-4 py-2">{CATEGORY_LABELS[row.category] || row.category}</td>
                  <td className="px-4 py-2 mono">{row.count}</td>
                  <td className="px-4 py-2 mono">{formatNumber(row.amountAfn, 0)} ؋</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="surface overflow-hidden">
        <div
          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ borderBottom: "1px solid var(--border-hair)" }}
        >
          <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
            Report lines
          </span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search payee, description, receipt"
            className="field text-xs w-full sm:w-72"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr style={{ color: "var(--text-muted)" }}>
                <th className="px-4 py-2 font-medium">Date</th>
                <th className="px-4 py-2 font-medium">Report</th>
                <th className="px-4 py-2 font-medium">Payee</th>
                <th className="px-4 py-2 font-medium">Description</th>
                <th className="px-4 py-2 font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.map((expense) => (
                <tr key={expense.expenseCode} style={{ borderTop: "1px solid var(--border-hair)" }}>
                  <td className="px-4 py-2 mono whitespace-nowrap">
                    {expense.recordedAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {CATEGORY_LABELS[expense.category] || expense.category}
                  </td>
                  <td className="px-4 py-2">{expense.payee}</td>
                  <td className="px-4 py-2">{expense.description}</td>
                  <td className="px-4 py-2 mono whitespace-nowrap">
                    {formatNumber(expense.amountAfn, 0)} ؋
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="surface p-4">
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        {label}
      </p>
      <p className="mono text-lg font-semibold mt-1">{value}</p>
    </div>
  );
}

function Header({ title }: { title: string }) {
  return (
    <div
      className="px-4 py-3 text-xs font-semibold"
      style={{ borderBottom: "1px solid var(--border-hair)", color: "var(--text-secondary)" }}
    >
      {title}
    </div>
  );
}
