import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MarketingNavbar from "@/features/core/landing/components/MarketingNavbar";
import { useAuthStore } from "@/store/authStore";
import { useUiStore } from "@/store/uiStore";

describe("MarketingNavbar", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({
      session: null,
      user: null,
      token: null,
      impersonation: null,
      entitlements: [],
    });
    useUiStore.setState({ theme: "light" });
    Object.defineProperty(window, "scrollY", { value: 0, writable: true, configurable: true });
  });

  it("renders brand mark, all navigation links, and guest auth CTAs", () => {
    render(
      <MemoryRouter>
        <MarketingNavbar />
      </MemoryRouter>
    );

    expect(screen.getByRole("link", { name: /skip to main content/i })).toHaveAttribute(
      "href",
      "#main-content"
    );
    expect(screen.getByTestId("fisherp-emblem")).toBeInTheDocument();
    expect(screen.getByText(/Seafood Trading Suite/i)).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(nav).toHaveTextContent("Solutions");
    expect(nav).toHaveTextContent("How It Works");
    expect(nav).toHaveTextContent("Benefits");
    expect(nav).toHaveTextContent("Platform");
    expect(nav).toHaveTextContent("Pricing");
    expect(nav).toHaveTextContent("FAQ");

    const signInLinks = screen.getAllByRole("link", { name: /sign in/i });
    expect(signInLinks[0]).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: /start free trial/i })).toHaveAttribute(
      "href",
      "/register"
    );
  });

  it("shows Open Workspace link to /dashboard for signed-in tenant users", () => {
    useAuthStore.setState({
      token: "access-token",
      user: { username: "owner_demo", role: "tenant_admin" },
    });

    render(
      <MemoryRouter>
        <MarketingNavbar />
      </MemoryRouter>
    );

    expect(screen.getByRole("link", { name: /open workspace/i })).toHaveAttribute(
      "href",
      "/dashboard"
    );
  });

  it("links Open Workspace to /admin/dashboard for platform_superadmin", () => {
    useAuthStore.setState({
      token: "access-token",
      user: { username: "superadmin", role: "platform_superadmin", is_platform_user: true },
    });

    render(
      <MemoryRouter>
        <MarketingNavbar />
      </MemoryRouter>
    );

    expect(screen.getByRole("link", { name: /open workspace/i })).toHaveAttribute(
      "href",
      "/admin/dashboard"
    );
  });

  it("shows Open Workspace link to /admin/dashboard for platform operators", () => {
    useAuthStore.setState({
      token: "access-token",
      user: { username: "superadmin", role: "platform_operator" },
    });

    render(
      <MemoryRouter>
        <MarketingNavbar />
      </MemoryRouter>
    );

    expect(screen.getByRole("link", { name: /open workspace/i })).toHaveAttribute(
      "href",
      "/admin/dashboard"
    );
  });

  it("toggles mobile navigation menu and closes on Escape", () => {
    render(
      <MemoryRouter>
        <MarketingNavbar />
      </MemoryRouter>
    );

    const menuButton = screen.getByRole("button", { name: /open menu/i });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(menuButton);
    expect(screen.getByRole("button", { name: /close menu/i })).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    expect(screen.getByRole("navigation", { name: /mobile navigation/i })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: /mobile navigation/i })).not.toBeInTheDocument();
  });

  it("applies elevated styling after scrolling past threshold", () => {
    const { container } = render(
      <MemoryRouter>
        <MarketingNavbar />
      </MemoryRouter>
    );

    const header = container.querySelector("header");
    expect(header.className).toContain("backdrop-blur-md");

    window.scrollY = 120;
    fireEvent.scroll(window);
    expect(header.className).toContain("backdrop-blur-xl");
  });
});
