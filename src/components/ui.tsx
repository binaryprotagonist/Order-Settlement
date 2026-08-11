import Link from "next/link";
import { STATUS_LABELS, type OrderStatus } from "@/lib/status";
import { AlertCircle, FileText } from "lucide-react";

/** Status is the primary scanning cue on the dashboard, so each one gets its own styling. */
const STATUS_CLASSES: Record<OrderStatus, { bg: string; text: string; dot: string; border: string }> = {
  pending: {
    bg: "bg-slate-500/10",
    text: "text-slate-700 dark:text-slate-300",
    dot: "bg-slate-400 dark:bg-slate-500",
    border: "border-slate-500/20",
  },
  partially_paid: {
    bg: "bg-amber-500/10",
    text: "text-amber-800 dark:text-amber-400",
    dot: "bg-amber-500 dark:bg-amber-400",
    border: "border-amber-500/20",
  },
  paid: {
    bg: "bg-emerald-500/10",
    text: "text-emerald-800 dark:text-emerald-400",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    border: "border-emerald-500/20",
  },
  overdue: {
    bg: "bg-rose-500/10",
    text: "text-rose-800 dark:text-rose-400",
    dot: "bg-rose-500 dark:bg-rose-400 animate-pulse",
    border: "border-rose-500/20",
  },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const cfg = STATUS_CLASSES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold tracking-wide h-8 ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function Money({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`tabular font-mono font-medium ${className}`}>
      {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value)}
    </span>
  );
}

/** Field-level validation messages, keyed off the API's `error.details`. */
export function FieldError({ errors }: { errors?: string[] }) {
  if (!errors?.length) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-danger animate-fade-in">
      <AlertCircle className="h-3.5 w-3.5" strokeWidth={2.5} />
      {errors.join(" ")}
    </p>
  );
}

export function DateText({ value }: { value: string }) {
  return (
    <time dateTime={value} className="tabular font-mono text-xs">
      {new Date(value).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })}
    </time>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-card-border bg-surface shadow-premium ${className}`}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-border pb-4">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl bg-gradient-to-r from-foreground via-foreground/90 to-foreground/75 bg-clip-text break-all">
          {title}
        </h1>
        {subtitle && <p className="mt-1.5 text-xs sm:text-sm text-muted font-medium">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2.5 shrink-0 sm:mt-1">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, hint }: { message: string; hint?: string }) {
  return (
    <div
      role="alert"
      className="flex gap-3 rounded-xl border border-danger/25 bg-danger-bg px-4 py-3.5 text-sm text-danger shadow-sm animate-fade-in"
    >
      <AlertCircle className="h-5 w-5 shrink-0" strokeWidth={2} />
      <div>
        <p className="font-semibold">{message}</p>
        {hint && <p className="mt-1 text-xs opacity-90 leading-relaxed">{hint}</p>}
      </div>
    </div>
  );
}

export function EmptyState({ title, body, cta }: { title: string; body: string; cta?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 text-accent">
        <FileText className="h-6 w-6" strokeWidth={2} />
      </div>
      <p className="text-base font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{body}</p>
      {cta && <div className="mt-6">{cta}</div>}
    </div>
  );
}

export function ButtonLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-fg shadow-button transition-all hover:brightness-105 active:scale-[0.98] cursor-pointer"
    >
      {children}
    </Link>
  );
}
