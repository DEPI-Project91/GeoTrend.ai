import { Check, Circle } from "lucide-react";
import { cn } from "@/components/ui/utils";
import { passwordStrength } from "@/features/auth/passwordRules";

export function PasswordStrength({ password }: { password: string }) {
  const { rules, score, valid } = passwordStrength(password);
  const label = score === 0 ? "Enter a password" : valid ? "Strong" : score >= 2 ? "Fair" : "Weak";

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">Password strength</span>
          <span className={cn(valid ? "text-emerald-700" : "text-muted-foreground")}>{label}</span>
        </div>
        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Password strength"
          aria-valuemin={0}
          aria-valuemax={rules.length}
          aria-valuenow={score}
        >
          <div
            className={cn(
              "h-full rounded-full transition-all",
              valid ? "bg-emerald-600" : score >= 2 ? "bg-amber-500" : "bg-red-500",
            )}
            style={{ width: `${(score / rules.length) * 100}%` }}
          />
        </div>
      </div>
      <ul className="grid gap-1.5 text-xs sm:grid-cols-2">
        {rules.map((rule) => (
          <li key={rule.id} className={cn("flex items-center gap-1.5", rule.passed ? "text-emerald-700" : "text-muted-foreground")}>
            {rule.passed ? <Check className="size-3.5" aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
            {rule.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
