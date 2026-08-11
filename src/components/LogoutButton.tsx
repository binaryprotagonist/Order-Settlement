"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    startTransition(() => {
      router.replace("/login");
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={pending}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-foreground transition-all hover:bg-background active:scale-[0.98] disabled:opacity-60 cursor-pointer shadow-sm hover:border-muted/30"
    >
      <LogOut className="h-3.5 w-3.5" strokeWidth={2.5} />
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
