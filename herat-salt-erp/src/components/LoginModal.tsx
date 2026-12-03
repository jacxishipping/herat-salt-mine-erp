"use client";

import React, { useEffect, useRef, useState } from "react";
import { KeyRound, LoaderCircle, ShieldCheck, X } from "lucide-react";
import type { TranslationDict } from "@/lib/i18n";
import { UserRole } from "@/types/erp";

interface LoginModalProps {
  onSuccess: (auth: {
    token: string;
    fullName: string;
    role: UserRole;
    email: string;
  }) => void;
  onClose: () => void;
  canClose?: boolean;
  text: TranslationDict["login"];
}

export function LoginModal({ onSuccess, onClose, canClose = true, text }: LoginModalProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    emailRef.current?.focus();
    if (!canClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canClose, onClose]);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        const statusMessages: Record<number, string> = {
          400: text.emailPasswordRequired,
          401: text.invalidCredentials,
          503: text.authServiceUnavailable,
        };
        const serverMessage = typeof data.error === "string" ? data.error : undefined;
        throw new Error(statusMessages[res.status] ?? serverMessage ?? text.loginFailed);
      }
      onSuccess({
        token: data.token,
        fullName: data.user.fullName,
        role: data.user.role,
        email,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : text.authenticationFailed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:pt-20"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-dialog-title"
      onMouseDown={canClose ? onClose : undefined}
      style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
    >
      <div className="surface modal-card w-full max-w-md p-5 space-y-4" onMouseDown={(event) => event.stopPropagation()}>
        <div
          className="flex items-center justify-between pb-3"
          style={{ borderBottom: "1px solid var(--border-hair)" }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" style={{ color: "var(--text-muted)" }} />
            <span id="login-dialog-title" className="text-sm font-semibold">
              {text.title}
            </span>
          </div>
          {canClose ? (
            <button type="button" onClick={onClose} className="chip" aria-label={text.closeDialog}>
              <X className="h-4 w-4" />
            </button>
          ) : (
            <span className="chip opacity-0" aria-hidden="true"><X className="h-4 w-4" /></span>
          )}
        </div>

        <form onSubmit={submitLogin} className="space-y-3">
          <label className="block space-y-1">
            <span className="field-label">{text.operatorEmail}</span>
            <input ref={emailRef} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field w-full mono" />
          </label>
          <label className="block space-y-1">
            <span className="field-label">{text.password}</span>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="field w-full mono" />
          </label>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full"
          >
            {loading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
            {loading ? text.authenticating : text.signInIssueJwt}
          </button>
        </form>

      </div>
    </div>
  );
}
