"use client";

import React, { useState } from "react";
import { DataTable } from "@/components/DataTable";
import { HardHat, Plus, ShieldAlert, Users } from "lucide-react";
import { AttendanceRecord, CurrencyCode, EmployeePayrollRecord, HseIncident, MineZone, PpeIssuance, UserRole } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { Phase2Dict } from "@/lib/i18n-phase2";
import { formatCurrency } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface HrHseModuleProps {
  t: TranslationDict; t2: Phase2Dict; currency: CurrencyCode; usdToAfn: number; role: UserRole;
  zones: MineZone[]; payrollRecords: EmployeePayrollRecord[]; attendanceRecords?: AttendanceRecord[];
  ppeIssuances?: PpeIssuance[]; hseIncidents: HseIncident[];
  onCreateIncident: (incident: Omit<HseIncident, "id" | "reportedAt">) => Promise<void>;
  onCheckInAttendance?: (rec: Omit<AttendanceRecord, "id" | "syncState">) => Promise<void>;
  onIssuePpe?: (rec: Omit<PpeIssuance, "id" | "inspector">) => Promise<void>;
}

export function HrHseModule({
  t, t2, currency, usdToAfn, role, zones, payrollRecords, attendanceRecords = [], ppeIssuances = [], hseIncidents, onCreateIncident, onCheckInAttendance, onIssuePpe,
}: HrHseModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const [showHseForm, setShowHseForm] = useState(false);
  const [zoneCode, setZoneCode] = useState(zones[0]?.code || "GHR-PIT-01");
  const [incidentType, setIncidentType] = useState<HseIncident["incidentType"]>("DUST_EXCEEDANCE");
  const [severity, setSeverity] = useState<HseIncident["severity"]>("LOW");
  const [description, setDescription] = useState("");
  const [ppeCompliant, setPpeCompliant] = useState(true);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onCreateIncident({ zoneCode, incidentType, severity, description: description.trim(), ppeCompliant, reportedBy: t.roles[role] });
    setShowHseForm(false); setDescription("");
  }

  return (
    <div className="space-y-5 anim-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t2.hrHse.title}</h2>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{t2.hrHse.subtitle}</p>
        </div>
        {perms.canLogHse && (
          <button onClick={() => setShowHseForm((v) => !v)} className="btn btn-primary shrink-0"><Plus className="h-3.5 w-3.5" /> {t2.hrHse.logIncidentBtn}</button>
        )}
      </div>

      {/* Log HSE Form */}
      {showHseForm && perms.canLogHse && (
        <form onSubmit={handleSubmit} className="surface p-5 space-y-4 anim-enter">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label={t2.hrHse.zone}><select value={zoneCode} onChange={(e) => setZoneCode(e.target.value)} className="field w-full">{zones.map((z) => <option key={z.id} value={z.code}>{z.code}</option>)}</select></Field>
            <Field label={t2.hrHse.incidentType}><select value={incidentType} onChange={(e) => setIncidentType(e.target.value as HseIncident["incidentType"])} className="field w-full">{Object.entries(t2.hrHse.incidentTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
            <Field label={t2.hrHse.severity}><select value={severity} onChange={(e) => setSeverity(e.target.value as HseIncident["severity"])} className="field w-full">{Object.entries(t2.hrHse.severities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          </div>
          <Field label={t2.hrHse.description}><input required value={description} onChange={(e) => setDescription(e.target.value)} className="field w-full" placeholder={t2.hrHse.incidentDescriptionPlaceholder} /></Field>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setPpeCompliant((v) => !v)} className={`toggle ${ppeCompliant ? "on" : ""}`} aria-label={t2.hrHse.ppeCompliant} />
            <span className="text-xs">{t2.hrHse.ppeCompliant}</span>
          </div>
          <div className="flex justify-end gap-2 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
            <button type="button" onClick={() => setShowHseForm(false)} className="btn btn-ghost">{t.weighbridge.close}</button>
            <button type="submit" className="btn btn-primary">{t2.hrHse.submitIncident}</button>
          </div>
        </form>
      )}

      {/* Workforce Payroll */}
      <div className="surface overflow-hidden">
        <div className="table-header-icon"><Users className="h-3.5 w-3.5" /><span>{t2.hrHse.payrollTitle}</span></div>
        <div className="table-wrap">
          <DataTable tableId="payroll-summary" name={t2.hrHse.payrollTitle} numericColumns={[2, 3, 4, 5, 6]} className="w-full text-start text-xs">
            <thead>
              <tr><th>{t2.hrHse.employee}</th><th>{t2.hrHse.roleTitle}</th><th className="text-end">{t2.hrHse.daysWorked}</th><th className="text-end">{t2.hrHse.baseWage}</th><th className="text-end">{t2.hrHse.tonBonus}</th><th className="text-end">{t2.hrHse.deductions}</th><th className="text-end">{t2.hrHse.netPayable}</th></tr>
            </thead>
            <tbody>
              {payrollRecords.map((emp) => (
                <tr key={emp.id}>
                  <td className="px-4 py-3"><div className="font-medium">{emp.fullName}</div><div className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{emp.employeeCode}{emp.tazkiraNo && emp.tazkiraNo !== emp.employeeCode ? ` · ${emp.tazkiraNo}` : ""}{emp.salaryStatus === "PAID" ? ` · ${t2.hrHse.salaryStatuses.PAID}` : ""}</div></td>
                  <td className="px-4 py-3" style={{ color: "var(--text-secondary)" }}>{emp.roleTitle}</td>
                  <td className="px-4 py-3 text-end mono">{emp.daysWorked}</td>
                  <td className="px-4 py-3 text-end mono">{formatCurrency(emp.dailyWageAfn, currency, usdToAfn)}</td>
                  <td className="px-4 py-3 text-end mono" style={{ color: "var(--green)" }}>+{formatCurrency(emp.tonBonusAfn + emp.overtimeAfn, currency, usdToAfn)}</td>
                  <td className="px-4 py-3 text-end mono" style={{ color: "var(--amber)" }}>-{formatCurrency(emp.advancesDeductionAfn, currency, usdToAfn)}</td>
                  <td className="px-4 py-3 text-end mono font-semibold">{perms.canViewFinancials || perms.canManagePayroll ? formatCurrency(emp.salaryStatus === "PAID" ? 0 : emp.netPayableAfn, currency, usdToAfn) : t.common.rbacRestricted}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {payrollRecords.length === 0 ? <p className="px-4 py-4 text-xs" style={{ color: "var(--text-secondary)" }}>{t2.hrHse.emptyPayroll}</p> : null}
        </div>
      </div>

      {/* HSE Incidents */}
      <div className="surface overflow-hidden">
        <div className="table-header-icon"><HardHat className="h-3.5 w-3.5 text-amber-400" /><span>{t2.hrHse.hseTitle}</span></div>
        <div>
          {hseIncidents.map((inc) => (
            <div key={inc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ borderBottom: "1px solid var(--border-hair)" }}>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="chip active mono text-[11px]">{inc.zoneCode}</span>
                  <span className="text-xs font-semibold">{t2.hrHse.incidentTypes[inc.incidentType]}</span>
                  <span className={`text-[11px] font-medium ${inc.severity === "HIGH" || inc.severity === "CRITICAL" ? "text-rose-400" : inc.severity === "MEDIUM" ? "text-amber-400" : "text-emerald-400"}`}>● {t2.hrHse.severities[inc.severity]}</span>
                </div>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{inc.description}</p>
              </div>
              <div className="text-xs flex items-center gap-2 shrink-0 mono" style={{ color: "var(--text-muted)" }}>
                <ShieldAlert className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                <span>{t2.hrHse.ppeCompliant}: {inc.ppeCompliant ? t2.hrHse.ppeStatuses.compliant : t2.hrHse.ppeStatuses.alert} · {new Date(inc.reportedAt).toLocaleTimeString()}</span>
              </div>
            </div>
          ))}
          {hseIncidents.length === 0 ? <p className="px-4 py-4 text-xs" style={{ color: "var(--text-secondary)" }}>{t2.hrHse.emptyIncidents}</p> : null}
        </div>
      </div>

      {/* Attendance & PPE Issuance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{t2.hrHse.attendanceTitle}</span>
            {onCheckInAttendance && payrollRecords[0] && (
              <button onClick={() => onCheckInAttendance({ clientSyncId: crypto.randomUUID(), employeeCode: payrollRecords[0].employeeCode, fullName: payrollRecords[0].fullName, shiftCode: "SHIFT_A_DAY", method: "BIOMETRIC_FINGERPRINT", checkInAt: new Date().toISOString(), status: "PRESENT" })} className="btn py-1 px-2.5 text-[11px]">+ {t2.hrHse.logCheckIn}</button>
            )}
          </div>
          <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
            {attendanceRecords.map((a) => (
              <div key={a.id} className="py-2 flex items-center justify-between text-xs">
                <div><span className="font-medium">{a.fullName}</span><span className="block mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>{a.employeeCode} · {t2.hrHse.attendanceMethods[a.method]}</span></div>
                <span className={a.syncState === "SYNCED" ? "status-dot green" : "status-dot amber"}>● {t2.hrHse.attendanceStatuses[a.status]} ({t2.hrHse.syncStates[a.syncState]})</span>
              </div>
            ))}
            {attendanceRecords.length === 0 ? <p className="py-2 text-xs" style={{ color: "var(--text-secondary)" }}>{t2.hrHse.emptyAttendance}</p> : null}
          </div>
        </div>
        <div className="surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{t2.hrHse.ppeTitle}</span>
            {perms.canLogHse && onIssuePpe && payrollRecords[1] && (
              <button onClick={() => onIssuePpe({ employeeCode: payrollRecords[1].employeeCode, fullName: payrollRecords[1].fullName, items: "N95 Respirator Kit, Safety Helmet, Reflective Vest", issuedDate: new Date().toISOString().slice(0, 10) })} className="btn py-1 px-2.5 text-[11px]">+ {t2.hrHse.issuePpeKit}</button>
            )}
          </div>
          <div className="divide-y" style={{ borderColor: "var(--border-hair)" }}>
            {ppeIssuances.map((p) => (
              <div key={p.id} className="py-2 text-xs space-y-0.5">
                <div className="flex justify-between"><span className="font-medium">{p.fullName}</span><span className="mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>{p.issuedDate}</span></div>
                <div style={{ color: "var(--text-secondary)" }}>{p.items}</div>
              </div>
            ))}
            {ppeIssuances.length === 0 ? <p className="py-2 text-xs" style={{ color: "var(--text-secondary)" }}>{t2.hrHse.emptyPpe}</p> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="field-label">{label}</span>{children}</label>;
}
