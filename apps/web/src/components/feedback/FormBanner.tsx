import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/components/ui/utils";

type Variant = "error" | "warning" | "info" | "success";

const styles: Record<Variant, { box: string; icon: string; Icon: typeof Info }> = {
  error: { box: "border-red-200 bg-red-50 text-red-900", icon: "text-red-600", Icon: CircleAlert },
  warning: { box: "border-amber-200 bg-amber-50 text-amber-900", icon: "text-amber-600", Icon: TriangleAlert },
  info: { box: "border-blue-200 bg-blue-50 text-blue-900", icon: "text-blue-600", Icon: Info },
  success: { box: "border-emerald-200 bg-emerald-50 text-emerald-900", icon: "text-emerald-600", Icon: CircleCheck },
};

interface Props {
  variant: Variant;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function FormBanner({ variant, title, children, action, className }: Props) {
  const { box, icon, Icon } = styles[variant];
  return (
    <div
      role={variant === "error" || variant === "warning" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border p-4", box, className)}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", icon)} aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-1", "leading-relaxed opacity-90")}>{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}
