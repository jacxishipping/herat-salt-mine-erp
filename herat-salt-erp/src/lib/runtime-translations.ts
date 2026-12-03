import type { LangCode, TranslationCatalog } from "@/types/erp";
import { DATA_TABLE_LABELS } from "@/lib/data-table-labels";
import { TRANSLATIONS } from "@/lib/i18n";
import { PHASE2_TRANSLATIONS } from "@/lib/i18n-phase2";
import { UI_TEXT } from "@/lib/ui-text";

export const EMPTY_TRANSLATION_CATALOG: TranslationCatalog = {
  en: {},
  fa: {},
  ps: {},
};

export function flattenTranslations(value: unknown, prefix = ""): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const flattened: Record<string, string> = {};
  for (const [key, nested] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof nested === "string") flattened[path] = nested;
    else Object.assign(flattened, flattenTranslations(nested, path));
  }
  return flattened;
}

export const BUILT_IN_TRANSLATION_KEYS: ReadonlySet<string> = new Set([
  ...Object.keys(flattenTranslations(TRANSLATIONS.en)),
  ...Object.keys(flattenTranslations(PHASE2_TRANSLATIONS.en)),
  ...Object.keys(flattenTranslations(UI_TEXT.en)),
  ...Object.keys(flattenTranslations(DATA_TABLE_LABELS.en)),
]);

export function validateTranslationCatalog(
  input: unknown,
  allowedKeys?: ReadonlySet<string>
): TranslationCatalog {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Translation catalog must be an object.");
  }
  const source = input as Record<string, unknown>;
  const catalog: TranslationCatalog = {
    en: {},
    fa: {},
    ps: {},
  };
  for (const lang of ["en", "fa", "ps"] as const) {
    const values = source[lang];
    if (values === undefined) continue;
    if (!values || typeof values !== "object" || Array.isArray(values)) {
      throw new Error(`${lang} translations must be an object.`);
    }
    for (const [key, value] of Object.entries(values)) {
      if (!/^[A-Za-z0-9_.-]{1,180}$/.test(key)) {
        throw new Error(`Invalid translation key: ${key}`);
      }
      if (allowedKeys && !allowedKeys.has(key)) {
        throw new Error(`Unknown translation key: ${key}`);
      }
      if (typeof value !== "string") {
        throw new Error(`Translation value for ${key} must be a string.`);
      }
      if (value.length > 2000) {
        throw new Error(`Translation value for ${key} is too long.`);
      }
      catalog[lang][key] = value;
    }
  }
  return catalog;
}

export function mergeTranslationCatalog(
  defaults: unknown,
  overrides: TranslationCatalog,
  lang: LangCode
): Record<string, string> {
  return {
    ...flattenTranslations(defaults),
    ...validateTranslationCatalog(overrides)[lang],
  };
}

export function translate(
  defaults: unknown,
  overrides: TranslationCatalog,
  lang: LangCode,
  key: string,
  fallback = key
): string {
  const catalog = mergeTranslationCatalog(defaults, overrides, lang);
  return catalog[key] ?? fallback;
}

export function formatTranslationTemplate(
  template: string,
  values: Readonly<Record<string, string | number>> = {}
): string {
  return template.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (placeholder, key: string) => {
    if (!Object.hasOwn(values, key)) return placeholder;
    const value = values[key];
    return value === undefined ? placeholder : String(value);
  });
}

export function applyTranslationOverrides<T extends object>(
  defaults: T,
  overrides: Record<string, string>
): T {
  const result = structuredClone(defaults);
  for (const [key, value] of Object.entries(overrides)) {
    if (!value) continue;
    const parts = key.split(".");
    if (!parts.length) continue;
    let target = result as Record<string, unknown>;
    for (const part of parts.slice(0, -1)) {
      if (!target[part] || typeof target[part] !== "object") target[part] = {};
      target = target[part] as Record<string, unknown>;
    }
    target[parts.at(-1)!] = value;
  }
  return result;
}
