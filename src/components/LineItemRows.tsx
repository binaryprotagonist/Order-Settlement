"use client";

import { Trash2, Plus } from "lucide-react";

export interface Row {
  key: number;
  description: string;
  quantity: string;
  unitPrice: string;
}

export const emptyRow = (key: number): Row => ({
  key,
  description: "",
  quantity: "1",
  unitPrice: "",
});

export function rowsSubtotal(rows: Row[]): number {
  return (
    rows.reduce((sum, r) => {
      const q = Number(r.quantity);
      const p = Number(r.unitPrice);
      return Number.isFinite(q) && Number.isFinite(p) ? sum + Math.round(q * p * 100) : sum;
    }, 0) / 100
  );
}

export function toLineItemPayload(rows: Row[]) {
  return rows.map((r) => ({
    description: r.description,
    quantity: Number(r.quantity),
    unitPrice: Number(r.unitPrice),
  }));
}

const inputClass =
  "rounded-lg border border-border bg-surface px-3.5 py-2 text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/15 disabled:opacity-60 disabled:bg-background/40";

export function LineItemRows({
  rows,
  onChange,
  disabled = false,
}: {
  rows: Row[];
  onChange: (rows: Row[]) => void;
  disabled?: boolean;
}) {
  const update = (key: number, patch: Partial<Row>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const remove = (key: number) => {
    if (rows.length > 1) onChange(rows.filter((r) => r.key !== key));
  };

  return (
    <div className="space-y-3.5">
      {rows.map((row, i) => (
        <div
          key={row.key}
          className="space-y-2 rounded-xl border border-border/50 bg-surface/30 p-3.5 sm:space-y-0 sm:border-0 sm:bg-transparent sm:p-0 sm:grid sm:gap-3 sm:grid-cols-[1fr_6rem_8rem_2.5rem] sm:items-center"
        >
          <input
            aria-label={`Line ${i + 1} description`}
            value={row.description}
            onChange={(e) => update(row.key, { description: e.target.value })}
            required
            disabled={disabled}
            placeholder="Item description (e.g. Software Consulting)"
            className={inputClass}
          />
          <div className="grid gap-2.5 grid-cols-[1fr_1.5fr_auto] items-center sm:contents">
            <input
              aria-label={`Line ${i + 1} quantity`}
              type="number"
              min={1}
              step={1}
              value={row.quantity}
              onChange={(e) => update(row.key, { quantity: e.target.value })}
              required
              disabled={disabled}
              placeholder="Qty"
              className={`tabular ${inputClass}`}
            />
            <input
              aria-label={`Line ${i + 1} unit price`}
              type="number"
              min={0}
              step="0.01"
              value={row.unitPrice}
              onChange={(e) => update(row.key, { unitPrice: e.target.value })}
              required
              disabled={disabled}
              placeholder="0.00"
              className={`tabular ${inputClass}`}
            />
            <button
              type="button"
              onClick={() => remove(row.key)}
              disabled={disabled || rows.length === 1}
              aria-label={`Remove line ${i + 1}`}
              className="flex items-center justify-center rounded-lg border border-border bg-surface text-muted transition-all hover:bg-background hover:text-danger hover:border-danger/30 disabled:opacity-40 disabled:hover:text-muted disabled:hover:border-border cursor-pointer w-10 h-[38px] sm:w-full sm:h-9 text-sm"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AddLineButton({
  rows,
  onChange,
  disabled,
}: {
  rows: Row[];
  onChange: (rows: Row[]) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange([...rows, emptyRow(Date.now())])}
      disabled={disabled}
      className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-foreground transition-all hover:bg-background active:scale-[0.98] disabled:opacity-40 cursor-pointer shadow-sm hover:border-muted/30"
    >
      <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
      Add line
    </button>
  );
}
