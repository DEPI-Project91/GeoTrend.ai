import { useState, type FormEvent } from "react";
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
  deleteAccount,
  findAccountById,
  updateAccountName,
  type StoredAccount,
} from "@/features/auth/accountStore";
import { passwordStrength } from "@/features/auth/passwordRules";
import { useAuthStore } from "@/store/auth";

export function AccountPage() {
  const navigate = useNavigate();
  const session = useAuthStore((state) => state.session);
  const signOut = useAuthStore((state) => state.signOut);
  const updateSessionName = useAuthStore((state) => state.updateSessionName);
  const [account, setAccount] = useState<StoredAccount | null>(() =>
    session ? findAccountById(session.id) : null,
  );
  const [name, setName] = useState(account?.name ?? session?.name ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function onNameSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!session || !account) return;
    const updated = updateAccountName(account.id, name);
    if (!updated) {
      setError("Account could not be updated.");
      return;
    }
    setAccount(updated);
    updateSessionName(updated.name);
    logActivity("change name", "Account name updated");
    setMessage("Name updated.");
  }

  async function onPasswordSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!session || !account) return;
    if (!passwordStrength(newPassword).valid) {
      setError("Password does not meet all requirements.");
      return;
    }
    try {
      const updated = await changeAccountPassword(account.id, currentPassword, newPassword);
      if (!updated) {
        setError("Account could not be updated.");
        return;
      }
      setAccount(updated);
      setCurrentPassword("");
      setNewPassword("");
      logActivity("change password", "Account password updated");
      setMessage("Password updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Password could not be updated.");
    }
  }

  function onDelete() {
    if (!session || !account) return;
    if (!window.confirm("Delete this account from this browser? This cannot be undone.")) return;
    deleteAccount(account.id);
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
        <p className="mt-3 text-sm text-muted-foreground">Manage the account stored in this browser.</p>
      </header>

      <div className="mt-8 space-y-6">
        {message ? <FormBanner variant="success" title={message} /> : null}
        {error ? <FormBanner variant="error" title={error} /> : null}
        {!account ? (
          <FormBanner variant="info" title="No local account is available to edit in this browser." />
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
          <p className="mt-1 text-sm text-muted-foreground">Sign out here or delete this account from this browser.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="outline" onClick={onSignOut}>Sign out</Button>
            <Button variant="destructive" onClick={onDelete} disabled={!account}>Delete my account</Button>
          </div>
        </section>
      </div>
    </div>
  );
}
