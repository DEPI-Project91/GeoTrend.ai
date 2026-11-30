import { cn } from "@/components/ui/utils";

export function Logo({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  const src =
    tone === "light" ? "/brand/logo-horizontal-dark.svg" : "/brand/logo-horizontal-light.svg";

  return (
    <img
      src={src}
      alt="GeoTrend AI"
      width={330}
      height={67}
      className={cn("block h-auto w-[180px]", className)}
    />
  );
}
