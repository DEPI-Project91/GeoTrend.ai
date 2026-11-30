import { lazy, Suspense, type ReactNode } from "react";
import { createHashRouter, Navigate, RouterProvider } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui/skeleton";
import { UnauthorizedPage } from "@/features/auth/pages/UnauthorizedPage";
import { can, type Permission } from "@/features/auth/permissions";
import { isPermissionAvailable, useFeatureFlags } from "@/features/settings/featureFlags";
import { useAuthStore } from "@/store/auth";

const LoginPage = lazy(() => import("@/features/auth/pages/LoginPage").then((module) => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import("@/features/auth/pages/RegisterPage").then((module) => ({ default: module.RegisterPage })));
const AccountPage = lazy(() => import("@/features/auth/pages/AccountPage").then((module) => ({ default: module.AccountPage })));
const AdminPage = lazy(() => import("@/features/admin/pages/AdminPage").then((module) => ({ default: module.AdminPage })));
const OverviewPage = lazy(() => import("@/features/dashboard/pages/OverviewPage").then((module) => ({ default: module.OverviewPage })));
const DealCheckPage = lazy(() => import("@/features/insights/pages/DealCheckPage").then((module) => ({ default: module.DealCheckPage })));
const BudgetPage = lazy(() => import("@/features/insights/pages/BudgetPage").then((module) => ({ default: module.BudgetPage })));
const ComparePage = lazy(() => import("@/features/insights/pages/ComparePage").then((module) => ({ default: module.ComparePage })));
const ReportPage = lazy(() => import("@/features/insights/pages/ReportPage").then((module) => ({ default: module.ReportPage })));
const SavedEstimatesPage = lazy(() => import("@/features/insights/pages/SavedEstimatesPage").then((module) => ({ default: module.SavedEstimatesPage })));
const LandingPage = lazy(() => import("@/features/landing/LandingPage").then((module) => ({ default: module.LandingPage })));
const MapPage = lazy(() => import("@/features/map/pages/MapPage").then((module) => ({ default: module.MapPage })));
const AssistantPage = lazy(() => import("@/features/prediction/pages/AssistantPage").then((module) => ({ default: module.AssistantPage })));
const BatchEstimatePage = lazy(() => import("@/features/prediction/pages/BatchEstimatePage").then((module) => ({ default: module.BatchEstimatePage })));
const PredictPage = lazy(() => import("@/features/prediction/pages/PredictPage").then((module) => ({ default: module.PredictPage })));

export function RequireAuth({ children }: { children: ReactNode }) {
  const session = useAuthStore((state) => state.session);
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const session = useAuthStore((state) => state.session);
  const flags = useFeatureFlags();
  if (!session) return <Navigate to="/login" replace />;
  if (!can(permission, session.role) || !isPermissionAvailable(permission, flags)) {
    return <UnauthorizedPage />;
  }
  return <>{children}</>;
}

export function RequireGuest({ children }: { children: ReactNode }) {
  const session = useAuthStore((state) => state.session);
  if (!session) return <>{children}</>;
  return <Navigate to={can("model_diagnostics", session.role) ? "/admin" : "/overview"} replace />;
}

function WorkspaceIndex() {
  const session = useAuthStore((state) => state.session);
  return <Navigate to={can("model_diagnostics", session?.role) ? "/admin" : "/overview"} replace />;
}

function ProtectedShell() {
  return (
    <RequireAuth>
      <AppShell />
    </RequireAuth>
  );
}

function PageSkeleton() {
  return (
    <div className="px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-4 h-10 w-72 max-w-full" />
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-[420px] rounded-xl" />
        <Skeleton className="h-[420px] rounded-xl" />
      </div>
    </div>
  );
}

function withSuspense(children: ReactNode) {
  return <Suspense fallback={<PageSkeleton />}>{children}</Suspense>;
}

export function createAppRouter() {
  return createHashRouter([
    { path: "/", element: withSuspense(<LandingPage />) },
    { path: "/login", element: <RequireGuest>{withSuspense(<LoginPage />)}</RequireGuest> },
    { path: "/register", element: <RequireGuest>{withSuspense(<RegisterPage />)}</RequireGuest> },
    {
      element: <ProtectedShell />,
      children: [
        {
          path: "/overview",
          element: <RequirePermission permission="analytics">{withSuspense(<OverviewPage />)}</RequirePermission>,
        },
        {
          path: "/predict",
          element: <RequirePermission permission="predict">{withSuspense(<PredictPage />)}</RequirePermission>,
        },
        {
          path: "/deal-check",
          element: <RequirePermission permission="insights">{withSuspense(<DealCheckPage />)}</RequirePermission>,
        },
        {
          path: "/budget",
          element: <RequirePermission permission="insights">{withSuspense(<BudgetPage />)}</RequirePermission>,
        },
        {
          path: "/compare",
          element: <RequirePermission permission="insights">{withSuspense(<ComparePage />)}</RequirePermission>,
        },
        {
          path: "/saved",
          element: <RequirePermission permission="save_estimates">{withSuspense(<SavedEstimatesPage />)}</RequirePermission>,
        },
        {
          path: "/report",
          element: <RequirePermission permission="predict">{withSuspense(<ReportPage />)}</RequirePermission>,
        },
        {
          path: "/map",
          element: <RequirePermission permission="analytics">{withSuspense(<MapPage />)}</RequirePermission>,
        },
        {
          path: "/assistant",
          element: <RequirePermission permission="assistant">{withSuspense(<AssistantPage />)}</RequirePermission>,
        },
        {
          path: "/batch",
          element: <RequirePermission permission="batch_estimate">{withSuspense(<BatchEstimatePage />)}</RequirePermission>,
        },
        {
          path: "/admin",
          element: <RequirePermission permission="model_diagnostics">{withSuspense(<AdminPage />)}</RequirePermission>,
        },
        {
          path: "/account",
          element: withSuspense(<AccountPage />),
        },
        { path: "/app", element: <WorkspaceIndex /> },
      ],
    },
    { path: "*", element: <Navigate to="/" replace /> },
  ]);
}

const router = createAppRouter();

export function AppRouter() {
  return <RouterProvider router={router} />;
}
