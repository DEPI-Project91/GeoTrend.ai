import { Link } from "react-router";
import { ArrowRight, ChartNoAxesCombined, MapPinned, Sparkles } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";

const steps = [
  ["01", "Sign in with a demo account", "No backend, no setup needed"],
  ["02", "Explore listing-based segments", "Median prices by region and type"],
  ["03", "Estimate a price", "Gradient boosting in the browser"],
] as const;

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-6 lg:px-12">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="hidden text-sm text-muted-foreground sm:inline">Property intelligence</span>
        </div>
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost">
            <Link to="/login">Sign in</Link>
          </Button>
          <Button asChild className="rounded-lg">
            <Link to="/login">Explore demo</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1440px] gap-10 px-6 pb-16 pt-8 lg:grid-cols-[1.05fr_.95fr] lg:px-12 lg:pt-14">
        <section className="max-w-[640px]">
          <p className="text-xs font-semibold tracking-[0.14em] text-primary">GEOTREND AI / PROPERTY INTELLIGENCE</p>
          <h1 className="mt-5 text-[40px] font-bold leading-[1.08] tracking-[-0.045em] sm:text-[56px]">
            Clarity starts
            <br />
            with data.
          </h1>
          <p className="mt-6 max-w-[540px] text-base leading-7 text-muted-foreground sm:text-lg">
            Explore listing-based market segments and estimate property prices with a trained gradient-boosting model.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className="h-12 rounded-lg px-6 text-base">
              <Link to="/login">
                Explore the demo <ArrowRight className="ms-2 size-4" aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-12 rounded-lg px-6 text-base">
              <Link to="/login">I already have a demo account</Link>
            </Button>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              { Icon: ChartNoAxesCombined, title: "Overview", body: "Segments by region and type" },
              { Icon: MapPinned, title: "Map", body: "Approximate region prices" },
              { Icon: Sparkles, title: "Predict", body: "Gradient-boosting model" },
            ].map(({ Icon, title, body }) => (
              <div key={title} className="rounded-xl border bg-white p-4">
                <Icon className="size-5 text-primary" aria-hidden />
                <p className="mt-3 text-sm font-semibold">{title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <aside className="relative overflow-hidden rounded-2xl bg-[#0F172A] p-8 text-[#F1F5F9] lg:p-12">
          <div className="absolute -right-24 -top-24 size-[320px] rounded-full border border-white/10" />
          <p className="relative text-xs font-semibold tracking-[0.14em] text-[#818CF8]">HOW IT WORKS</p>
          <div className="relative mt-10 space-y-8">
            {steps.map(([n, title, body]) => (
              <div key={n} className="grid grid-cols-[40px_1fr] gap-4">
                <span className="pt-0.5 text-xs font-semibold text-[#818CF8]">{n}</span>
                <div>
                  <h2 className="text-base font-semibold">{title}</h2>
                  <p className="mt-1.5 text-sm text-[#94A3B8]">{body}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="relative mt-12 flex items-start gap-3 rounded-xl border border-[#31507B] bg-[#1E3A5F] p-4">
            <Sparkles className="mt-0.5 size-5 shrink-0 text-[#60A5FA]" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-[#BFDBFE]">Asking-price data</p>
              <p className="mt-1 text-xs leading-5 text-[#93C5FD]">
                Trained on Property Finder Egypt listings collected in September 2025.
              </p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
