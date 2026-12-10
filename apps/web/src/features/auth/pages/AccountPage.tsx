import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { logActivity } from "@/features/activity/log";
import { PasswordInput } from "@/features/auth/components/PasswordInput";
import { PasswordStrength } from "@/features/auth/components/PasswordStrength";
import {
  changeAccountPassword,
  deleteOwnAccount,
  fetchAccount,
  updateAccountName,
  type Account,
} from "@/features/auth/accountStore";
import { passwordStrength } from "@/features/auth/passwordRules";
import { useAuthStore } from "@/store/auth";

export function AccountPage() {
  const navigate = useNavigate();
  const session = useAuthStore((state) => state.session);
  const signOut = useAuthStore((state) => state.signOut);
  const updateSessionName = useAuthStore((state) => state.updateSessionName);
  const [account, setAccount] = useState<Account | null>(null);
  const [name, setName] = useState(session?.name ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    fetchAccount(sessionId).then(setAccount).catch(() => setError("Could not load your account."));
  }, [sessionId]);

  async function onNameSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!account) return;
    try {
      const updated = await updateAccountName(account.id, name);
      setAccount(updated);
      updateSessionName(updated.name);
      logActivity("change name", "Account name updated");
      setMessage("Name updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Account could not be updated.");
    }
  }

  async function onPasswordSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!account) return;
    if (!passwordStrength(newPassword).valid) {
      setError("Password does not meet all requirements.");
      return;
    }
    try {
      await changeAccountPassword(account.email, currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      logActivity("change password", "Account password updated");
      setMessage("Password updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Password could not be updated.");
    }
  }

  async function onDelete() {
    if (!account) return;
    if (!window.confirm("Delete this account? This cannot be undone.")) return;
    try {
      await deleteOwnAccount();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Account could not be deleted.");
      return;
    }
    logActivity("delete account", "Own account deleted");
    signOut();
    navigate("/login", { replace: true });
  }

  function onSignOut() {
    signOut();
    navigate("/login", { replace: true });
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-xs font-medium tracking-[0.14em] text-primary">WORKSPACE</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Account</h1>
        <p className="mt-3 text-sm text-muted-foreground">Manage your account.</p>
      </header>

      <div className="mt-8 space-y-6">
        {message ? <FormBanner variant="success" title={message} /> : null}
        {error ? <FormBanner variant="error" title={error} /> : null}
        {!account ? (
          <FormBanner variant="info" title="Account details are not loaded yet." />
        ) : null}

        <section className="rounded-xl border bg-white p-6">
          <h2 className="text-lg font-semibold">Profile</h2>
          <p className="mt-1 text-sm text-muted-foreground">{session?.email}</p>
          <form onSubmit={onNameSubmit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="account-name">Full name</Label>
              <Input
                id="account-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                disabled={!account}
              />
            </div>
            <Button type="submit" disabled={!account}>Save name</Button>
          </form>
        </section>

        <section className="rounded-xl border bg-white p-6">
          <h2 className="text-lg font-semibold">Change password</h2>
          <p className="mt-1 text-sm text-muted-foreground">Verify your current password before setting a new one.</p>
          <form onSubmit={onPasswordSubmit} className="mt-6 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="current-password">Current password</Label>
              <PasswordInput
                id="current-password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                disabled={!account}
              />
            </div>
            <div className="space-y-3">
              <Label htmlFor="new-password">New password</Label>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                required
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                disabled={!account}
              />
              <PasswordStrength password={newPassword} />
            </div>
            <Button type="submit" disabled={!account}>Update password</Button>
          </form>
        </section>

        <section className="rounded-xl border bg-white p-6">
          <h2 className="text-lg font-semibold">Session</h2>
          <p className="mt-1 text-sm text-muted-foreground">Sign out here or delete your account.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="outline" onClick={onSignOut}>Sign out</Button>
            <Button variant="destructive" onClick={onDelete} disabled={!account}>Delete my account</Button>
          </div>
        </section>
      </div>
    </div>
  );
}
