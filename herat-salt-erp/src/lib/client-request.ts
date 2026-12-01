import type { LangCode } from "@/types/erp";
import { UI_TEXT } from "@/lib/ui-text";

export async function clientFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const lang = document.documentElement.lang;
  const ui = UI_TEXT[lang === "fa" || lang === "ps" ? lang : "en"];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try { return await fetch(input, { ...init, signal: controller.signal }); }
  catch (error) {
    throw new Error(error instanceof Error && error.name === "AbortError" ? ui.timeout : ui.networkError);
  } finally { clearTimeout(timeout); }
}

export async function responseError(response: Response, lang: LangCode): Promise<string> {
  if (response.status === 401) return UI_TEXT[lang].expired;
  const text = await response.text();
  try {
    const data = JSON.parse(text) as { error?: unknown };
    if (typeof data.error === "string") return data.error;
  } catch { /* Non-JSON server errors still include their HTTP status below. */ }
  return `${UI_TEXT[lang].requestFailed} (${response.status}).`;
}
