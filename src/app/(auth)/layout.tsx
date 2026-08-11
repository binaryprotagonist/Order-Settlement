import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { CircleDollarSign } from "lucide-react";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getSession()) redirect("/dashboard");

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-12 overflow-hidden bg-background">
      {/* Decorative premium background grid elements */}
      <div className="absolute inset-0 z-0 opacity-30 pointer-events-none">
        <div className="absolute -top-[40%] -left-[20%] w-[80%] h-[80%] rounded-full bg-accent/10 blur-[120px]" />
        <div className="absolute -bottom-[40%] -right-[20%] w-[80%] h-[80%] rounded-full bg-indigo-500/10 blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-md animate-fade-in">
        {/* Brand header */}
        <div className="mb-6 text-center flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-fg shadow-lg shadow-accent/25 mb-4">
            <CircleDollarSign className="h-6 w-6" strokeWidth={2.5} />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-foreground bg-gradient-to-r from-foreground via-foreground/90 to-foreground/85 bg-clip-text">
            Order<span className="text-accent">Settlement</span>
          </h1>
          <p className="mt-2 text-sm font-medium text-muted">
            Enterprise Order Settlement &amp; Payment Ledger
          </p>
        </div>

        {/* Form Container Panel */}
        <div className="rounded-2xl border border-border/80 bg-surface/90 shadow-premium p-6 sm:p-8 backdrop-blur-sm">
          {children}
        </div>
      </div>
    </div>
  );
}
