import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logActivity } from "@/features/activity/log";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { PasswordStrength } from "@/features/auth/components/PasswordStrength";
import { createAccount } from "@/features/auth/accountStore";
import { passwordStrength } from "@/features/auth/passwordRules";
import { useAuthStore } from "@/store/auth";

export function RegisterPage() {
  const navigate = useNavigate();
  const signIn = useAuthStore((state) => state.signIn);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!passwordStrength(password).valid) {
      setError("Password does not meet all requirements.");
      return;
    }
    setBusy(true);
    try {
      const account = await createAccount({ name, email, password });
      signIn(account);
      logActivity("login", "Account created");
      navigate("/overview", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this account.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <header>
        <span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-foreground">
          Create account
        </span>
        <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Start exploring</h1>
        <p className="mt-3 text-base text-muted-foreground">Accounts start with investor access in this browser.</p>
      </header>

      <FormBanner
        variant="warning"
        title="Demo: your account is stored only in this browser. Do not reuse a real password."
        className="mt-6"
      />

      <form onSubmit={onSubmit} className="mt-6 space-y-5">
        {error ? <FormBanner variant="error" title={error} /> : null}

        <div className="space-y-2">
          <Label htmlFor="name">Full name</Label>
          <Input
            id="name"
            autoComplete="name"
            required
            placeholder="Your name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-12 rounded-lg border-slate-300 bg-white text-base"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-12 rounded-lg border-slate-300 bg-white text-base"
          />
        </div>

        <div className="space-y-3">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            required
            placeholder="Create a password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <PasswordStrength password={password} />
        </div>

        <div className="flex items-start gap-3">
          <Checkbox
            id="terms"
            checked={acceptedTerms}
            onCheckedChange={(checked) => setAcceptedTerms(checked === true)}
            aria-label="I agree to the terms"
          />
          <Label htmlFor="terms" className="cursor-pointer text-sm font-normal leading-relaxed">
            I agree to the terms of this local demo.
          </Label>
        </div>

        <Button type="submit" className="h-12 w-full rounded-lg text-base" disabled={busy || !acceptedTerms}>
          {busy ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link to="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Login
        </Link>
      </p>
    </AuthLayout>
  );
}
