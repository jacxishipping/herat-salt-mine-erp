"use client";

import React, { useEffect, useRef, useState } from "react";
import { flattenTranslations, validateTranslationCatalog } from "@/lib/runtime-translations";
import { TRANSLATIONS } from "@/lib/i18n";
import { PHASE2_TRANSLATIONS } from "@/lib/i18n-phase2";
import { DATA_TABLE_LABELS } from "@/lib/data-table-labels";
import { Lock } from "lucide-react";
import { UI_TEXT } from "@/lib/ui-text";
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

export function SettingsModule({ role, lang, onLanguageChange, loadSettings, saveSettings, onChanged }: SettingsModuleProps) {
  const ui = UI_TEXT[lang];
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<SettingsSnapshot | null>(null);
  const [company, setCompany] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [usdToAfn, setUsdToAfn] = useState(71.5);
  const [translationCatalog, setTranslationCatalog] = useState<TranslationCatalog>({ en: {}, fa: {}, ps: {} });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
        setTranslationCatalog(data.translationCatalog || { en: {}, fa: {}, ps: {} });
      })
      .catch((failure) => { if (!cancel) setError(failure instanceof Error ? failure.message : ui.loadFailed); });
    return () => {
      cancel = true;
    };
  }, [role, loadSettings, attempt, ui]);

  async function commit(body: Record<string, unknown>, success: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    let saved = false;
    try {
    const failure = await saveSettings(body);
    if (failure) {
      setError(failure);
      return false;
    }
    saved = true;
    setMessage(success);
    await onChanged();
    const data = await loadSettings();
    setSnapshot(data);
    setCompany(data.appSettings);
    setUsdToAfn(data.usdToAfn);
    return true;
    } catch (failure) {
      setError(`${saved ? `${ui.saved}. ${ui.loadFailed} ` : ""}${failure instanceof Error ? failure.message : ui.saveFailed}`);
      return saved;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (role !== "MINE_OWNER") {
    return (
      <div className="space-y-4 anim-enter">
        <LanguagePreference lang={lang} onLanguageChange={onLanguageChange} />
        <div className="surface p-10 text-center space-y-3">
          <Lock className="mx-auto h-5 w-5 text-slate-400" />
          <h3 className="text-sm font-semibold">Settings</h3>
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Only the mine owner can change the company profile, rates, sites, buyers, and operator accounts.
          </p>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return <div className="surface p-8 text-sm" role={error ? "alert" : "status"}>{error || ui.loading}{error && <button className="btn ms-3" onClick={() => { setError(null); setAttempt((value) => value + 1); }}>{ui.retry}</button>}</div>;
  }

  return (
    <div className="space-y-6 anim-enter" aria-busy={busy}>
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight">Settings</h2>
        <p className="text-[13px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
          Company profile, rates, quarry zones, warehouses, buyers, and operator accounts.
        </p>
      </div>
      {message ? <p role="status" className="text-xs text-emerald-400">{message}</p> : null}
      {error ? <p role="alert" className="form-feedback form-error">{error}</p> : null}
      {busy && <p role="status">{ui.saving}</p>}
      <LanguagePreference lang={lang} onLanguageChange={onLanguageChange} />
      <TranslationsEditor
        catalog={translationCatalog}
        onSave={(catalog) => commit({ section: "translations", catalog }, "Translations saved.")}
      />
      <fieldset disabled={busy} className="async-fields">
      <section className="surface p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          Company and rates
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <Field label="Company name" value={company.companyName} onChange={(value) => setCompany({ ...company, companyName: value })} />
          <Field label="MoMP license" value={company.mompLicenseNo} onChange={(value) => setCompany({ ...company, mompLicenseNo: value })} />
          <Field label="Tax ID" value={company.taxIdTin} onChange={(value) => setCompany({ ...company, taxIdTin: value })} />
          <Field label="Scale device" value={company.scaleDeviceId} onChange={(value) => setCompany({ ...company, scaleDeviceId: value })} />
          <Field label="Royalty AFN / MT" value={String(company.mompRoyaltyRateAfnPerMt)} onChange={(value) => setCompany({ ...company, mompRoyaltyRateAfnPerMt: Number(value) })} />
          <Field label="Target margin %" value={String(company.defaultMarginPct)} onChange={(value) => setCompany({ ...company, defaultMarginPct: Number(value) })} />
          <Field label="USD to AFN" value={String(usdToAfn)} onChange={(value) => setUsdToAfn(Number(value))} />
        </div>
        <button
          className="btn btn-primary"
          onClick={() => commit({ section: "company", ...company, usdToAfn }, "Company settings saved.")}
        >
          Save company and rates
        </button>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          Quarry zones
        </h3>
        {snapshot.zones.map((zone) => (
          <ZoneEditor key={zone.code} zone={zone} onSave={(next) => commit({ section: "zone", ...next }, `${next.code} saved.`)} />
        ))}
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          Warehouses
        </h3>
        {snapshot.warehouses.map((warehouse) => (
          <WarehouseEditor
            key={warehouse.code}
            warehouse={warehouse}
            onSave={(next) => commit({ section: "warehouse", ...next }, `${next.code} saved.`)}
          />
        ))}
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          Buyers
        </h3>
        {snapshot.customers.map((customer) => (
          <CustomerEditor
            key={customer.code}
            customer={customer}
            onSave={(next) => commit({ section: "customer", ...next }, `${next.companyName} saved.`)}
          />
        ))}
      </section>

      <section className="surface p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          Operators
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <Field label="New operator name" value={newOperator.fullName} onChange={(value) => setNewOperator({ ...newOperator, fullName: value })} />
          <Field label="Email" value={newOperator.email} onChange={(value) => setNewOperator({ ...newOperator, email: value })} />
          <Select label="Role" value={newOperator.role} options={ROLES} onChange={(value) => setNewOperator({ ...newOperator, role: value as UserRole })} />
          <Field label="Password" value={newOperator.password} onChange={(value) => setNewOperator({ ...newOperator, password: value })} />
          <button
            className="btn btn-primary self-end"
            onClick={async () => {
              const saved = await commit({ section: "operator", ...newOperator }, "Operator saved.");
              if (saved) {
                setNewOperator({ email: "", fullName: "", role: "WEIGHBRIDGE_CLERK", isActive: true, phone: "", password: "" });
              }
            }}
          >
            Add operator
          </button>
        </div>
        {snapshot.operators.map((operator) => (
          <OperatorEditor
            key={operator.email}
            operator={operator}
            onSave={(next) => commit({ section: "operator", ...next }, `${next.email} saved.`)}
          />
        ))}
      </section>
      </fieldset>
    </div>
  );
}

function TranslationsEditor({
  catalog,
  onSave,
}: {
  catalog: TranslationCatalog;
  onSave: (catalog: TranslationCatalog) => Promise<boolean>;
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
          if (!defaults[lang][key]) throw new Error(`Unknown ${lang} translation key: ${key}`);
        }
      }
      setError(null);
      await onSave(validated);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Translations could not be saved.");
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
          if (!defaults[lang][key]) throw new Error(`Unknown ${lang} translation key: ${key}`);
        }
      }
      setDraft(imported);
      setError(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Translation import failed.");
    }
  }

  return (
    <section className="surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider">Translations</h3>
          <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>Edit application text without changing source code.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="btn cursor-pointer">
            Import
            <input className="sr-only" type="file" accept=".json,application/json" onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importCatalog(file);
            }} />
          </label>
          <button type="button" className="btn" onClick={exportCatalog}>Export</button>
          <button type="button" className="btn" onClick={resetLanguage}>Reset {activeLang.toUpperCase()}</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()}>Save translations</button>
        </div>
      </div>
      {error && <p role="alert" className="form-feedback form-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {(["en", "fa", "ps"] as const).map((lang) => (
          <button key={lang} type="button" className={`chip ${activeLang === lang ? "active" : ""}`} onClick={() => setActiveLang(lang)}>
            {lang === "en" ? "English" : lang === "fa" ? "Dari" : "Pashto"}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">Search translations</span>
        <input className="field w-full max-w-md text-xs" type="search" placeholder="Search keys or text..." value={query} onChange={(event) => setQuery(event.target.value)} />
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
      </div>
    </section>
  );
}

function LanguagePreference({ lang, onLanguageChange }: { lang: LangCode; onLanguageChange: (lang: LangCode) => void }) {
  return (
    <section className="surface p-4 space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
        Language and translation
      </h3>
      <label className="block space-y-1 max-w-sm">
        <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>Application language</span>
        <select
          aria-label="Application language"
          className="field w-full text-xs"
          value={lang}
          onChange={(event) => onLanguageChange(event.target.value as LangCode)}
        >
          <option value="en">English</option>
          <option value="fa">Dari (دری)</option>
          <option value="ps">Pashto (پښتو)</option>
        </select>
      </label>
      <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
        The selected language is saved in this browser.
      </p>
    </section>
  );
}

function ZoneEditor({ zone, onSave }: { zone: MineZone; onSave: (zone: MineZone) => void }) {
  const [draft, setDraft] = useState(zone);
  const [previous, setPrevious] = useState(zone);
  if (previous !== zone) {
    setPrevious(zone);
    setDraft(zone);
  }
  return (
    <div className="surface p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="chip active mono text-[11px]">{draft.code}</span>
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
          Active
        </label>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3">
        <Field label="English name" value={draft.nameEn} onChange={(value) => setDraft({ ...draft, nameEn: value })} />
        <Field label="Dari name" value={draft.nameFa} onChange={(value) => setDraft({ ...draft, nameFa: value })} />
        <Field label="Pashto name" value={draft.namePs} onChange={(value) => setDraft({ ...draft, namePs: value })} />
        <Select label="Region" value={draft.region} options={["Ghoryan", "Kuhsan"]} onChange={(value) => setDraft({ ...draft, region: value as MineZone["region"] })} />
        <Select label="Type" value={draft.zoneType} options={["PIT", "TUNNEL", "BRINE_PAN"]} onChange={(value) => setDraft({ ...draft, zoneType: value as MineZone["zoneType"] })} />
        <Field label="GPS" value={draft.gpsCoords} onChange={(value) => setDraft({ ...draft, gpsCoords: value })} />
        <Field label="Reserves MT" value={String(draft.estimatedReservesMt)} onChange={(value) => setDraft({ ...draft, estimatedReservesMt: Number(value) })} />
        <Field label="Daily target MT" value={String(draft.dailyTargetMt)} onChange={(value) => setDraft({ ...draft, dailyTargetMt: Number(value) })} />
      </div>
      <button className="btn" onClick={() => onSave(draft)}>Save zone</button>
    </div>
  );
}

function WarehouseEditor({ warehouse, onSave }: { warehouse: Warehouse; onSave: (warehouse: Warehouse) => void }) {
  const [draft, setDraft] = useState(warehouse);
  const [previous, setPrevious] = useState(warehouse);
  if (previous !== warehouse) {
    setPrevious(warehouse);
    setDraft(warehouse);
  }
  return (
    <div className="surface p-4 space-y-3">
      <span className="chip active mono text-[11px]">{draft.code}</span>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-4 gap-3">
        <Field label="English name" value={draft.nameEn} onChange={(value) => setDraft({ ...draft, nameEn: value })} />
        <Field label="Dari name" value={draft.nameFa} onChange={(value) => setDraft({ ...draft, nameFa: value })} />
        <Field label="Pashto name" value={draft.namePs} onChange={(value) => setDraft({ ...draft, namePs: value })} />
        <Select
          label="Location"
          value={draft.locationType}
          options={["ON_SITE_STOCKPILE", "HERAT_CITY_DEPOT", "BORDER_STAGING"]}
          onChange={(value) => setDraft({ ...draft, locationType: value as Warehouse["locationType"] })}
        />
        <Field label="Capacity MT" value={String(draft.capacityMt)} onChange={(value) => setDraft({ ...draft, capacityMt: Number(value) })} />
      </div>
      <button className="btn" onClick={() => onSave(draft)}>Save warehouse</button>
    </div>
  );
}

function CustomerEditor({ customer, onSave }: { customer: CustomerAccount; onSave: (customer: CustomerAccount) => void }) {
  const [draft, setDraft] = useState(customer);
  const [previous, setPrevious] = useState(customer);
  if (previous !== customer) {
    setPrevious(customer);
    setDraft(customer);
  }
  return (
    <div className="surface p-4 space-y-3">
      <span className="chip active mono text-[11px]">{draft.code}</span>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Field label="Buyer" value={draft.companyName} onChange={(value) => setDraft({ ...draft, companyName: value })} />
        <Field label="Phone" value={draft.phone} onChange={(value) => setDraft({ ...draft, phone: value })} />
        <Select
          label="Type"
          value={draft.customerType}
          options={["WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER"]}
          onChange={(value) => setDraft({ ...draft, customerType: value as CustomerAccount["customerType"] })}
        />
        <Select
          label="Currency"
          value={draft.preferredCurrency}
          options={["AFN", "USD"]}
          onChange={(value) => setDraft({ ...draft, preferredCurrency: value as CustomerAccount["preferredCurrency"] })}
        />
        <Field label="Credit limit" value={String(draft.creditLimitAfn)} onChange={(value) => setDraft({ ...draft, creditLimitAfn: Number(value) })} />
        <Field label="Outstanding" value={String(draft.outstandingAfn)} onChange={(value) => setDraft({ ...draft, outstandingAfn: Number(value) })} />
      </div>
      <button className="btn" onClick={() => onSave(draft)}>Save buyer</button>
    </div>
  );
}

function OperatorEditor({
  operator,
  onSave,
}: {
  operator: OperatorAccount;
  onSave: (operator: OperatorAccount & { password: string }) => void;
}) {
  const [draft, setDraft] = useState({ ...operator, password: "" });
  const [previous, setPrevious] = useState(operator);
  if (previous !== operator) {
    setPrevious(operator);
    setDraft({ ...operator, password: "" });
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end pt-3" style={{ borderTop: "1px solid var(--border-hair)" }}>
      <Field label="Name" value={draft.fullName} onChange={(value) => setDraft({ ...draft, fullName: value })} />
      <Field label="Email" value={draft.email} onChange={() => undefined} />
      <Field label="Phone" value={draft.phone} onChange={(value) => setDraft({ ...draft, phone: value })} />
      <Select label="Role" value={draft.role} options={ROLES} onChange={(value) => setDraft({ ...draft, role: value as UserRole })} />
      <Field label="New password" value={draft.password} onChange={(value) => setDraft({ ...draft, password: value })} />
      <div className="flex items-center gap-3">
        <label className="text-xs flex items-center gap-2">
          <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
          Active
        </label>
        <button className="btn" onClick={() => onSave(draft)}>Save</button>
      </div>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{label}</span>
      <input className="field w-full text-xs" value={value} onChange={(event) => onChange(event.target.value)} />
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
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{label}</span>
      <select className="field w-full text-xs" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}
