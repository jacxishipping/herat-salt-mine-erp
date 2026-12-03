"use client";

import React, { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { AlertTriangle, Printer, QrCode, Scale, ShieldAlert, X } from "lucide-react";
import { DataTable } from "@/components/DataTable";
import { CurrencyCode, CustomerAccount, DestinationType, LangCode, MineZone, SaltGrade, TicketDirection, TicketStatus, UserRole, WeighbridgeTicket } from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import { formatCurrency, formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { printThermalWaybillPdf } from "@/lib/export-reports";
import { calculateSaltPriceQuote } from "@/lib/pricing-engine";

interface WeighbridgeModuleProps {
  t: TranslationDict; lang?: LangCode; currency: CurrencyCode; usdToAfn: number; role: UserRole;
  tickets: WeighbridgeTicket[]; customers?: CustomerAccount[]; zones?: MineZone[]; scaleDeviceId?: string;
  onCreateTicket: (ticket: Omit<WeighbridgeTicket, "id" | "ticketNumber" | "netWeightKg" | "qrPayloadHash" | "syncedAt" | "syncState"> & { ticketNumber?: string }) => Promise<void>;
  onVoidAction: (ticketId: string, action: "REQUEST" | "APPROVE", reason: string) => Promise<void>;
}

export function WeighbridgeModule({
  t, lang = "en", currency, usdToAfn, role, tickets, customers = [], zones = [], scaleDeviceId = "KANTA-GHR-01", onCreateTicket, onVoidAction,
}: WeighbridgeModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const [showForm, setShowForm] = useState(false);
  const [selectedWaybill, setSelectedWaybill] = useState<WeighbridgeTicket | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scaleStatus, setScaleStatus] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"ALL" | TicketStatus>("ALL");

  const [direction, setDirection] = useState<TicketDirection>("OUTBOUND_DISPATCH");
  const [scaleSerial, setScaleSerial] = useState("");
  const [weighAt, setWeighAt] = useState(() => localDateTimeValue(new Date()));
  const [truckPlate, setTruckPlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverTazkira, setDriverTazkira] = useState("");
  const [counterpartyName, setCounterpartyName] = useState("");
  const [zoneCode, setZoneCode] = useState(zones[0]?.code || "GHR-PIT-01");
  const [saltGrade, setSaltGrade] = useState<SaltGrade>("INDUSTRIAL_RAW_ROCK");
  const [destinationType, setDestinationType] = useState<DestinationType>("HERAT_LOCAL");
  const [destinationDetail, setDestinationDetail] = useState("");
  const [grossWeightKg, setGrossWeightKg] = useState("");
  const [tareWeightKg, setTareWeightKg] = useState("");
  const [unitPriceAfnPerMt, setUnitPriceAfnPerMt] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"" | "CASH" | "BANK_TRANSFER" | "HAWALA">("");
  const [hawalaRef, setHawalaRef] = useState("");

  async function captureLiveKantaScale() {
    try {
      const res = await fetch("http://127.0.0.1:4100/weight");
      if (!res.ok) throw new Error("Bridge offline");
      const data = await res.json();
      setGrossWeightKg(String(data.weightKg));
      setScaleStatus(formatTranslationTemplate(t.weighbridge.lockedScaleWeight, {
        weight: data.weightKg,
        device: data.scaleDeviceId,
        mode: data.mode,
      }));
    } catch {
      setScaleStatus(t.weighbridge.scaleBridgeUnavailable);
    }
  }

  const grossKg = Number(grossWeightKg) || 0;
  const tareKg = Number(tareWeightKg) || 0;
  const pricePerMt = Number(unitPriceAfnPerMt) || 0;
  const netKg = Math.max(0, grossKg - tareKg);
  const slipTotal = (netKg / 1000) * pricePerMt;
  const [targetMarginPct, setTargetMarginPct] = useState<number>(25);

  const liveQuote = useMemo(() => calculateSaltPriceQuote({
    customerName: counterpartyName, saltGrade, destination: destinationType, quantityMt: netKg / 1000, targetMarginPct, usdToAfn,
  }), [counterpartyName, saltGrade, destinationType, netKg, targetMarginPct, usdToAfn]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => statusFilter === "ALL" || ticket.status === statusFilter);
  }, [tickets, statusFilter]);

  const knownPlates = uniqueValues(tickets.map((tk) => tk.truckPlate));
  const knownDrivers = uniqueValues(tickets.map((tk) => tk.driverName));
  const knownBuyers = uniqueValues([...customers.map((c) => c.companyName), ...tickets.map((tk) => tk.counterpartyName)]);

  function chooseDriver(name: string) {
    setDriverName(name);
    const known = tickets.find((tk) => tk.driverName === name && tk.driverTazkira);
    if (known) setDriverTazkira(known.driverTazkira);
  }
  function chooseBuyer(name: string) {
    setCounterpartyName(name);
    if (pricePerMt > 0) return;
    const last = tickets.find((tk) => tk.counterpartyName === name && tk.unitPriceAfnPerMt > 0);
    if (last) setUnitPriceAfnPerMt(String(last.unitPriceAfnPerMt));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (grossKg <= tareKg || tareKg <= 0) { setErrorMsg(t.weighbridge.grossWeightValidation); return; }
    const weighed = new Date(weighAt);
    if (Number.isNaN(weighed.getTime())) { setErrorMsg(t.weighbridge.weighTimeValidation); return; }
    try {
      await onCreateTicket({
        clientSyncId: crypto.randomUUID(), ticketNumber: scaleSerial.trim() || undefined, direction, status: "ACTIVE",
        truckPlate: truckPlate.trim(), driverName: driverName.trim(), driverTazkira: driverTazkira.trim(),
        counterpartyName: counterpartyName.trim(), paymentMethod: paymentMethod || undefined,
        hawalaRef: paymentMethod === "HAWALA" ? hawalaRef.trim() : undefined, zoneCode, saltGrade,
        destinationType, destinationDetail: destinationDetail.trim(), grossWeightKg: grossKg, tareWeightKg: tareKg,
        unitPriceAfnPerMt: pricePerMt, lockedUsdToAfn: usdToAfn, scaleDeviceId, weighOutAt: weighed.toISOString(),
        operatorName: t.roles[role], offlineCreatedAt: weighed.toISOString(),
      });
    } catch (err) { setErrorMsg(err instanceof Error ? err.message : t.weighbridge.ticketIssueFailed); return; }
    setShowForm(false);
    setScaleSerial(""); setTruckPlate(""); setDriverName(""); setDriverTazkira(""); setCounterpartyName("");
    setGrossWeightKg(""); setTareWeightKg(""); setUnitPriceAfnPerMt(""); setHawalaRef(""); setDestinationDetail("");
  }

  async function handleVoidClick(ticket: WeighbridgeTicket, action: "REQUEST" | "APPROVE") {
    setErrorMsg(null);
    const reason = action === "REQUEST" ? window.prompt(t.weighbridge.voidReasonPrompt) || "" : ticket.voidReason || "Approved by supervisor";
    if (action === "REQUEST" && !reason.trim()) return;
    try { await onVoidAction(ticket.id, action, reason); } catch (err) { setErrorMsg(err instanceof Error ? err.message : t.weighbridge.voidActionFailed); }
  }

  return (
    <div className="space-y-5 anim-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t.weighbridge.title}</h2>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{t.weighbridge.subtitle}</p>
        </div>
        {perms.canCreateWeighbridge && (
          <button onClick={() => setShowForm((v) => !v)} className="btn btn-primary shrink-0">
            <Scale className="h-3.5 w-3.5" /> {t.weighbridge.newTicketBtn}
          </button>
        )}
      </div>

      {/* Anti-fraud notice */}
      <div className="surface px-3 py-3 flex items-center gap-2.5 text-xs" style={{ borderColor: "rgba(245,158,11,0.3)", background: "rgba(245,158,11,0.07)" }}>
        <ShieldAlert className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} /> <span>{t.weighbridge.antiFraudNotice}</span>
      </div>

      {errorMsg && (
        <div className="surface px-3 py-3 flex items-center gap-2 text-xs" style={{ borderColor: "rgba(239,68,68,0.35)", background: "rgba(239,68,68,0.08)" }}>
          <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} /> <span className="text-rose-300">{errorMsg}</span>
        </div>
      )}

      {/* Ticket Form */}
      {showForm && perms.canCreateWeighbridge && (
        <form onSubmit={handleSubmit} className="surface p-5 space-y-4 anim-enter">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label={t.weighbridge.scaleSerial}><input value={scaleSerial} onChange={(e) => setScaleSerial(e.target.value)} className="field w-full mono" placeholder={t.weighbridge.scaleSerialPlaceholder} maxLength={32} /></Field>
            <Field label={t.weighbridge.weighTime}><input type="datetime-local" required value={weighAt} onChange={(e) => setWeighAt(e.target.value)} className="field w-full" /></Field>
            <Field label={t.weighbridge.direction}><select value={direction} onChange={(e) => setDirection(e.target.value as TicketDirection)} className="field w-full"><option value="OUTBOUND_DISPATCH">{t.weighbridge.outbound}</option><option value="INBOUND_SUPPLY">{t.weighbridge.inbound}</option></select></Field>
            <Field label={t.weighbridge.truckPlate}><input required value={truckPlate} onChange={(e) => setTruckPlate(e.target.value)} className="field w-full mono" list="plates" placeholder={t.weighbridge.truckPlatePlaceholder} /><datalist id="plates">{knownPlates.map((p) => <option key={p} value={p} />)}</datalist></Field>
            <Field label={t.weighbridge.driverName}><input required value={driverName} onChange={(e) => chooseDriver(e.target.value)} className="field w-full" list="drivers" /><datalist id="drivers">{knownDrivers.map((n) => <option key={n} value={n} />)}</datalist></Field>
            <Field label={t.weighbridge.driverTazkira}><input required value={driverTazkira} onChange={(e) => setDriverTazkira(e.target.value)} className="field w-full mono" placeholder={t.weighbridge.driverTazkiraPlaceholder} /></Field>
            <Field label={t.weighbridge.counterparty}><input required value={counterpartyName} onChange={(e) => chooseBuyer(e.target.value)} className="field w-full" list="buyers" /><datalist id="buyers">{knownBuyers.map((n) => <option key={n} value={n} />)}</datalist></Field>
            <Field label={t.weighbridge.zone}><select value={zoneCode} onChange={(e) => setZoneCode(e.target.value)} className="field w-full">{zones.length === 0 ? <option value="GHR-PIT-01">GHR-PIT-01</option> : null}{zones.map((z) => <option key={z.code} value={z.code}>{z.code} — {lang === "fa" ? z.nameFa : lang === "ps" ? z.namePs : z.nameEn}</option>)}</select></Field>
            <Field label={t.weighbridge.saltGrade}><select value={saltGrade} onChange={(e) => setSaltGrade(e.target.value as SaltGrade)} className="field w-full">{Object.entries(t.grades).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}</select></Field>
            <Field label={t.weighbridge.destination}><select value={destinationType} onChange={(e) => setDestinationType(e.target.value as DestinationType)} className="field w-full">{Object.entries(t.destinations).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}</select></Field>
            <Field label={t.weighbridge.destinationDetail}><input value={destinationDetail} onChange={(e) => setDestinationDetail(e.target.value)} className="field w-full" /></Field>
            <Field label={t.weighbridge.grossKg}><input type="number" required min={1} step="0.01" value={grossWeightKg} onChange={(e) => setGrossWeightKg(e.target.value)} className="field w-full mono" /></Field>
            <Field label={t.weighbridge.tareKg}><input type="number" required min={1} step="0.01" value={tareWeightKg} onChange={(e) => setTareWeightKg(e.target.value)} className="field w-full mono" /></Field>
            <Field label={t.weighbridge.netKg}><div className="field w-full mono font-semibold" style={{ borderColor: "rgba(34,197,94,0.35)" }}>{formatNumber(netKg, 0)} {t.common.kg} ({(netKg / 1000).toFixed(2)} {t.common.mt})</div></Field>
            <Field label={t.weighbridge.unitPriceAfn}><input type="number" min={0} step="0.01" value={unitPriceAfnPerMt} onChange={(e) => setUnitPriceAfnPerMt(e.target.value)} className="field w-full mono" /></Field>
            <Field label={t.weighbridge.ticketTotal}><div className="field w-full mono font-semibold">{formatCurrency(slipTotal, currency, usdToAfn)}</div></Field>
            <Field label={t.weighbridge.paymentMethod}><select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as "" | "CASH" | "BANK_TRANSFER" | "HAWALA")} className="field w-full"><option value="">{t.weighbridge.unpaid}</option><option value="CASH">{t.common.cash}</option><option value="BANK_TRANSFER">{t.common.bankTransfer}</option><option value="HAWALA">{t.common.hawala}</option></select></Field>
            {paymentMethod === "HAWALA" && <Field label={t.weighbridge.hawalaRef}><input value={hawalaRef} onChange={(e) => setHawalaRef(e.target.value)} className="field w-full" placeholder={t.weighbridge.hawalaCodePlaceholder} /></Field>}
          </div>

          {/* Pricing Breakdown */}
          <div className="terminal p-3 mono text-xs space-y-1.5">
            <div>{formatTranslationTemplate(t.weighbridge.pricingBreakdown, {
              extraction: liveQuote.extractionAfn,
              processing: liveQuote.processingIodineAfn,
              bags: liveQuote.packagingAfn,
              royalty: liveQuote.mompRoyaltyAfn,
              freight: liveQuote.transportAfn,
            })}{" "}<span className="text-amber-400 font-semibold">{formatTranslationTemplate(t.weighbridge.landedCost, { landed: liveQuote.landedCostPerMtAfn })}</span></div>
            <div className="text-emerald-400">{formatTranslationTemplate(t.weighbridge.suggestedPrice, {
              source: liveQuote.pricingSource,
              priceAfn: liveQuote.finalUnitPriceAfn.toLocaleString(),
              priceUsd: liveQuote.finalUnitPriceUsd,
              profit: formatCurrency(liveQuote.estimatedProfitAfn, currency, usdToAfn),
            })}</div>
            <div className="flex items-center gap-2 pt-1">
              <label className="text-[11px] flex items-center gap-1" style={{ color: "var(--text-muted)" }}>{t.weighbridge.marginPercent}<input type="number" min={0} max={100} value={targetMarginPct} onChange={(e) => setTargetMarginPct(Number(e.target.value))} className="field w-16 py-1 px-2 text-xs mono" /></label>
              <button type="button" onClick={() => setUnitPriceAfnPerMt(String(liveQuote.finalUnitPriceAfn))} className="btn py-1 px-2.5 text-xs">{t.weighbridge.applySuggestedPrice}</button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
            <div className="flex items-center gap-2">
              <button type="button" onClick={captureLiveKantaScale} className="btn text-xs"><Scale className="h-3.5 w-3.5 text-emerald-400" /> {t.weighbridge.captureScaleWeight}</button>
              {scaleStatus && <span className="mono text-[11px] text-emerald-400">{scaleStatus}</span>}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost">{t.weighbridge.close}</button>
              <button type="submit" className="btn btn-primary">{t.weighbridge.issueTicket}</button>
            </div>
          </div>
        </form>
      )}

      {/* Tickets Table */}
      <div className="surface overflow-hidden">
        <div className="p-3.5 flex flex-wrap items-center justify-between gap-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
          <div className="flex items-center gap-1">
            {(["ALL", "ACTIVE", "VOID_PENDING", "VOIDED"] as const).map((st) => (
              <button key={st} onClick={() => setStatusFilter(st)} className={`chip ${statusFilter === st ? "active" : ""}`}>{st === "ALL" ? t.weighbridge.allTickets : st === "ACTIVE" ? t.common.active : st === "VOID_PENDING" ? t.common.voidPending : t.common.voided}</button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <DataTable key={perms.canViewFinancials ? "finance" : "operations"} tableId="weighbridge-tickets" name={t.nav.weighbridge} numericColumns={perms.canViewFinancials ? [5, 6] : [5]} actionColumns={[perms.canViewFinancials ? 8 : 7]} className="w-full text-start text-xs">
            <thead>
              <tr>
                <th className="px-4 py-3">{t.weighbridge.ticketNo}</th>
                <th className="px-4 py-3">{t.weighbridge.truckPlate}</th>
                <th className="px-4 py-3">{t.weighbridge.counterparty}</th>
                <th className="px-4 py-3">{t.weighbridge.saltGrade}</th>
                <th className="px-4 py-3">{t.weighbridge.destination}</th>
                <th className="px-4 py-3 text-end">{t.weighbridge.netKg}</th>
                {perms.canViewFinancials && <th className="px-4 py-3 text-end">{t.weighbridge.value}</th>}
                <th className="px-4 py-3">{t.weighbridge.status}</th>
                <th className="px-4 py-3 text-end">{t.weighbridge.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filteredTickets.map((tk) => {
                const valueAfn = (tk.netWeightKg / 1000) * tk.unitPriceAfnPerMt;
                return (
                  <tr key={tk.id}>
                    <td className="px-4 py-3">
                      <div className="mono font-medium">{tk.ticketNumber}</div>
                      <span className={tk.syncState === "SYNCED" ? "status-dot green text-[10.5px]" : "status-dot amber text-[10.5px]"}>{tk.syncState === "SYNCED" ? t.common.synced : t.common.pending}</span>
                    </td>
                    <td className="px-4 py-3"><div className="mono font-medium">{tk.truckPlate}</div><div style={{ color: "var(--text-muted)" }}>{tk.driverName}</div></td>
                    <td className="px-4 py-3 max-w-[180px] truncate">{tk.counterpartyName}</td>
                    <td className="px-4 py-3" style={{ color: "var(--text-secondary)" }}>{t.grades[tk.saltGrade]}</td>
                    <td className="px-4 py-3" style={{ color: "var(--text-secondary)" }}>{t.destinations[tk.destinationType]}</td>
                    <td className="px-4 py-3 text-end mono font-semibold">{formatNumber(tk.netWeightKg, 0)} {t.common.kg}</td>
                    {perms.canViewFinancials && <td className="px-4 py-3 text-end mono">{formatCurrency(valueAfn, currency, tk.lockedUsdToAfn)}</td>}
                    <td className="px-4 py-3"><StatusBadge status={tk.status} t={t} /></td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => setSelectedWaybill(tk)} className="btn py-1 px-2 text-xs"><QrCode className="h-3.5 w-3.5" /> {t.weighbridge.viewWaybill}</button>
                        {tk.status === "ACTIVE" && perms.canRequestVoidTicket && <button onClick={() => handleVoidClick(tk, "REQUEST")} className="btn py-1 px-2 text-xs text-amber-400">{t.weighbridge.requestVoid}</button>}
                        {tk.status === "VOID_PENDING" && perms.canApproveVoidTicket && <button onClick={() => handleVoidClick(tk, "APPROVE")} className="btn btn-danger py-1 px-2 text-xs">{t.weighbridge.approveVoid}</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        </div>
      </div>

      {/* Waybill Drawer */}
      {selectedWaybill && (
        <div className="fixed inset-0 z-50 flex justify-end" style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)" }}>
          <div className="surface drawer-panel w-full max-w-md h-full rounded-none p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
                <div>
                  <h3 className="text-sm font-semibold">{t.weighbridge.waybillTitle}</h3>
                  <p className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{selectedWaybill.ticketNumber} · {selectedWaybill.scaleDeviceId}</p>
                </div>
                <button onClick={() => setSelectedWaybill(null)} className="chip no-print" aria-label={t.weighbridge.close}><X className="h-4 w-4" /></button>
              </div>
              <div className="flex justify-center p-4 rounded-xl bg-white"><QRCodeSVG value={JSON.stringify({ tkt: selectedWaybill.ticketNumber, plate: selectedWaybill.truckPlate, netKg: selectedWaybill.netWeightKg, hash: selectedWaybill.qrPayloadHash })} size={136} /></div>
              <div className="terminal p-3 mono text-[11px] text-center">{t.weighbridge.qrSealLabel}: {selectedWaybill.qrPayloadHash}</div>
              <div className="space-y-2 text-xs">
                <Row label={t.weighbridge.truckPlate} val={selectedWaybill.truckPlate} mono />
                <Row label={t.weighbridge.driverName} val={selectedWaybill.driverName} />
                <Row label={t.weighbridge.driverTazkira} val={selectedWaybill.driverTazkira} mono />
                <Row label={t.weighbridge.counterparty} val={selectedWaybill.counterpartyName} />
                <Row label={t.weighbridge.saltGrade} val={t.grades[selectedWaybill.saltGrade]} />
                <Row label={t.weighbridge.destination} val={t.destinations[selectedWaybill.destinationType]} />
              </div>
              <div className="grid grid-cols-3 gap-2 surface p-3 text-center">
                <div><div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>{t.weighbridge.grossKg}</div><div className="mono font-semibold text-sm">{formatNumber(selectedWaybill.grossWeightKg, 0)}</div></div>
                <div><div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>{t.weighbridge.tareKg}</div><div className="mono font-semibold text-sm">{formatNumber(selectedWaybill.tareWeightKg, 0)}</div></div>
                <div><div className="text-[10.5px]" style={{ color: "var(--green)" }}>{t.weighbridge.netKg}</div><div className="mono font-bold text-sm" style={{ color: "var(--green)" }}>{formatNumber(selectedWaybill.netWeightKg, 0)} {t.common.kg}</div></div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4 mt-4 no-print" style={{ borderTop: "1px solid var(--border-hair)" }}>
              <button onClick={() => printThermalWaybillPdf(selectedWaybill, lang)} className="btn btn-primary"><Printer className="h-3.5 w-3.5" /> {t.weighbridge.printThermalPdf}</button>
              <button onClick={() => setSelectedWaybill(null)} className="btn btn-ghost">{t.weighbridge.close}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function localDateTimeValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function uniqueValues(values: string[]) { return [...new Set(values.map((v) => v.trim()).filter(Boolean))].slice(0, 80); }
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="field-label">{label}</span>{children}</label>;
}
function Row({ label, val, mono }: { label: string; val: string; mono?: boolean }) {
  return <div className="flex justify-between gap-2 pb-1.5" style={{ borderBottom: "1px solid var(--border-hair)" }}><span style={{ color: "var(--text-muted)" }}>{label}</span><span className={`font-medium ${mono ? "mono" : ""}`}>{val}</span></div>;
}
function StatusBadge({ status, t }: { status: WeighbridgeTicket["status"]; t: TranslationDict }) {
  if (status === "ACTIVE") return <span className="status-dot green">{t.common.active}</span>;
  if (status === "VOID_PENDING") return <span className="status-dot amber">{t.common.voidPending}</span>;
  return <span className="status-dot rose">{t.common.voided}</span>;
}
