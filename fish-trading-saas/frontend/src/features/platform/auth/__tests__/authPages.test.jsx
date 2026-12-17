import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import LoginPage from "@/features/platform/auth/pages/LoginPage";
import RegisterPage from "@/features/platform/auth/pages/RegisterPage";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import { useUiStore } from "@/store/uiStore";
import * as authService from "@/services/authService";
import { apiClient } from "@/services/apiClient";

vi.mock("@/services/authService", async () => {
  const actual = await vi.importActual("@/services/authService");
  return {
    ...actual,
    loginUser: vi.fn(),
    verifyTwoFactorLogin: vi.fn(),
  };
});

vi.mock("@/services/apiClient", () => ({
  apiClient: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

function renderAuthRoute(initialEntry) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<div>Home Page</div>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/dashboard" element={<div>Tenant Dashboard</div>} />
          <Route path="/admin/dashboard" element={<div>Admin Dashboard</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("LoginPage Redesign & Flows", () => {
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
  });

  it("renders redesigned split-screen login content, Google option, and navigation", () => {
    renderAuthRoute("/login");

    expect(screen.getByRole("heading", { name: /welcome back/i })).toBeInTheDocument();
    expect(screen.getByText(/manage purchases and sales\./i)).toBeInTheDocument();
    expect(screen.getByText(/track inventory and trading batches\./i)).toBeInTheDocument();
    expect(screen.getByText(/monitor payments and profitability\./i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue with google/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Company name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email or username")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /create your workspace/i })).toHaveAttribute(
      "href",
      "/register"
    );
  });

  it("shows inline validation errors when submitting empty credentials", () => {
    renderAuthRoute("/login");

    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(authService.loginUser).not.toHaveBeenCalled();
    expect(screen.getByText(/enter your email address or username/i)).toBeInTheDocument();
    expect(screen.getByText(/enter your password/i)).toBeInTheDocument();
  });

  it("toggles password visibility, preserves input on API error, and shows alert", async () => {
    authService.loginUser.mockRejectedValueOnce(new Error("Invalid credentials."));
    renderAuthRoute("/login");

    const emailInput = screen.getByLabelText("Email or username");
    const passwordInput = screen.getByLabelText("Password");

    fireEvent.change(emailInput, { target: { value: "trader@harbor.com" } });
    fireEvent.change(passwordInput, { target: { value: "wrong-pass" } });

    const toggleBtn = screen.getByRole("button", { name: /show password/i });
    fireEvent.click(toggleBtn);
    expect(passwordInput).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/invalid credentials/i);
    });
    expect(emailInput).toHaveValue("trader@harbor.com");
    expect(passwordInput).toHaveValue("wrong-pass");
  });

  it("prevents duplicate login submissions while loading and redirects tenant users", async () => {
    let resolveLogin;
    authService.loginUser.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    renderAuthRoute("/login");
    fireEvent.change(screen.getByLabelText("Email or username"), {
      target: { value: "owner_demo@demo.fisherp.invalid" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Secret123!" },
    });

    const submitBtn = screen.getByRole("button", { name: /^sign in$/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(authService.loginUser).toHaveBeenCalledTimes(1);
    const loadingBtn = screen.getByRole("button", { name: /signing in/i });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveTextContent("Signing in…");
    expect(loadingBtn).not.toHaveTextContent(/loading\.\.\./i);
    const spinningNodes = loadingBtn.querySelectorAll(".animate-spin");
    expect(spinningNodes).toHaveLength(1);
    expect(spinningNodes[0].tagName.toLowerCase()).toBe("svg");

    resolveLogin({
      access: "jwt-access",
      refresh: "jwt-refresh",
      user: { id: 1, email: "owner_demo@demo.fisherp.invalid", role: "tenant_admin" },
    });

    await waitFor(() => {
      expect(screen.getByText("Tenant Dashboard")).toBeInTheDocument();
    });
  });

  it("supports 2FA verification flow after credential sign in", async () => {
    authService.loginUser.mockResolvedValueOnce({
      requiresTwoFactor: true,
      challengeToken: "challenge-123",
    });
    authService.verifyTwoFactorLogin.mockResolvedValueOnce({
      access: "admin-jwt",
      refresh: "admin-refresh",
      user: { id: 2, email: "superadmin@demo.fisherp.invalid", role: "platform_operator" },
    });

    renderAuthRoute("/login");
    fireEvent.change(screen.getByLabelText("Email or username"), {
      target: { value: "superadmin" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Secret123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /verify your identity/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: /verify and sign in/i }));

    await waitFor(() => {
      expect(screen.getByText("Admin Dashboard")).toBeInTheDocument();
    });
  });
});

describe("RegisterPage Redesign & Flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useUiStore.setState({ theme: "light" });
  });

  it("renders structured onboarding sections, password checklist, and login link", () => {
    renderAuthRoute("/register");

    expect(
      screen.getByRole("heading", { name: /create your trading workspace/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/personal information/i)).toBeInTheDocument();
    expect(screen.getByText(/company information/i)).toBeInTheDocument();
    expect(screen.getByText(/account security/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create workspace/i })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /sign in/i })[0]).toHaveAttribute("href", "/login");
  });

  it("validates required fields, email format, password rules, mismatch, and terms consent", () => {
    renderAuthRoute("/register");

    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "bad-email" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "other" } });
    fireEvent.click(screen.getByRole("button", { name: /create workspace/i }));

    expect(apiClient.post).not.toHaveBeenCalled();
    expect(screen.getByText(/first name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/enter a valid work email/i)).toBeInTheDocument();
    expect(screen.getByText(/company name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/phone number is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(screen.getByText(/accept the terms of service/i)).toBeInTheDocument();
  });

  it("opens Terms of Service and Privacy Policy modals without losing entered form state", () => {
    renderAuthRoute("/register");

    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Meena" } });
    fireEvent.click(screen.getByRole("button", { name: /terms of service/i }));

    expect(screen.getByRole("dialog")).toHaveTextContent(/workspace & tenant isolation/i);
    fireEvent.click(screen.getByRole("button", { name: /close terms of service/i }));

    fireEvent.click(screen.getByRole("button", { name: /privacy policy/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/business & account data/i);
    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveValue("Meena");
  });

  it("displays backend duplicate email and company errors inline while preserving inputs", async () => {
    apiClient.post.mockRejectedValueOnce({
      message: "Validation failed",
      errors: {
        email: "Email already in use",
        company_name: "Company name already registered",
      },
    });

    renderAuthRoute("/register");

    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Karthik" } });
    fireEvent.change(screen.getByLabelText("Work email"), {
      target: { value: "dup@ocean.com" },
    });
    fireEvent.change(screen.getByLabelText("Company name"), {
      target: { value: "Coromandel Marine" },
    });
    fireEvent.change(screen.getByLabelText("Phone number"), {
      target: { value: "+91 9876543210" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass1!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "StrongPass1!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /create workspace/i }));

    await waitFor(() => {
      expect(document.getElementById("reg_email-error")).toHaveTextContent(/email already in use/i);
      expect(document.getElementById("company_name-error")).toHaveTextContent(
        /company name already registered/i
      );
    });
    expect(screen.getByLabelText("Company name")).toHaveValue("Coromandel Marine");
  });

  it("supports Light and Dark theme state on RegisterPage", () => {
    useUiStore.getState().setTheme("dark");
    expect(localStorage.getItem("theme")).toBe("dark");

    renderAuthRoute("/register");

    expect(
      screen.getByRole("heading", { name: /create your trading workspace/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create workspace/i })).toBeInTheDocument();
  });

  it("creates workspace cleanly and shows confirmation state without duplicate submits", async () => {
    let resolvePost;
    apiClient.post.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve;
        })
    );

    renderAuthRoute("/register");

    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Karthik" } });
    fireEvent.change(screen.getByLabelText("Work email"), {
      target: { value: "karthik@coromandel.com" },
    });
    fireEvent.change(screen.getByLabelText("Company name"), {
      target: { value: "Coromandel Marine" },
    });
    fireEvent.change(screen.getByLabelText("Phone number"), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass1!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "StrongPass1!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));

    const submitBtn = screen.getByRole("button", { name: /create workspace/i });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    expect(apiClient.post).toHaveBeenCalledWith("/register/", {
      first_name: "Karthik",
      last_name: "",
      company_name: "Coromandel Marine",
      email: "karthik@coromandel.com",
      phone: "9876543210",
      password: "StrongPass1!",
      password_confirm: "StrongPass1!",
    });

    resolvePost({ data: { code: "user_created" } });

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /welcome to fisherp/i })).toBeInTheDocument();
    });
    expect(screen.getByText("Coromandel Marine")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /continue to sign in/i })).toHaveAttribute(
      "href",
      "/login"
    );
  });
});
