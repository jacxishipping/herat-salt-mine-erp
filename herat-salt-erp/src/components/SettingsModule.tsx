"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { applyTranslationOverrides, flattenTranslations, formatTranslationTemplate, validateTranslationCatalog } from "@/lib/runtime-translations";
import { TRANSLATIONS } from "@/lib/i18n";
import type { TranslationDict } from "@/lib/i18n";
import { PHASE2_TRANSLATIONS } from "@/lib/i18n-phase2";
import type { Phase2Dict } from "@/lib/i18n-phase2";
import { DATA_TABLE_LABELS } from "@/lib/data-table-labels";
import { UI_TEXT } from "@/lib/ui-text";
import { Lock } from "lucide-react";
import {
  AppSettings,
  CustomerAccount,
  DEFAULT_APP_SETTINGS,
  LangCode,
  MineZone,
  OperatorAccount,
  TranslationCatalog,
  UserRole,
  Warehouse,
} from "@/types/erp";

interface SettingsSnapshot {
  appSettings: AppSettings;
  translationCatalog: TranslationCatalog;
  usdToAfn: number;
  zones: MineZone[];
  warehouses: Warehouse[];
  customers: CustomerAccount[];
  operators: OperatorAccount[];
}

interface SettingsModuleProps {
  t: TranslationDict;
  t2: Phase2Dict;
  role: UserRole;
  lang: LangCode;
  onLanguageChange: (lang: LangCode) => void;
  loadSettings: () => Promise<SettingsSnapshot>;
  saveSettings: (body: Record<string, unknown>) => Promise<string | null>;
  onChanged: () => Promise<void>;
}

const ROLES: UserRole[] = [
  "MINE_OWNER",
  "SITE_OPS_MANAGER",
  "WEIGHBRIDGE_CLERK",
  "WAREHOUSE_OFFICER",
  "FINANCE_OFFICER",
  "HSE_COMPLIANCE_OFFICER",
];

export function SettingsModule({ t, t2, role, lang, onLanguageChange, loadSettings, saveSettings, onChanged }: SettingsModuleProps) {
  const labels = t2.settings;
  const loadFailed = labels.loadFailed;
  const [snapshot, setSnapshot] = useState<SettingsSnapshot | null>(null);
  const [company, setCompany] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [usdToAfn, setUsdToAfn] = useState(71.5);
  const [translationCatalog, setTranslationCatalog] = useState<TranslationCatalog>({ en: {}, fa: {}, ps: {} });
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ui = useMemo(() => applyTranslationOverrides(UI_TEXT[lang], translationCatalog[lang]), [lang, translationCatalog]);
  const [newOperator, setNewOperator] = useState<OperatorAccount & { password: string }>({
    email: "",
    fullName: "",
    role: "WEIGHBRIDGE_CLERK",
    isActive: true,
    phone: "",
    password: "",
  });

  useEffect(() => {
    if (role !== "MINE_OWNER") return;
    let cancel = false;
    loadSettings()
      .then((data) => {
        if (cancel) return;
        setSnapshot(data);
        setCompany(data.appSettings);
        setUsdToAfn(data.usdToAfn);
        setTranslationCatalog(data.translationCatalog || { en: {}, fa: {}, ps: {} });
      })
      .catch(() => setError(loadFailed));
    return () => {
      cancel = true;
    };
  }, [role, loadSettings, loadFailed]);

  async function commit(body: Record<string, unknown>, success: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const failure = await saveSettings(body);
      if (failure) {
        setError(failure);
        return false;
      }
      setMessage(success);
      await onChanged();
      const data = await loadSettings();
      setSnapshot(data);
      setCompany(data.appSettings);
      setUsdToAfn(data.usdToAfn);
      setTranslationCatalog(data.translationCatalog || { en: {}, fa: {}, ps: {} });
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : labels.saveFailed);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (role !== "MINE_OWNER") {
    return (
      <div className="space-y-6 anim-enter">
        <div className="surface p-10 text-center space-y-3">
          <Lock className="mx-auto h-5 w-5 text-slate-400" />
          <h3 className="text-sm font-semibold">{labels.title}</h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            {labels.restrictedDescription}
          </p>
        </div>
        <LanguagePreference labels={labels} lang={lang} onLanguageChange={onLanguageChange} />
      </div>
    );
  }

  if (!snapshot) {
    return <div className="surface p-8 text-sm">{labels.loading}</div>;
  }

  return (
    <div className="space-y-6 anim-enter">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight">{labels.title}</h2>
        <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
          {labels.description}
        </p>
      </div>
      {message ? <p role="status" className="text-xs text-emerald-400">{message}</p> : null}
      {error ? <p role="alert" className="form-feedback form-error">{error}</p> : null}
      {busy && <p role="status">{ui.saving}</p>}
      <LanguagePreference labels={labels} lang={lang} onLanguageChange={onLanguageChange} />
      <TranslationsEditor
        labels={labels}
        catalog={translationCatalog}
        onSave={(catalog) => commit({ section: "translations", catalog }, t2.settings.translationsSaved)}
      />
      <fieldset disabled={busy} className="async-fields">
      <section className="surface p-4 space-y-3">
        <h3 className="text-xs font-semibold " style={{ color: "var(--text-secondary)" }}>
          {labels.companyRates}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <Field label={labels.companyName} value={company.companyName} onChange={(value) => setCompany({ ...company, companyName: value })} />
          <Field label={labels.mompLicense} value={company.mompLicenseNo} onChange={(value) => setCompany({ ...company, mompLicenseNo: value })} />
          <Field label={labels.taxId} value={company.taxIdTin} onChange={(value) => setCompany({ ...company, taxIdTin: value })} />
          <Field label={labels.scaleDevice} value={company.scaleDeviceId} onChange={(value) => setCompany({ ...company, scaleDeviceId: value })} />
          <Field label={labels.royaltyRate} value={String(company.mompRoyaltyRateAfnPerMt)} onChange={(value) => setCompany({ ...company, mompRoyaltyRateAfnPerMt: Number(value) })} />
          <Field label={labels.targetMargin} value={String(company.defaultMarginPct)} onChange={(value) => setCompany({ ...company, defaultMarginPct: Number(value) })} />
          <Field label={labels.usdToAfn} value={String(usdToAfn)} onChange={(value) => setUsdToAfn(Number(value))} />
        </div>
        <button
          className="btn btn-primary"
          onClick={() => commit({ section: "company", ...company, usdToAfn }, labels.companySaved)}
        >
          {labels.saveCompanyRates}
        </button>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold " style={{ color: "var(--text-secondary)" }}>
          {labels.quarryZones}
        </h3>
        {snapshot.zones.map((zone) => (
          <ZoneEditor key={zone.code + JSON.stringify(zone)} labels={labels} zone={zone} onSave={(next) => commit({ section: "zone", ...next }, formatTranslationTemplate(labels.zoneSaved, { code: next.code }))} />
        ))}
        {snapshot.zones.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noZones}</p> : null}
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold " style={{ color: "var(--text-secondary)" }}>
          {labels.warehouses}
        </h3>
        {snapshot.warehouses.map((warehouse) => (
          <WarehouseEditor
            key={warehouse.code + JSON.stringify(warehouse)}
            labels={labels}
            warehouse={warehouse}
            onSave={(next) => commit({ section: "warehouse", ...next }, formatTranslationTemplate(labels.warehouseSaved, { code: next.code }))}
          />
        ))}
        {snapshot.warehouses.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noWarehouses}</p> : null}
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold " style={{ color: "var(--text-secondary)" }}>
          {labels.buyers}
        </h3>
        {snapshot.customers.map((customer) => (
          <CustomerEditor
            key={customer.code + JSON.stringify(customer)}
            labels={labels}
            customerTypes={t2.finance.customerTypes}
            customer={customer}
            onSave={(next) => commit({ section: "customer", ...next }, formatTranslationTemplate(labels.buyerSaved, { name: next.companyName }))}
          />
        ))}
        {snapshot.customers.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noBuyers}</p> : null}
      </section>

      <section className="surface p-4 space-y-3">
        <h3 className="text-xs font-semibold " style={{ color: "var(--text-secondary)" }}>
          {labels.operators}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <Field label={labels.newOperatorName} value={newOperator.fullName} onChange={(value) => setNewOperator({ ...newOperator, fullName: value })} />
          <Field label={labels.email} value={newOperator.email} onChange={(value) => setNewOperator({ ...newOperator, email: value })} />
          <Select label={labels.role} value={newOperator.role} options={ROLES.map((value) => ({ value, label: t.roles[value] }))} onChange={(value) => setNewOperator({ ...newOperator, role: value as UserRole })} />
          <Field label={labels.password} value={newOperator.password} onChange={(value) => setNewOperator({ ...newOperator, password: value })} />
          <button
            className="btn btn-primary self-end"
            onClick={async () => {
              const saved = await commit({ section: "operator", ...newOperator }, labels.operatorSaved);
              if (saved) {
                setNewOperator({ email: "", fullName: "", role: "WEIGHBRIDGE_CLERK", isActive: true, phone: "", password: "" });
              }
            }}
          >
            {labels.addOperator}
          </button>
        </div>
        {snapshot.operators.map((operator) => (
          <OperatorEditor
            key={operator.email + JSON.stringify(operator)}
            labels={labels}
            roles={t.roles}
            operator={operator}
            onSave={(next) => commit({ section: "operator", ...next }, labels.operatorSaved)}
          />
        ))}
        {snapshot.operators.length === 0 ? <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noOperators}</p> : null}
      </section>
      </fieldset>
    </div>
  );
}

function TranslationsEditor({
  catalog,
  onSave,
  labels,
}: {
  catalog: TranslationCatalog;
  onSave: (catalog: TranslationCatalog) => Promise<boolean>;
  labels: Phase2Dict["settings"];
}) {
  const [activeLang, setActiveLang] = useState<LangCode>("en");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<TranslationCatalog>(catalog);
  const [error, setError] = useState<string | null>(null);

  const defaults = {
    en: { ...flattenTranslations(TRANSLATIONS.en), ...flattenTranslations(PHASE2_TRANSLATIONS.en), ...flattenTranslations(UI_TEXT.en), ...flattenTranslations(DATA_TABLE_LABELS.en) },
    fa: { ...flattenTranslations(TRANSLATIONS.fa), ...flattenTranslations(PHASE2_TRANSLATIONS.fa), ...flattenTranslations(UI_TEXT.fa), ...flattenTranslations(DATA_TABLE_LABELS.fa) },
    ps: { ...flattenTranslations(TRANSLATIONS.ps), ...flattenTranslations(PHASE2_TRANSLATIONS.ps), ...flattenTranslations(UI_TEXT.ps), ...flattenTranslations(DATA_TABLE_LABELS.ps) },
  } satisfies Record<LangCode, Record<string, string>>;

  const rows = Object.entries(defaults[activeLang])
    .filter(([key, value]) => {
      const needle = query.trim().toLowerCase();
      return !needle || key.toLowerCase().includes(needle) || value.toLowerCase().includes(needle) || String(draft[activeLang][key] || "").toLowerCase().includes(needle);
    })
    .sort(([left], [right]) => left.localeCompare(right));

  function setValue(key: string, value: string) {
    setDraft((current) => {
      const next = { ...current[activeLang] };
      if (value) next[key] = value;
      else delete next[key];
      return { ...current, [activeLang]: next };
    });
  }

  async function save() {
    try {
      const validated = validateTranslationCatalog(draft);
      for (const lang of ["en", "fa", "ps"] as const) {
        for (const key of Object.keys(validated[lang])) {
          if (!(key in defaults[lang])) {
            throw new Error(formatTranslationTemplate(labels.unknownTranslationKey, { language: lang, key }));
          }
        }
      }
      setError(null);
      await onSave(validated);
    } catch (failure) {
      setError(translationEditorError(failure, labels.translationSaveFailed, labels));
    }
  }

  function resetLanguage() {
    setDraft((current) => ({ ...current, [activeLang]: {} }));
  }

  function exportCatalog() {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "herat-salt-erp-translations.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importCatalog(file: File) {
    try {
      const imported = validateTranslationCatalog(JSON.parse(await file.text()));
      for (const lang of ["en", "fa", "ps"] as const) {
        for (const key of Object.keys(imported[lang])) {
          if (!(key in defaults[lang])) {
            throw new Error(formatTranslationTemplate(labels.unknownTranslationKey, { language: lang, key }));
          }
        }
      }
      setDraft(imported);
      setError(null);
    } catch (failure) {
      setError(translationEditorError(failure, labels.translationImportFailed, labels));
    }
  }

  return (
    <section className="surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider">{labels.translationsTitle}</h3>
          <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>{labels.translationsDescription}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="btn cursor-pointer">
            {labels.import}
            <input className="sr-only" type="file" accept=".json,application/json" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importCatalog(file);
            }} />
          </label>
          <button type="button" className="btn" onClick={exportCatalog}>{labels.export}</button>
          <button type="button" className="btn" onClick={resetLanguage}>{formatTranslationTemplate(labels.resetLanguage, { language: labels.languages[activeLang] })}</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()}>{labels.saveTranslations}</button>
        </div>
      </div>
      {error && <p role="alert" className="form-feedback form-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {(["en", "fa", "ps"] as const).map((lang) => (
          <button key={lang} type="button" className={`chip ${activeLang === lang ? "active" : ""}`} onClick={() => setActiveLang(lang)}>
            {labels.languages[lang]}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">{labels.searchTranslations}</span>
        <input className="field w-full max-w-md text-xs" type="search" aria-label={labels.searchTranslations} placeholder={labels.searchPlaceholder} value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="max-h-[420px] overflow-auto" style={{ borderTop: "1px solid var(--border-hair)" }}>
        {rows.map(([key, defaultValue]) => (
          <label key={key} className="grid grid-cols-1 md:grid-cols-2 gap-3 py-3" style={{ borderBottom: "1px solid var(--border-hair)" }}>
            <span className="min-w-0">
              <code className="block text-[10px] break-all" style={{ color: "var(--text-muted)" }}>{key}</code>
              <span className="block text-xs mt-1">{defaultValue}</span>
            </span>
            <input
              className="field w-full text-xs"
              value={draft[activeLang][key] ?? ""}
              placeholder={defaultValue}
              onChange={(event) => setValue(key, event.target.value)}
            />
          </label>
        ))}
        {rows.length === 0 ? <p className="py-4 text-xs" style={{ color: "var(--text-secondary)" }}>{labels.noTranslationMatches}</p> : null}
      </div>
    </section>
  );
}

function translationEditorError(
  failure: unknown,
  fallback: string,
  labels: Phase2Dict["settings"],
) {
  if (!(failure instanceof Error)) return fallback;
  const message = failure.message;
  if (message === "Translation catalog must be an object.") return labels.invalidCatalog;
  const languageMatch = message.match(/^([a-z]{2}) translations must be an object\.$/);
  if (languageMatch) return formatTranslationTemplate(labels.invalidLanguageCatalog, { language: languageMatch[1] });
  const invalidKeyMatch = message.match(/^Invalid translation key: (.+)$/);
  if (invalidKeyMatch) return formatTranslationTemplate(labels.invalidTranslationKey, { key: invalidKeyMatch[1] });
  const unknownKeyMatch = message.match(/^Unknown translation key: (.+)$/);
  if (unknownKeyMatch) return formatTranslationTemplate(labels.unknownCatalogKey, { key: unknownKeyMatch[1] });
  const invalidValueMatch = message.match(/^Translation value for (.+) must be a string\.$/);
  if (invalidValueMatch) return formatTranslationTemplate(labels.invalidTranslationValue, { key: invalidValueMatch[1] });
  const longValueMatch = message.match(/^Translation value for (.+) is too long\.$/);
  if (longValueMatch) return formatTranslationTemplate(labels.translationValueTooLong, { key: longValueMatch[1] });
  return fallback;
}

function LanguagePreference({ labels, lang, onLanguageChange }: { labels: Phase2Dict["settings"]; lang: LangCode; onLanguageChange: (lang: LangCode) => void }) {
  return (
    <section className="surface p-4 space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
        {labels.languageSection}
      </h3>
      <label className="block space-y-1 max-w-sm">
        <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{labels.applicationLanguage}</span>
        <select
          aria-label={labels.applicationLanguage}
          className="field w-full text-xs"
          value={lang}
          onChange={(event) => onLanguageChange(event.target.value as LangCode)}
        >
          {(["en", "fa", "ps"] as const).map((value) => <option key={value} value={value}>{labels.languages[value]}</option>)}
        </select>
      </label>
      <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        {labels.languageStorageHint}
      </p>
    </section>
  );
}

function ZoneEditor({ zone, onSave, labels }: { zone: MineZone; onSave: (zone: MineZone) => void; labels: Phase2Dict["settings"] }) {
  const [draft, setDraft] = useState(zone);
  return (
    <div className="surface p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="chip active mono text-[11px]">{draft.code}</span>
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
          {labels.active}
        </label>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3">
        <Field label={labels.englishName} value={draft.nameEn} onChange={(value) => setDraft({ ...draft, nameEn: value })} />
        <Field label={labels.dariName} value={draft.nameFa} onChange={(value) => setDraft({ ...draft, nameFa: value })} />
        <Field label={labels.pashtoName} value={draft.namePs} onChange={(value) => setDraft({ ...draft, namePs: value })} />
        <Select label={labels.region} value={draft.region} options={Object.entries(labels.regions).map(([value, label]) => ({ value, label }))} onChange={(value) => setDraft({ ...draft, region: value as MineZone["region"] })} />
        <Select label={labels.zoneType} value={draft.zoneType} options={Object.entries(labels.zoneTypes).map(([value, label]) => ({ value, label }))} onChange={(value) => setDraft({ ...draft, zoneType: value as MineZone["zoneType"] })} />
        <Field label={labels.gps} value={draft.gpsCoords} onChange={(value) => setDraft({ ...draft, gpsCoords: value })} />
        <Field label={labels.reserves} value={String(draft.estimatedReservesMt)} onChange={(value) => setDraft({ ...draft, estimatedReservesMt: Number(value) })} />
        <Field label={labels.dailyTarget} value={String(draft.dailyTargetMt)} onChange={(value) => setDraft({ ...draft, dailyTargetMt: Number(value) })} />
      </div>
      <button className="btn" onClick={() => onSave(draft)}>{labels.saveZone}</button>
    </div>
  );
}

function WarehouseEditor({ warehouse, onSave, labels }: { warehouse: Warehouse; onSave: (warehouse: Warehouse) => void; labels: Phase2Dict["settings"] }) {
  const [draft, setDraft] = useState(warehouse);
  return (
    <div className="surface p-4 space-y-3">
      <span className="chip active mono text-[11px]">{draft.code}</span>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3">
        <Field label={labels.englishName} value={draft.nameEn} onChange={(value) => setDraft({ ...draft, nameEn: value })} />
        <Field label={labels.dariName} value={draft.nameFa} onChange={(value) => setDraft({ ...draft, nameFa: value })} />
        <Field label={labels.pashtoName} value={draft.namePs} onChange={(value) => setDraft({ ...draft, namePs: value })} />
        <Select
          label={labels.location}
          value={draft.locationType}
          options={Object.entries(labels.warehouseLocations).map(([value, label]) => ({ value, label }))}
          onChange={(value) => setDraft({ ...draft, locationType: value as Warehouse["locationType"] })}
        />
        <Field label={labels.capacity} value={String(draft.capacityMt)} onChange={(value) => setDraft({ ...draft, capacityMt: Number(value) })} />
      </div>
      <button className="btn" onClick={() => onSave(draft)}>{labels.saveWarehouse}</button>
    </div>
  );
}

function CustomerEditor({ customer, onSave, labels, customerTypes }: { customer: CustomerAccount; onSave: (customer: CustomerAccount) => void; labels: Phase2Dict["settings"]; customerTypes: Phase2Dict["finance"]["customerTypes"] }) {
  const [draft, setDraft] = useState(customer);
  return (
    <div className="surface p-4 space-y-3">
      <span className="chip active mono text-[11px]">{draft.code}</span>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Field label={labels.buyer} value={draft.companyName} onChange={(value) => setDraft({ ...draft, companyName: value })} />
        <Field label={labels.phone} value={draft.phone} onChange={(value) => setDraft({ ...draft, phone: value })} />
        <Select
          label={labels.type}
          value={draft.customerType}
          options={Object.entries(customerTypes).map(([value, label]) => ({ value, label }))}
          onChange={(value) => setDraft({ ...draft, customerType: value as CustomerAccount["customerType"] })}
        />
        <Select
          label={labels.currency}
          value={draft.preferredCurrency}
          options={Object.entries(labels.currencies).map(([value, label]) => ({ value, label }))}
          onChange={(value) => setDraft({ ...draft, preferredCurrency: value as CustomerAccount["preferredCurrency"] })}
        />
        <Field label={labels.creditLimit} value={String(draft.creditLimitAfn)} onChange={(value) => setDraft({ ...draft, creditLimitAfn: Number(value) })} />
        <Field label={labels.outstanding} value={String(draft.outstandingAfn)} onChange={(value) => setDraft({ ...draft, outstandingAfn: Number(value) })} />
      </div>
      <button className="btn" onClick={() => onSave(draft)}>{labels.saveBuyer}</button>
    </div>
  );
}

function OperatorEditor({
  operator,
  onSave,
  labels,
  roles,
}: {
  operator: OperatorAccount;
  onSave: (operator: OperatorAccount & { password: string }) => void;
  labels: Phase2Dict["settings"];
  roles: TranslationDict["roles"];
}) {
  const [draft, setDraft] = useState({ ...operator, password: "" });
  return (
    <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
      <Field label={labels.newOperatorName} value={draft.fullName} onChange={(value) => setDraft({ ...draft, fullName: value })} />
      <Field label={labels.email} value={draft.email} onChange={() => undefined} disabled />
      <Field label={labels.phone} value={draft.phone} onChange={(value) => setDraft({ ...draft, phone: value })} />
      <Select label={labels.role} value={draft.role} options={ROLES.map((value) => ({ value, label: roles[value] }))} onChange={(value) => setDraft({ ...draft, role: value as UserRole })} />
      <Field label={labels.newPassword} value={draft.password} onChange={(value) => setDraft({ ...draft, password: value })} />
      <div className="flex items-center gap-3">
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
          {labels.active}
        </label>
        <button className="btn" onClick={() => onSave(draft)}>{labels.save}</button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, disabled = false }: { label: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <label className="block space-y-1">
      <span className="field-label">{label}</span>
      <input className="field w-full text-xs" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<string | { value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="field-label">{label}</span>
      <select className="field w-full text-xs" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => {
          const item = typeof option === "string" ? { value: option, label: option } : option;
          return <option key={item.value} value={item.value}>{item.label}</option>;
        })}
      </select>
    </label>
  );
}
