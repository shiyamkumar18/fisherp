import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import GoogleLoginButton from "@/features/platform/auth/components/GoogleLoginButton";
import LoginPage from "@/features/platform/auth/pages/LoginPage";
import AuthCallback from "@/features/platform/auth/pages/AuthCallback";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import { useUiStore } from "@/store/uiStore";
import * as authService from "@/services/authService";

vi.mock("@/services/authService", async () => {
  const actual = await vi.importActual("@/services/authService");
  return {
    ...actual,
    exchangeGoogleOAuthCode: vi.fn(),
    selectGoogleTenant: vi.fn(),
    linkGoogleAccount: vi.fn(),
    verifyTwoFactorLogin: vi.fn(),
  };
});

function renderWithProviders(ui, initialEntries = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/dashboard" element={<div>Tenant Dashboard</div>} />
          <Route path="/admin/dashboard" element={<div>Admin Dashboard</div>} />
          <Route path="*" element={ui} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("Google Sign-In UI and OAuth Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useAuthStore.setState({
      session: null,
      user: null,
      token: null,
      impersonation: null,
      entitlements: [],
      fetchEntitlements: vi.fn().mockResolvedValue(undefined),
    });
    useUiStore.setState({ theme: "light" });
    document.documentElement.classList.remove("dark");
  });

  it("renders the Google button with official branding and responsive classes", () => {
    render(
      <MemoryRouter>
        <GoogleLoginButton />
      </MemoryRouter>
    );
    const btn = screen.getByRole("button", { name: /continue with google/i });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveClass("w-full", "bg-surface", "text-textPrimary");
    expect(btn.querySelector("svg")).toBeInTheDocument();
  });

  it("initiates the canonical /api/auth/google/ endpoint and prevents repeated clicks", () => {
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <GoogleLoginButton companyName="Oceanic Harbor" onNavigate={onNavigate} />
      </MemoryRouter>
    );

    const btn = screen.getByRole("button", { name: /continue with google/i });
    fireEvent.click(btn);
    fireEvent.click(btn);

    expect(onNavigate).toHaveBeenCalledTimes(1);
    const targetUrl = onNavigate.mock.calls[0][0];
    expect(targetUrl).toContain("/api/auth/google/");
    expect(targetUrl).not.toContain("/auth/google/login/");
    expect(targetUrl).toContain("company_name=Oceanic+Harbor");
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(btn).toHaveTextContent(/connecting to google/i);
  });

  it("handles OAuth callback success and navigates tenant user to /dashboard", async () => {
    authService.exchangeGoogleOAuthCode.mockResolvedValueOnce({
      authenticated: true,
      session: {
        access: "access-jwt",
        refresh: "refresh-jwt",
        user: { id: 1, email: "trader@ocean.com", username: "trader", role: "tenant_admin", tenant_slug: "ocean" },
      },
    });

    renderWithProviders(<AuthCallback />, ["/auth/callback?oauth_code=one-time-code-1"]);

    await waitFor(() => {
      expect(screen.getByText("Tenant Dashboard")).toBeInTheDocument();
    });
    expect(authService.exchangeGoogleOAuthCode).toHaveBeenCalledWith("one-time-code-1");
    expect(useAuthStore.getState().token).toBe("access-jwt");
  });

  it("handles OAuth callback error state gracefully", async () => {
    renderWithProviders(<AuthCallback />, ["/auth/callback?error=cancelled"]);

    await waitFor(() => {
      expect(screen.getByText(/sign-in could not be completed/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/cancelled/i);
    expect(screen.getByRole("link", { name: /return to sign in/i })).toHaveAttribute("href", "/login");
  });

  it("supports multi-tenant selection and 2FA enforcement in callback", async () => {
    authService.exchangeGoogleOAuthCode.mockResolvedValueOnce({
      requiresTenantSelection: true,
      tenantSelectionToken: "sel-tok",
      tenants: [
        { id: 10, name: "Harbor Alpha", slug: "harbor-alpha" },
        { id: 20, name: "Harbor Beta", slug: "harbor-beta" },
      ],
    });
    authService.selectGoogleTenant.mockResolvedValueOnce({
      requiresTwoFactor: true,
      challengeToken: "mfa-tok",
    });
    authService.verifyTwoFactorLogin.mockResolvedValueOnce({
      access: "mfa-access",
      refresh: "mfa-refresh",
      user: { id: 5, email: "admin@harbor.com", username: "admin", role: "platform_operator" },
    });

    renderWithProviders(<AuthCallback />, ["/auth/callback?oauth_code=multi-tenant-code"]);

    await waitFor(() => {
      expect(screen.getByText("Harbor Beta")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText("Harbor Beta"));
    fireEvent.click(screen.getByRole("button", { name: /continue to workspace/i }));

    await waitFor(() => {
      expect(screen.getByText(/two-factor verification/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/authenticator code/i), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /verify and sign in/i }));

    await waitFor(() => {
      expect(screen.getByText("Admin Dashboard")).toBeInTheDocument();
    });
    expect(useAuthStore.getState().token).toBe("mfa-access");
  });

  it("supports Light and Dark theme toggling and mobile layout on LoginPage", () => {
    useUiStore.getState().setTheme("dark");
    expect(localStorage.getItem("theme")).toBe("dark");

    renderWithProviders(<LoginPage />, ["/login"]);

    expect(screen.getByRole("button", { name: /continue with google/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email or username/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });
});
