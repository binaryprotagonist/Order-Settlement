import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { CircleDollarSign } from "lucide-react";

export function AppShell({ email, children }: { email: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-surface/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/dashboard" className="flex items-center gap-2.5 font-bold tracking-tight text-foreground transition-opacity hover:opacity-90 cursor-pointer">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-fg shadow-md shadow-accent/20">
              <CircleDollarSign className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <span className="text-lg bg-gradient-to-r from-foreground to-foreground/80 bg-clip-text">
              Order<span className="text-accent font-extrabold">Settlement</span>
            </span>
          </Link>
          <div className="flex items-center gap-4">
            <div className="hidden flex-col items-end sm:flex">
              <span className="text-xs font-semibold text-muted">Signed in as</span>
              <span className="text-xs font-medium text-foreground">{email}</span>
            </div>
            <div className="h-8 w-px bg-border/80 hidden sm:block" />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 animate-fade-in">{children}</main>
    </div>
  );
}
