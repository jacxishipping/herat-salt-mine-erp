"use client";

import React, { useState } from "react";
import { DataTable } from "@/components/DataTable";
import { Fuel, Mountain, Plus } from "lucide-react";
import {
  ExtractionLog,
  ExtractionMethod,
  FleetAsset,
  MineZone,
  UserRole,
} from "@/types/erp";
import { TranslationDict } from "@/lib/i18n";
import { formatTranslationTemplate } from "@/lib/runtime-translations";
import { formatNumber } from "@/lib/currency";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

interface ExtractionModuleProps {
  t: TranslationDict;
  lang: "en" | "fa" | "ps";
  role: UserRole;
  zones: MineZone[];
  fleetAssets?: FleetAsset[];
  extractionLogs: ExtractionLog[];
  onCreateExtraction: (
    log: Omit<ExtractionLog, "id" | "syncedAt" | "syncState">
  ) => Promise<void>;
  onFleetMaintenance?: (
    assetId: string,
    action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN",
    downtimeDeltaHrs: number,
    note: string
  ) => Promise<void>;
}

const FLEET_ASSETS = [
  { code: "EXC-CAT336-02", label: "fleetExcavator" },
  { code: "LDR-KOM950-01", label: "fleetWheelLoader" },
  { code: "TRK-HINO-05", label: "fleetDumpTruck" },
  { code: "CRUSH-METSO-01", label: "fleetPrimaryCrusher" },
  { code: "GEN-CAT500-01", label: "fleetGenerator" },
] as const;

export function ExtractionModule({
  t,
  lang,
  role,
  zones,
  fleetAssets = [],
  extractionLogs,
  onCreateExtraction,
  onFleetMaintenance,
}: ExtractionModuleProps) {
  const perms = ROLE_PERMISSIONS[role];
  const [showForm, setShowForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [zoneId, setZoneId] = useState(zones[0]?.id || "zone-ghr-01");
  const [shiftCode, setShiftCode] = useState<"SHIFT_A_DAY" | "SHIFT_B_NIGHT">(
    "SHIFT_A_DAY"
  );
  const [method, setMethod] = useState<ExtractionMethod>(
    "ROCK_BLASTING_CUTTING"
  );
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rawTonnageMt, setRawTonnageMt] = useState("");
  const [crewLeadName, setCrewLeadName] = useState("");
  const [equipmentCode, setEquipmentCode] = useState(fleetAssets[0]?.assetCode || "");
  const [fuelUsedL, setFuelUsedL] = useState("");
  const [engineHoursDelta, setEngineHoursDelta] = useState("");
  const [moisturePct, setMoisturePct] = useState("");
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const selectedZone = zones.find((z) => z.id === zoneId) || zones[0];
    if (!selectedZone) {
      setErrorMsg(t.extraction.zoneRequired);
      return;
    }
    try {
      await onCreateExtraction({
      clientSyncId: crypto.randomUUID(),
      zoneId: selectedZone.id,
      zoneCode: selectedZone.code,
      shiftCode,
      logDate,
      method,
      rawTonnageMt: Number(rawTonnageMt),
      crewLeadName: crewLeadName.trim(),
      equipmentCode: equipmentCode.split(" ")[0],
      fuelUsedL: Number(fuelUsedL) || 0,
      engineHoursDelta: Number(engineHoursDelta) || 0,
      moisturePct: Number(moisturePct) || 0,
      notes: notes.trim() || undefined,
      offlineCreatedAt: new Date().toISOString(),
      });
      setShowForm(false);
      setCrewLeadName("");
      setNotes("");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : t.extraction.saveFailed);
    }
  }

  async function handleFleetMaintenance(
    assetId: string,
    action: "COMPLETE_SERVICE" | "LOG_BREAKDOWN",
    downtimeDeltaHrs: number,
    note: string
  ) {
    if (!onFleetMaintenance) return;
    setErrorMsg(null);
    try {
      await onFleetMaintenance(assetId, action, downtimeDeltaHrs, note);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : t.extraction.fleetUpdateFailed);
    }
  }

  return (
    <div className="space-y-5 anim-enter">
      {errorMsg ? <p className="text-xs text-rose-400" role="alert">{errorMsg}</p> : null}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight">
            {t.extraction.title}
          </h2>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
            {t.extraction.subtitle}
          </p>
        </div>
        {perms.canCreateExtractionLog && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="btn btn-primary shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.extraction.logExtractionBtn}
          </button>
        )}
      </div>

      {/* Zone Quota Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {zones.map((z) => {
          const pct = Math.min(
            100,
            Math.round((z.todayExtractedMt / z.dailyTargetMt) * 100)
          );
          const name =
            lang === "fa" ? z.nameFa : lang === "ps" ? z.namePs : z.nameEn;
          return (
            <div key={z.id} className="surface surface-lift p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="chip active mono text-[11px]">{z.code}</span>
                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {z.region} · {z.zoneType}
                </span>
              </div>
              <h3 className="text-sm font-semibold">{name}</h3>
              <div className="flex justify-between text-xs tnum" style={{ color: "var(--text-secondary)" }}>
                <span>
                  {t.extraction.targetProgress}:{" "}
                  <strong className="mono" style={{ color: "var(--text-primary)" }}>
                    {formatNumber(z.todayExtractedMt, 1)} / {z.dailyTargetMt} {t.common.mt}
                  </strong>
                </span>
                <span className="mono font-semibold" style={{ color: "var(--accent)" }}>{pct}%</span>
              </div>
              <div
                className="h-1.5 w-full rounded-full overflow-hidden"
                style={{ background: "var(--bg-elevated)" }}
              >
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, background: "var(--accent)" }}
                />
              </div>
              <div
                className="flex justify-between text-[11px] mono pt-1"
                style={{ color: "var(--text-muted)" }}
              >
                <span>
                  {t.extraction.reserves}: {formatNumber(z.estimatedReservesMt, 0)}{" "}
                  {t.common.mt}
                </span>
                <span>{z.gpsCoords}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* New Extraction Form */}
      {showForm && perms.canCreateExtractionLog && (
        <form onSubmit={handleSubmit} className="surface p-5 space-y-4 anim-enter">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.zone}</span>
              <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="field w-full">
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.code} — {lang === "fa" ? z.nameFa : lang === "ps" ? z.namePs : z.nameEn}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.shift}</span>
              <select value={shiftCode} onChange={(e) => setShiftCode(e.target.value as "SHIFT_A_DAY" | "SHIFT_B_NIGHT")} className="field w-full">
                <option value="SHIFT_A_DAY">{t.extraction.shiftDay}</option>
                <option value="SHIFT_B_NIGHT">{t.extraction.shiftNight}</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.method}</span>
              <select value={method} onChange={(e) => setMethod(e.target.value as ExtractionMethod)} className="field w-full">
                {Object.entries(t.methods).map(([k, label]) => (<option key={k} value={k}>{label}</option>))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.date}</span>
              <input type="date" required value={logDate} onChange={(e) => setLogDate(e.target.value)} className="field w-full" />
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.rawTonnage}</span>
              <input type="number" step="0.1" required min={0.5} value={rawTonnageMt} onChange={(e) => setRawTonnageMt(e.target.value)} className="field w-full mono" />
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.crewLead}</span>
              <input required value={crewLeadName} onChange={(e) => setCrewLeadName(e.target.value)} className="field w-full" placeholder={t.extraction.crewLeadPlaceholder} />
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.equipment}</span>
              <select value={equipmentCode} onChange={(e) => setEquipmentCode(e.target.value)} className="field w-full">
                {fleetAssets.length > 0
                  ? fleetAssets.map((asset) => (<option key={asset.assetCode} value={asset.assetCode}>{asset.assetCode}</option>))
                  : FLEET_ASSETS.map((asset) => (<option key={asset.code} value={asset.code}>{asset.code} ({t.extraction[asset.label]})</option>))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.fuelLiters}</span>
              <input type="number" required min={0} value={fuelUsedL} onChange={(e) => setFuelUsedL(e.target.value)} className="field w-full mono" />
            </label>
            <label className="block space-y-1.5">
              <span className="field-label">{t.extraction.engineHours} / {t.extraction.moisturePct}</span>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="0.5" min={0} value={engineHoursDelta} onChange={(e) => setEngineHoursDelta(e.target.value)} className="field w-full mono" />
                <input type="number" step="0.1" min={0} value={moisturePct} onChange={(e) => setMoisturePct(e.target.value)} className="field w-full mono" />
              </div>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="field-label">{t.extraction.notes}</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="field w-full" placeholder={t.extraction.notesPlaceholder} />
          </label>

          <div
            className="flex justify-end gap-2 pt-3"
            style={{ borderTop: "1px solid var(--border-hair)" }}
          >
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn btn-ghost"
            >
              {t.weighbridge.close}
            </button>
            <button type="submit" className="btn btn-primary">
              {t.extraction.submitLog}
            </button>
          </div>
        </form>
      )}

      {/* Extraction Table */}
      <div className="surface overflow-hidden">
        <div className="table-wrap">
          <DataTable tableId="extraction-logs" name={t.nav.extraction} numericColumns={[5, 6]} className="w-full text-start text-xs">
            <thead>
              <tr>
                <th>{t.extraction.zone}</th>
                <th>{t.extraction.shift}</th>
                <th>{t.extraction.method}</th>
                <th>{t.extraction.crewLead}</th>
                <th>{t.extraction.equipment}</th>
                <th className="text-end">{t.extraction.rawTonnage}</th>
                <th className="text-end">{t.extraction.fuelLiters}</th>
                <th>{t.weighbridge.status}</th>
              </tr>
            </thead>
            <tbody>
              {extractionLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 mono font-medium">
                      <Mountain className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                      {log.zoneCode}
                    </span>
                  </td>
                  <td className="px-4 py-3" style={{ color: "var(--text-secondary)" }}>
                    {log.shiftCode === "SHIFT_A_DAY"
                      ? t.extraction.shiftDay
                      : t.extraction.shiftNight}
                  </td>
                  <td className="px-4 py-3" style={{ color: "var(--text-secondary)" }}>
                    {t.methods[log.method]}
                  </td>
                  <td className="px-4 py-3 font-medium">{log.crewLeadName}</td>
                  <td className="px-4 py-3 mono" style={{ color: "var(--text-muted)" }}>
                    {log.equipmentCode} ({log.engineHoursDelta} {t.common.hours})
                  </td>
                  <td className="px-4 py-3 text-end mono font-semibold">
                    {formatNumber(log.rawTonnageMt, 1)} {t.common.mt}
                  </td>
                  <td className="px-4 py-3 text-end mono">
                    <span className="inline-flex items-center gap-1" style={{ color: "var(--amber)" }}>
                      <Fuel className="h-3 w-3" />
                      {log.fuelUsedL} {t.common.liters}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={log.syncState === "SYNCED" ? "status-dot green" : "status-dot amber"}>
                      {log.syncState === "SYNCED" ? t.common.synced : t.common.pending}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      </div>
      {/* Fleet Preventive Maintenance & Breakdown Downtime */}
      {fleetAssets.length > 0 && (
        <div className="surface overflow-hidden">
          <div className="table-header-icon justify-between">
            <span>{t.extraction.fleetMaintenanceTitle}</span>
            <span className="mono text-[11px]" style={{ color: "var(--text-muted)" }}>{t.extraction.serviceIntervals}</span>
          </div>
          <div className="table-wrap">
            <DataTable tableId="fleet-maintenance" name={t.extraction.fleetTableName} numericColumns={[1, 2, 3]} actionColumns={[5]} className="w-full text-start text-xs">
              <thead>
                <tr>
                  <th>{t.extraction.asset}</th>
                  <th className="text-end">{t.extraction.engineHoursHeader}</th>
                  <th className="text-end">{t.extraction.nextService}</th>
                  <th className="text-end">{t.extraction.downtimeMonth}</th>
                  <th>{t.weighbridge.status}</th>
                  <th className="text-end">{t.weighbridge.actions}</th>
                </tr>
              </thead>
              <tbody>
                {fleetAssets.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3">
                      <div className="mono font-medium">{f.assetCode}</div>
                      <div style={{ color: "var(--text-muted)" }}>{f.name}</div>
                    </td>
                    <td className="px-4 py-3 text-end mono">{f.engineHours}</td>
                    <td className="px-4 py-3 text-end mono">{f.nextServiceHours}</td>
                    <td className="px-4 py-3 text-end mono" style={{ color: "var(--amber)" }}>
                      {f.downtimeHoursMonth} {t.common.hours}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          f.status === "OPERATIONAL"
                            ? "text-emerald-400"
                            : f.status === "SERVICE_DUE"
                            ? "text-amber-400"
                            : "text-rose-400"
                        }
                      >
                        ● {fleetStatusLabel(f.status, t)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-end space-x-1.5">
                      {perms.canCreateExtractionLog && onFleetMaintenance && (
                        <>
                          <button
                            onClick={() =>
                              handleFleetMaintenance(
                                f.id,
                                "COMPLETE_SERVICE",
                                0,
                                "Preventive 500-hr service completed"
                              )
                            }
                            className="btn py-1 px-2 text-[11px]"
                          >
                            {t.extraction.completeService}
                          </button>
                          <button
                            onClick={() =>
                              handleFleetMaintenance(
                                f.id,
                                "LOG_BREAKDOWN",
                                2.5,
                                "Logged field breakdown (+2.5h)"
                              )
                            }
                            className="btn btn-danger py-1 px-2 text-[11px]"
                          >
                            {formatTranslationTemplate(t.extraction.logBreakdown, { hours: 2.5 })}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </div>
      )}
    </div>
  );
}

function fleetStatusLabel(status: FleetAsset["status"], t: TranslationDict) {
  const labels: Record<FleetAsset["status"], string> = {
    OPERATIONAL: t.extraction.operational,
    SERVICE_DUE: t.extraction.serviceDue,
    MAINTENANCE: t.extraction.maintenance,
    DOWN: t.extraction.down,
  };
  return labels[status];
}
