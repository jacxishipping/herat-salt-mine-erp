"use client";

import React, { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import type { LangCode } from "@/types/erp";
import { UI_TEXT } from "@/lib/ui-text";
import { applyTranslationOverrides } from "@/lib/runtime-translations";

export const UiLanguage = createContext<LangCode>("en");
export const UiTextOverrides = createContext<Record<string, string>>({});

function useUiText() {
  const lang = useContext(UiLanguage);
  const overrides = useContext(UiTextOverrides);
  return useMemo(() => applyTranslationOverrides(UI_TEXT[lang], overrides), [lang, overrides]);
}

export function AsyncForm({ children, onSubmit, className, ...props }: Omit<React.FormHTMLAttributes<HTMLFormElement>, "onSubmit"> & { onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void> }) {
  const ui = useUiText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Array<{ control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement; message: string }>>([]);
  const submitting = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const id = useId();
  const previousFocus = useRef<Element | null>(null);
  useEffect(() => {
    previousFocus.current = document.activeElement;
    return () => {
      const previous = previousFocus.current;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    if (error) feedback.current?.focus();
  }, [error]);

  return <form {...props} ref={form} className={className} noValidate aria-busy={busy} aria-describedby={error || invalid.length ? id : undefined}
    onInputCapture={(event) => {
      const control = event.target;
      if (control instanceof HTMLElement) {
        control.removeAttribute("aria-invalid");
        control.removeAttribute("aria-errormessage");
        setInvalid((items) => items.filter((item) => item.control !== control));
      }
    }}
    onSubmit={async (event) => {
      event.preventDefault();
      if (submitting.current) return;
      const controls = Array.from(event.currentTarget.elements).filter((control): control is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement => control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement);
      const errors = controls.filter((control) => !control.validity.valid).map((control) => {
        control.setAttribute("aria-invalid", "true");
        control.setAttribute("aria-errormessage", id);
        const label = control.labels?.[0]?.querySelector("span")?.textContent || control.getAttribute("aria-label") || control.name;
        return { control, message: `${label ? `${label}: ` : ""}${control.validationMessage}` };
      });
      setInvalid(errors);
      if (errors.length) { errors[0].control.focus(); return; }
      submitting.current = true;
      setBusy(true);
      setError(null);
      try { await onSubmit(event); }
      catch (failure) { setError(failure instanceof Error ? failure.message : ui.saveFailed); }
      finally { submitting.current = false; setBusy(false); }
    }}>
    <fieldset disabled={busy} className="async-fields">{children}</fieldset>
    {(busy || error || invalid.length > 0) && <div id={id} ref={feedback} tabIndex={-1} className={`form-feedback ${error || invalid.length ? "form-error" : ""}`} role={error || invalid.length ? "alert" : "status"}>
      {busy ? ui.saving : error}
      {invalid.map((item, index) => <p key={index}><button className="validation-link" type="button" onClick={() => item.control.focus()}>{item.message}</button></p>)}
    </div>}
  </form>;
}

export function AsyncButton({ children, onClick, disabled, ...props }: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & { onClick: () => unknown | Promise<unknown> }) {
  const ui = useUiText();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <><button {...props} type="button" disabled={disabled || busy} aria-busy={busy} onClick={async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try { await onClick(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : ui.saveFailed); }
    finally { inFlight.current = false; setBusy(false); }
  }}>{busy ? ui.saving : children}</button>{error && <span className="action-error" role="alert">{error}</span>}</>;
}
