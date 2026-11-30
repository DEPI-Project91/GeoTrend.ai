import type { ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";

const SUPPORT = "mailto:TODO_SUPPORT_EMAIL"; // TODO: replace with the real support address

const highlights = [
  "Instant price estimates with a realistic range",
  "Price map by region and city",
  "Model accuracy you can inspect",
];

/** Split layout used by Login. Desktop: indigo brand panel (5/12) + form column. Mobile: tinted header band + form. */
export function AuthLayout({ children, mobileLabel = "PROPERTY INTELLIGENCE" }: { children: ReactNode; mobileLabel?: string }) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[5fr_7fr]">
      {/* Brand panel (desktop only) */}
      <aside className="hidden flex-col justify-between bg-[#312E81] p-16 text-white lg:flex">
        <Logo tone="light" className="w-[180px]" />

        <div className="max-w-[472px]">
          <p className="text-xs font-medium tracking-[0.18em] text-indigo-200">REAL ESTATE INTELLIGENCE</p>
          <h2 className="mt-5 text-[40px] font-semibold leading-[1.2] tracking-tight">
            Know the market.
            <br />
            Price with confidence.
          </h2>
          <p className="mt-6 max-w-[420px] text-base leading-relaxed text-indigo-200">
            AI-powered property price estimates for Egypt, built on real listings.
          </p>

          <div className="mt-10 rounded-xl bg-white p-6 text-slate-900">
            <p className="text-xl font-semibold">One workspace. A clearer market.</p>
            <ul className="mt-5 space-y-4">
              {highlights.map((h) => (
                <li key={h} className="flex items-center gap-3 text-sm text-slate-600">
                  <CircleCheck className="size-5 shrink-0 text-emerald-600" aria-hidden />
                  {h}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div>
          <p className="text-sm text-indigo-200">Honest about uncertainty. Built on real listings.</p>
          <p className="mt-4 text-xs text-indigo-300/80">© 2026 GeoTrend AI</p>
        </div>
      </aside>

      {/* Form column */}
      <main className="flex min-h-screen flex-col">
        <div className="flex h-[104px] items-center justify-between bg-secondary px-6 lg:hidden">
          <Logo className="w-[180px]" />
          <span className="text-xs font-medium tracking-[0.14em] text-primary">{mobileLabel}</span>
        </div>

        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col px-6 py-8 lg:px-0 lg:py-16">
          <p className="hidden text-sm text-muted-foreground lg:block">
            Need help?{" "}
            <a href={SUPPORT} className="font-medium text-primary hover:underline">
              Contact support
            </a>
          </p>

          <div className="flex flex-1 flex-col justify-center py-8">{children}</div>

          <p className="hidden text-xs text-muted-foreground lg:block">
            © 2026 GeoTrend AI &nbsp;·&nbsp; <a href="/privacy" className="hover:underline">Privacy</a> &nbsp;·&nbsp;{" "}
            <a href="/terms" className="hover:underline">Terms</a>
          </p>
          <p className="text-center text-sm text-muted-foreground lg:hidden">
            Need help?{" "}
            <a href={SUPPORT} className="font-medium text-primary hover:underline">
              Contact support
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
