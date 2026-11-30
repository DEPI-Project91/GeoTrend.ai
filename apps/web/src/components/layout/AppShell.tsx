import { Link, NavLink, Outlet, useNavigate } from "react-router";
import {
  Bookmark,
  Bot,
  Calculator,
  FileText,
  GitCompare,
  LayoutDashboard,
  Layers,
  LogOut,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/components/ui/utils";
import { AssistantLauncher } from "@/features/assistant/components/AssistantLauncher";
import { can, type Permission } from "@/features/auth/permissions";
import { isPermissionAvailable, useFeatureFlags } from "@/features/settings/featureFlags";
import { useAuthStore } from "@/store/auth";

interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
  permission: Permission;
}

const navigation: NavItem[] = [
  { to: "/overview", label: "Overview", Icon: LayoutDashboard, permission: "analytics" },
  { to: "/predict", label: "Predict", Icon: Sparkles, permission: "predict" },
  { to: "/deal-check", label: "Deal check", Icon: Calculator, permission: "insights" },
  { to: "/budget", label: "Budget", Icon: Wallet, permission: "insights" },
  { to: "/compare", label: "Compare", Icon: GitCompare, permission: "insights" },
  { to: "/saved", label: "Saved", Icon: Bookmark, permission: "save_estimates" },
  { to: "/report", label: "Report", Icon: FileText, permission: "predict" },
  { to: "/map", label: "Map", Icon: MapPin, permission: "analytics" },
  { to: "/assistant", label: "Assistant", Icon: Bot, permission: "assistant" },
  { to: "/batch", label: "Batch", Icon: Layers, permission: "batch_estimate" },
  { to: "/admin", label: "Admin", Icon: ShieldCheck, permission: "model_diagnostics" },
];

const navClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex h-12 items-center gap-3 rounded-lg px-4 text-sm font-medium transition-colors",
    isActive ? "bg-secondary text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
  );

export function AppShell() {
  const navigate = useNavigate();
  const session = useAuthStore((state) => state.session);
  const signOut = useAuthStore((state) => state.signOut);
  const flags = useFeatureFlags();
  const nav = navigation.filter(
    ({ permission }) => can(permission, session?.role) && isPermissionAvailable(permission, flags),
  );
  const name = session?.name ?? "Account";
  const initials = name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  function onLogout() {
    signOut();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 start-0 z-20 hidden w-[232px] flex-col border-e bg-white p-4 lg:flex">
        <Link to="/overview" className="px-4 py-5">
          <Logo className="w-[150px]" />
        </Link>
        <nav aria-label="Main" className="mt-6 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {nav.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} className={navClass}>
              <Icon className="size-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto px-2">
          <p className="text-base font-semibold">Property intelligence</p>
          <p className="mt-1 text-sm text-muted-foreground">Asking-price model</p>
        </div>
      </aside>

      <div className="lg:ps-[232px]">
        <div className="px-4 pb-28 pt-4 lg:px-12 lg:pb-12 lg:pt-6">
          <header className="print-hide mb-8 flex h-[58px] items-center justify-between gap-3 rounded-xl border bg-white px-5">
            <div className="flex min-w-0 items-center gap-3">
              <p className="truncate text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">GeoTrend AI</span> / Workspace
              </p>
              <span className="hidden shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-foreground sm:inline">
                Asking-price model
              </span>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                className="flex items-center gap-3 rounded-lg px-2 py-1 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Account menu"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                  {initials}
                </span>
                <span className="hidden font-medium sm:inline">{name}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{name}</p>
                  <p className="truncate text-xs text-muted-foreground">{session?.email}</p>
                  <p className="mt-1 text-xs text-primary">{session?.role} role</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Demo: stored in this browser only</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/account">
                    <UserRound className="me-2 size-4" aria-hidden /> Account
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onLogout}>
                  <LogOut className="me-2 size-4" aria-hidden /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>

          <main>
            <Outlet />
          </main>
        </div>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {nav.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                  "flex min-w-[72px] shrink-0 flex-col items-center gap-1 py-2.5 text-xs font-medium",
                isActive ? "text-primary" : "text-muted-foreground",
              )
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>

      <AssistantLauncher />
    </div>
  );
}
