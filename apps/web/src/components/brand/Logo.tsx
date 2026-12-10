import { cn } from "@/components/ui/utils";

export function Logo({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
    const file = tone === "light" ? "logo-horizontal-dark.svg" : "logo-horizontal-light.svg";
  const src = `${import.meta.env.BASE_URL}brand/${file}`;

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
