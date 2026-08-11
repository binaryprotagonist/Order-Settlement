"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorBanner } from "@/components/ui";
import type { ApiErrorBody } from "@/lib/api";
import { Loader2, AlertCircle } from "lucide-react";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === "signup";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    const data = new FormData(e.currentTarget);

    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: String(data.get("email") ?? ""),
        password: String(data.get("password") ?? ""),
      }),
    });

    if (!res.ok) {
      const body = (await res.json()) as ApiErrorBody;
      setError({ message: body.error.message, hint: body.error.hint });
      setFieldErrors(body.error.details ?? {});
      setSubmitting(false);
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && <ErrorBanner message={error.message} hint={error.hint} />}

      <Field
        label="Email Address"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        errors={fieldErrors.email}
      />
      
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete={isSignup ? "new-password" : "current-password"}
        placeholder="••••••••"
        errors={fieldErrors.password}
        hint={isSignup ? "At least 8 characters required." : undefined}
      />

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-accent py-2.5 text-xs font-bold uppercase tracking-wider text-accent-fg shadow-button transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
      >
        {submitting ? (
          <>
            <Loader2 className="animate-spin h-3.5 w-3.5 text-accent-fg" />
            Processing…
          </>
        ) : isSignup ? (
          "Create Account"
        ) : (
          "Sign In"
        )}
      </button>

      <div className="pt-2 text-center text-xs font-medium text-muted">
        {isSignup ? "Already registered? " : "New client? "}
        <Link
          href={isSignup ? "/login" : "/signup"}
          className="font-bold text-accent hover:text-accent/80 transition-colors cursor-pointer"
        >
          {isSignup ? "Log in here" : "Register a free account"}
        </Link>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  type,
  placeholder,
  autoComplete,
  errors,
  hint,
}: {
  label: string;
  name: string;
  type: string;
  placeholder?: string;
  autoComplete?: string;
  errors?: string[];
  hint?: string;
}) {
  const invalid = Boolean(errors?.length);
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-xs font-bold uppercase tracking-wider text-muted cursor-pointer">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${name}-error` : undefined}
        className={`w-full rounded-lg border bg-surface px-3.5 py-2 text-sm font-medium outline-none transition-all focus:ring-2 focus:ring-accent/15 ${
          invalid
            ? "border-danger focus:border-danger"
            : "border-border focus:border-accent"
        }`}
      />
      {invalid ? (
        <p id={`${name}-error`} className="text-xs font-semibold text-danger animate-fade-in flex items-center gap-1">
          <AlertCircle className="h-3 w-3" strokeWidth={2.5} />
          {errors!.join(" ")}
        </p>
      ) : (
        hint && <p className="text-[10px] font-semibold text-muted/65 italic">{hint}</p>
      )}
    </div>
  );
}
