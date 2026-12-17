import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AppLayout from "@/layouts/app-layout";
import { useAuthStore } from "@/store/authStore";
import { useUiStore } from "@/store/uiStore";

vi.mock("@/services/authService", () => ({
  logoutUser: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/components/shared/notifications/NotificationBell", () => ({
  default: () => <div data-testid="notification-bell" />,
}));

function renderAppLayout(initialEntry = "/dashboard") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/dashboard" element={<AppLayout />}>
          <Route index element={<div>Dashboard Content</div>} />
          <Route path="sales" element={<div>Sales Content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe("AppLayout fixed left sidebar", () => {
  beforeEach(() => {
    useAuthStore.setState({
      session: { access: "test-token" },
      user: { username: "shiyamk032", role: "tenant_admin", company_name: "odoo" },
      token: "test-token",
      impersonation: null,
      entitlements: ["analytics"],
    });
    useUiStore.setState({ sidebarOpen: false });
  });

  it("keeps the left sidebar fixed at the viewport edge with desktop content offset", () => {
    const { container } = renderAppLayout("/dashboard");

    const sidebar = container.querySelector("#app-sidebar");
    expect(sidebar).toBeInTheDocument();
    expect(sidebar).toHaveClass("fixed", "inset-y-0", "left-0", "h-dvh", "w-64", "md:translate-x-0");
    expect(sidebar).not.toHaveClass("md:static");

    const header = container.querySelector("header");
    expect(header).toHaveClass("sticky", "top-0", "z-30");
    expect(header.parentElement).toHaveClass("md:pl-64");

    // Nav links do not bounce vertically on hover
    const salesLink = screen.getByRole("link", { name: /sales \(billing\)/i });
    expect(salesLink).toHaveClass("sidebar-link");
    expect(salesLink).not.toHaveClass("hover:-translate-y-0.5");
  });

  it("toggles mobile drawer cleanly via menu and close buttons", () => {
    const { container } = renderAppLayout("/dashboard");
    const sidebar = container.querySelector("#app-sidebar");

    expect(sidebar).toHaveClass("-translate-x-full");
    fireEvent.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(sidebar).toHaveClass("translate-x-0");

    const closeButtons = screen.getAllByRole("button", { name: /close navigation menu/i });
    fireEvent.click(closeButtons[0]);
    expect(sidebar).toHaveClass("-translate-x-full");
  });
});
