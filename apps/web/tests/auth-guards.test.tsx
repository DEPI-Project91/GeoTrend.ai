import { transferableAbortController } from "node:util";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { RouteObject } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RequireAuth, RequireGuest, RequirePermission } from "@/app/router";
import { Can } from "@/features/auth/permissions";
import { resetFeatureFlags, setFeatureFlag } from "@/features/settings/featureFlags";
import { useAuthStore, type AuthSession } from "@/store/auth";

const investorSession: AuthSession = {
  id: "investor-test",
  role: "investor",
  name: "Test Investor",
  email: "investor@example.test",
};

const analystSession: AuthSession = {
  id: "analyst-test",
  role: "analyst",
  name: "Test Analyst",
  email: "analyst@example.test",
};

const adminSession: AuthSession = {
  id: "hidden-admin",
  role: "admin",
  name: "Administrator",
  email: "admin@example.test",
};

function renderRoutes(routes: RouteObject[], initialEntry: string) {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] });
  return render(<RouterProvider router={router} />);
}

beforeEach(() => {
  vi.stubGlobal("AbortController", transferableAbortController().constructor);
  sessionStorage.clear();
  localStorage.clear();
  resetFeatureFlags();
  useAuthStore.setState({ session: null });
});

afterEach(() => {
  cleanup();
  resetFeatureFlags();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("auth route guards", () => {
  it("redirects an anonymous visitor from RequireAuth to /login", async () => {
    renderRoutes(
      [
        {
          path: "/protected",
          element: <RequireAuth><div>Protected dashboard</div></RequireAuth>,
        },
        { path: "/login", element: <div>Login screen</div> },
      ],
      "/protected",
    );

    expect(await screen.findByText("Login screen")).toBeInTheDocument();
    expect(screen.queryByText("Protected dashboard")).not.toBeInTheDocument();
  });

  it("shows a clear no-access page when the role lacks the permission", async () => {
    useAuthStore.setState({ session: investorSession });

    renderRoutes(
      [
        {
          path: "/admin-area",
          element: <RequirePermission permission="model_diagnostics"><div>Admin console</div></RequirePermission>,
        },
      ],
      "/admin-area",
    );

    expect(await screen.findByRole("heading", { name: "You do not have access" })).toBeInTheDocument();
    expect(screen.queryByText("Admin console")).not.toBeInTheDocument();
  });

  it("shows no access when a non-admin opens the admin route directly", async () => {
    useAuthStore.setState({ session: investorSession });

    renderRoutes(
      [
        {
          path: "/admin",
          element: <RequirePermission permission="model_diagnostics"><div>Admin workspace</div></RequirePermission>,
        },
      ],
      "/admin",
    );

    expect(await screen.findByRole("heading", { name: "You do not have access" })).toBeInTheDocument();
    expect(screen.queryByText("Admin workspace")).not.toBeInTheDocument();
  });

  it("renders content when the role has the permission", async () => {
    useAuthStore.setState({ session: analystSession });

    renderRoutes(
      [
        {
          path: "/admin-area",
          element: <RequirePermission permission="model_diagnostics"><div>Admin console</div></RequirePermission>,
        },
      ],
      "/admin-area",
    );

    expect(await screen.findByText("Admin console")).toBeInTheDocument();
  });

  it("blocks a feature that is turned off in this browser, even for an allowed role", async () => {
    useAuthStore.setState({ session: adminSession });
    setFeatureFlag("assistant", false);

    renderRoutes(
      [
        {
          path: "/assistant-area",
          element: <RequirePermission permission="assistant"><div>Assistant area</div></RequirePermission>,
        },
      ],
      "/assistant-area",
    );

    expect(await screen.findByRole("heading", { name: "You do not have access" })).toBeInTheDocument();
    expect(screen.queryByText("Assistant area")).not.toBeInTheDocument();
  });

  it("redirects a signed-in investor from RequireGuest to /overview", async () => {
    useAuthStore.setState({ session: investorSession });

    renderRoutes(
      [
        {
          path: "/guest-area",
          element: <RequireGuest><div>Guest landing page</div></RequireGuest>,
        },
        { path: "/overview", element: <div>Overview dashboard</div> },
      ],
      "/guest-area",
    );

    expect(await screen.findByText("Overview dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Guest landing page")).not.toBeInTheDocument();
  });

  it("redirects a signed-in admin from RequireGuest to /admin", async () => {
    useAuthStore.setState({ session: adminSession });

    renderRoutes(
      [
        {
          path: "/guest-area",
          element: <RequireGuest><div>Guest landing page</div></RequireGuest>,
        },
        { path: "/admin", element: <div>Admin workspace</div> },
      ],
      "/guest-area",
    );

    expect(await screen.findByText("Admin workspace")).toBeInTheDocument();
    expect(screen.queryByText("Guest landing page")).not.toBeInTheDocument();
  });
});

describe("Can component", () => {
  it("hides content when the role lacks the permission", () => {
    useAuthStore.setState({ session: investorSession });
    render(<Can permission="export"><div>Export controls</div></Can>);
    expect(screen.queryByText("Export controls")).not.toBeInTheDocument();
  });

  it("shows content when the role has the permission", () => {
    useAuthStore.setState({ session: analystSession });
    render(<Can permission="export"><div>Export controls</div></Can>);
    expect(screen.getByText("Export controls")).toBeInTheDocument();
  });

  it("hides a disabled feature even when the role has permission", () => {
    useAuthStore.setState({ session: adminSession });
    setFeatureFlag("batch", false);
    render(<Can permission="batch_estimate"><div>Batch controls</div></Can>);
    expect(screen.queryByText("Batch controls")).not.toBeInTheDocument();
  });
});
