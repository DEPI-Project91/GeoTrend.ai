import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logActivity } from "@/features/activity/log";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { authenticate, landingRouteForRole } from "@/features/auth/authService";
import { canAttemptLogin, clearLoginFailures, loginBlockRemaining, recordFailedLogin } from "@/features/auth/loginThrottle";
import { useAuthStore } from "@/store/auth";

export function LoginPage() {
  const navigate = useNavigate();
  const signIn = useAuthStore((state) => state.signIn);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blockRemaining, setBlockRemaining] = useState(() => loginBlockRemaining());
  const blocked = blockRemaining > 0;

  useEffect(() => {
    if (!blocked) return;
    const timer = window.setInterval(() => setBlockRemaining(loginBlockRemaining()), 1000);
    return () => window.clearInterval(timer);
  }, [blocked]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || blocked) return;
    setInvalid(false);
    setBusy(true);
    const identity = await authenticate(email, password).catch(() => null);
    if (!identity) {
      setInvalid(true);
      setBlockRemaining(recordFailedLogin());
      setBusy(false);
      return;
    }
    clearLoginFailures();
    signIn(identity);
    logActivity("login", "Signed in");
    navigate(landingRouteForRole(identity.role), { replace: true });
  }

  return (
    <AuthLayout>
      <header>
        <span className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-foreground">
          Workspace access
        </span>
        <h1 className="mt-5 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Welcome back</h1>
        <p className="mt-3 text-base text-muted-foreground">Sign in to explore the property intelligence workspace.</p>
      </header>

      <form onSubmit={onSubmit} className="mt-6 space-y-5">
        {invalid && !blocked ? <FormBanner variant="error" title="Email or password is incorrect" /> : null}
        {blocked ? (
          <FormBanner variant="warning" title="Demo protection">
            Too many failed attempts. Try again in {Math.ceil(blockRemaining / 1000)} seconds.
          </FormBanner>
        ) : null}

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

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <Button type="submit" className="h-12 w-full rounded-lg text-base" disabled={busy || blocked}>
          {busy ? "Signing in…" : "Login"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to GeoTrend?{" "}
        <Link to="/register" className="font-medium text-primary underline-offset-4 hover:underline">
          Create account
        </Link>
      </p>
    </AuthLayout>
  );
}
