import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X, ArrowRight, LayoutDashboard } from "lucide-react";
import BrandMark from "@/components/shared/BrandMark";
import { useAuthStore } from "@/store/authStore";
import { isPlatformStaffRole } from "@/features/platform/admin/config/platformRbac";

const NAV_LINKS = [
  { href: "#features", id: "features", label: "Solutions", note: "Auction & inventory control" },
  { href: "#workflow", id: "workflow", label: "How It Works", note: "Harbor to settlement" },
  { href: "#benefits", id: "benefits", label: "Benefits", note: "Built for wholesalers" },
  { href: "#preview", id: "preview", label: "Platform", note: "Live workspace preview" },
  { href: "#pricing", id: "pricing", label: "Pricing", note: "Transparent SaaS plans" },
  { href: "#faq", id: "faq", label: "FAQ", note: "Pilot & deployment answers" },
];

function resolveWorkspaceRoute(user, token) {
  if (!token || !user) return null;
  if (user.is_platform_user || isPlatformStaffRole(user.role)) {
    return "/admin/dashboard";
  }
  return "/dashboard";
}

export default function MarketingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const headerRef = useRef(null);

  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const workspaceRoute = resolveWorkspaceRoute(user, token);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || 0;
      setScrolled(y > 16);
      if (y < 140) {
        setActiveSection("");
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;

    const sectionElements = NAV_LINKS.map((item) => document.getElementById(item.id)).filter(Boolean);
    if (sectionElements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        rootMargin: "-24% 0px -58% 0px",
        threshold: [0.1, 0.25, 0.5],
      }
    );

    sectionElements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };

    const handleOutsideClick = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMobileOpen(false);
      }
    };

    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("resize", handleResize);
    };
  }, [mobileOpen]);

  return (
    <header
      ref={headerRef}
      className={`sticky top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-300 ${
        scrolled
          ? "border-borderStrong/75 bg-headerBg/94 backdrop-blur-xl shadow-[0_12px_32px_-16px_rgba(16,36,58,0.18)] dark:shadow-[0_16px_38px_-14px_rgba(0,0,0,0.65)]"
          : "border-border/85 bg-headerBg/96 backdrop-blur-md"
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-ctaText focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-gold"
      >
        Skip to main content
      </a>

      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-transparent via-gold/75 to-transparent"
      />

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <BrandMark to="/" subtitle="Seafood Trading Suite" />

        <nav className="hidden items-center gap-1 lg:flex xl:gap-1.5" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setActiveSection(item.id)}
                aria-current={isActive ? "location" : undefined}
                className={`relative whitespace-nowrap rounded-lg px-3 py-2 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                  isActive
                    ? "font-semibold text-textPrimary"
                    : "font-medium text-textSecondary hover:bg-hover/55 hover:text-textPrimary"
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-3 bottom-0.5 h-[2px] rounded-full bg-gold transition-all duration-200 ${
                    isActive ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex xl:gap-3">
          {workspaceRoute ? (
            <Link
              to={workspaceRoute}
              className="group inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4.5 py-2 text-sm font-semibold text-ctaText shadow-sm transition hover:-translate-y-px hover:bg-primaryHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <LayoutDashboard className="h-4 w-4" />
              Open Workspace
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="whitespace-nowrap rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-textPrimary transition hover:border-gold/60 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-4.5 py-2 text-sm font-semibold text-ctaText shadow-sm transition hover:-translate-y-px hover:bg-primaryHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                Start Free Trial
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          {workspaceRoute ? (
            <Link
              to={workspaceRoute}
              className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-ctaText shadow-sm transition hover:bg-primaryHover"
            >
              Workspace
            </Link>
          ) : (
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center whitespace-nowrap rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-textPrimary transition hover:border-gold/60 hover:bg-hover"
            >
              Sign In
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-marketing-nav"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-textPrimary transition hover:border-gold/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-marketing-nav"
          className="border-t border-border bg-headerBg/98 px-5 py-5 shadow-lg backdrop-blur-xl sm:px-8 lg:hidden"
        >
          <nav className="grid grid-cols-1 gap-1.5 sm:grid-cols-2" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileOpen(false);
                  }}
                  aria-current={isActive ? "location" : undefined}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                    isActive
                      ? "border-gold/45 bg-goldSoft/65 text-textPrimary"
                      : "border-transparent text-textSecondary hover:border-border hover:bg-hover hover:text-textPrimary"
                  }`}
                >
                  <div>
                    <span className="block text-sm font-semibold text-textPrimary">{item.label}</span>
                    <span className="block text-[11px] text-textSecondary">{item.note}</span>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full transition ${
                      isActive ? "bg-gold" : "bg-borderStrong/60"
                    }`}
                  />
                </a>
              );
            })}
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-4 sm:flex-row">
            {workspaceRoute ? (
              <Link
                to={workspaceRoute}
                onClick={() => setMobileOpen(false)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-center text-sm font-semibold text-ctaText shadow-sm transition hover:bg-primaryHover"
              >
                <LayoutDashboard className="h-4 w-4" />
                Open Workspace
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-xl border border-border bg-surface px-4 py-2.5 text-center text-sm font-semibold text-textPrimary transition hover:border-gold/60 hover:bg-hover"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-center text-sm font-semibold text-ctaText shadow-sm transition hover:bg-primaryHover"
                >
                  Start Free Trial
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
