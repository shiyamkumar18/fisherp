import React, { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BellRing,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldAlert,
  Stethoscope,
  Sun,
  TrendingUp,
  UserCog,
  Users,
  X,
} from "lucide-react";
import clsx from "clsx";
import { apiClient } from "@/services/apiClient";
import { useAuthStore } from "@/store/authStore";
import { logoutUser } from "@/services/authService";
import { FisherPEmblem } from "@/components/shared/BrandMark";
import {
  PLATFORM_CAPABILITIES as C,
  getPlatformRoleMeta,
  hasPlatformCapability,
} from "../config/platformRbac";

const NAV_GROUPS = [
  {
    title: "Overview",
    items: [
      { label: "Command Center", path: "/admin/dashboard", icon: LayoutDashboard, capability: C.COMMAND_OVERVIEW },
    ],
  },
  {
    title: "Tenant Management",
    items: [
      { label: "Tenant Intelligence", path: "/admin/companies", icon: Users, capability: C.TENANT_READ },
      {
        label: "Subscriptions",
        path: "/admin/subscriptions",
        icon: CreditCard,
        capability: [C.BILLING_READ, C.FINANCE_READ],
      },
      {
        label: "Growth Funnel",
        path: "/admin/growth",
        icon: TrendingUp,
        capability: [C.GROWTH_READ, C.CUSTOMER_SUCCESS_READ, C.ONBOARDING_READ],
      },
    ],
  },
  {
    title: "Business Operations",
    items: [
      {
        label: "Revenue Analytics",
        path: "/admin/revenue",
        icon: BarChart3,
        capability: [C.FINANCE_READ, C.BILLING_READ],
      },
      { label: "Support Command", path: "/admin/support", icon: LifeBuoy, capability: C.SUPPORT_READ },
    ],
  },
  {
    title: "Platform Operations",
    items: [
      { label: "Diagnostics", path: "/admin/diagnostics", icon: Stethoscope, capability: C.DEVOPS_READ },
    ],
  },
  {
    title: "Security & Governance",
    items: [
      {
        label: "Security & Audit",
        path: "/admin/security",
        icon: ShieldAlert,
        capability: [C.SECURITY_AUDIT_READ, C.AUDIT_READ],
      },
      {
        label: "Staff Operations",
        path: "/admin/users",
        icon: UserCog,
        capability: [C.STAFF_MANAGE, C.SUPPORT_MANAGE],
      },
      {
        label: "Alerts",
        path: "/admin/alerts",
        icon: BellRing,
        capability: [C.NOTIFICATIONS_READ, C.DEVOPS_OPS],
      },
    ],
  },
];

export default function PlatformAdminLayout() {
  const navigate = useNavigate();
  const { user, session, logout } = useAuthStore();

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("admin_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [platformStatus, setPlatformStatus] = useState("checking"); // checking | operational | degraded
  const [isDarkTheme, setIsDarkTheme] = useState(() => {
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return true;
  });

  const toggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theme-transition");
    const nextDark = !root.classList.contains("dark");
    if (nextDark) {
      root.classList.add("dark");
      root.style.colorScheme = "dark";
    } else {
      root.classList.remove("dark");
      root.style.colorScheme = "light";
    }
    setIsDarkTheme(nextDark);
    try {
      localStorage.setItem("theme", nextDark ? "dark" : "light");
    } catch {
      // Ignore storage failures
    }
    setTimeout(() => root.classList.remove("theme-transition"), 300);
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const accountMenuRef = useRef(null);

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasPlatformCapability(user, item.capability)),
  })).filter((group) => group.items.length > 0);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("admin_sidebar_collapsed", String(next));
      } catch {
        // Ignore storage restriction
      }
      return next;
    });
  };

  // Keyboard shortcut Ctrl+K / Cmd+K & outside click close
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setAccountMenuOpen(false);
      }
    };
    const onMouseDown = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, []);

  // Lightweight readiness check for topbar platform status badge
  useEffect(() => {
    let cancelled = false;
    apiClient
      .get("/platform/health/")
      .then(() => {
        if (!cancelled) setPlatformStatus("operational");
      })
      .catch(() => {
        if (!cancelled) setPlatformStatus("degraded");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced search for tenants & tickets
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsSearching(true);
      apiClient
        .get(`/platform/enterprise/search/?q=${encodeURIComponent(searchQuery.trim())}`, {
          signal: controller.signal,
        })
        .then((res) => {
          if (!controller.signal.aborted) setSearchResults(res.data?.results || []);
        })
        .catch((err) => {
          if (!controller.signal.aborted && err?.code !== "ERR_CANCELED") {
            setSearchResults([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsSearching(false);
        });
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const handleSelectSearchResult = (item) => {
    setSearchOpen(false);
    setSearchQuery("");
    if (item?.url) navigate(item.url);
  };

  const handleSignOut = async () => {
    try {
      await logoutUser(session?.refresh);
    } catch {
      // Clear local session regardless
    }
    logout();
    navigate("/login");
  };

  const initials =
    [user?.first_name?.[0], user?.last_name?.[0]].filter(Boolean).join("").toUpperCase() ||
    user?.username?.slice(0, 2).toUpperCase() ||
    "OP";

  const roleLabel = getPlatformRoleMeta(user?.role).label;

  const renderNavContent = (isMobileDrawer = false) => (
    <>
      <div className="p-4 border-b border-adminBorder flex items-center justify-between gap-2 shrink-0 h-16">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-10 shrink-0 rounded-xl bg-adminElevated/80 border border-adminAccent/30 flex items-center justify-center p-1 shadow-sm">
            <FisherPEmblem className="h-7 w-9" />
          </div>
          {(!collapsed || isMobileDrawer) && (
            <div className="min-w-0 pr-1">
              <h1 className="font-sans font-extrabold text-sm text-adminText tracking-tight truncate">
                Fisher<span className="text-adminAccentStrong">P</span> Ops
              </h1>
              <p className="text-[10px] text-adminMuted uppercase tracking-widest truncate">
                Control Plane
              </p>
            </div>
          )}
        </div>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close admin menu"
            className="p-1.5 rounded-lg text-adminMuted hover:text-adminText hover:bg-adminElevated cursor-pointer"
          >
            <X size={18} />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1.5 rounded-lg text-adminMuted hover:text-adminText hover:bg-adminElevated transition-colors cursor-pointer"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        )}
      </div>

      <nav
        aria-label="Superadmin navigation"
        className="flex-1 overflow-y-auto py-4 px-2.5 space-y-5 custom-scrollbar"
      >
        {visibleGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            {(!collapsed || isMobileDrawer) && (
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-adminMuted/80">
                {group.title}
              </div>
            )}
            {group.items.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                title={collapsed && !isMobileDrawer ? item.label : undefined}
                onClick={() => isMobileDrawer && setMobileOpen(false)}
                className={({ isActive }) =>
                  clsx(
                    "flex items-center gap-3 px-3 py-2 text-xs font-semibold rounded-lg transition-all border-l-2",
                    collapsed && !isMobileDrawer && "justify-center px-2 border-l-0",
                    isActive
                      ? "bg-adminAccentSoft text-adminAccentStrong border-adminAccentStrong"
                      : "border-transparent text-adminMuted hover:bg-adminElevated hover:text-adminText"
                  )
                }
              >
                <item.icon size={16} className="shrink-0" />
                {(!collapsed || isMobileDrawer) && <span className="truncate">{item.label}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-adminBorder space-y-2 shrink-0">
        {(!collapsed || isMobileDrawer) && (
          <div className="px-2 flex items-center justify-between text-[10px] text-adminMuted">
            <span>FisherP SaaS</span>
            <span className="font-mono">v2.4 Ops</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          title={collapsed && !isMobileDrawer ? "Exit to Tenant App" : undefined}
          className="w-full py-2 px-3 text-xs font-semibold bg-adminElevated hover:bg-adminHover text-adminText rounded-lg border border-adminBorder transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <Activity size={13} className="text-adminAccentStrong" />
          {(!collapsed || isMobileDrawer) && <span>Exit to App</span>}
        </button>
      </div>
    </>
  );

  return (
    <div className="admin-theme min-h-screen bg-adminBg text-adminText font-sans flex overflow-hidden">
      {/* Desktop Sidebar */}
      <aside
        className={clsx(
          "hidden md:flex flex-col h-screen shrink-0 bg-adminSidebar border-r border-adminBorder transition-all duration-200",
          collapsed ? "w-20" : "w-64"
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-adminSidebar border-r border-adminBorder flex flex-col shadow-2xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden bg-adminBg">
        {/* Top Navigation */}
        <header className="h-16 shrink-0 border-b border-adminBorder bg-adminCard/95 backdrop-blur-md flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="md:hidden p-2 rounded-lg border border-adminBorder text-adminMuted hover:text-adminText hover:bg-adminElevated cursor-pointer"
            >
              <Menu size={18} />
            </button>

            <span
              className={clsx(
                "hidden sm:inline-flex px-2.5 py-1 rounded-md text-xs font-semibold border items-center gap-1.5 shrink-0",
                platformStatus === "degraded"
                  ? "bg-adminWarning/15 text-adminWarning border-adminWarning/30"
                  : "bg-adminSuccess/15 text-adminSuccess border-adminSuccess/30"
              )}
            >
              <span
                className={clsx(
                  "w-1.5 h-1.5 rounded-full",
                  platformStatus === "degraded" ? "bg-adminWarning" : "bg-adminSuccess animate-pulse"
                )}
              />
              {platformStatus === "degraded" ? "Degraded Telemetry" : "Systems Operational"}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {/* Global Search */}
            <div ref={searchContainerRef} className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-adminMuted pointer-events-none"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search tenants, tickets (Ctrl+K)..."
                aria-label="Search tenants and support tickets"
                className="bg-adminInput border border-adminBorder text-xs sm:text-sm text-adminText placeholder:text-adminMuted/75 rounded-lg pl-9 pr-3 py-1.5 h-9 focus:outline-none focus:border-adminAccentStrong w-32 sm:w-52 md:w-60 lg:w-72 transition-all"
              />

              {searchOpen && searchQuery.trim().length >= 2 && (
                <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-adminCard border border-adminBorder rounded-xl shadow-2xl z-50 py-2">
                  {isSearching ? (
                    <div className="px-4 py-2.5 text-xs text-adminMuted">Searching platform...</div>
                  ) : searchResults.length > 0 ? (
                    searchResults.map((res, i) => (
                      <button
                        key={`${res.type}-${res.id || i}`}
                        type="button"
                        onClick={() => handleSelectSearchResult(res)}
                        className="w-full text-left px-4 py-2 hover:bg-adminElevated cursor-pointer flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs text-adminText font-semibold truncate">{res.name}</p>
                          {res.subtitle && (
                            <p className="text-[11px] text-adminMuted truncate">{res.subtitle}</p>
                          )}
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-adminAccentStrong bg-adminAccentSoft px-2 py-0.5 rounded shrink-0">
                          {res.type}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="px-4 py-2.5 text-xs text-adminMuted">No matching records found</div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDarkTheme ? "Switch to light theme" : "Switch to dark theme"}
              title={isDarkTheme ? "Light mode" : "Dark mode"}
              className="p-2 rounded-lg border border-adminBorder bg-adminElevated/70 text-adminMuted hover:text-adminAccentStrong hover:border-adminAccent/40 transition-colors cursor-pointer shrink-0"
            >
              {isDarkTheme ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            {hasPlatformCapability(user, [C.NOTIFICATIONS_READ, C.DEVOPS_OPS]) && (
              <button
                type="button"
                onClick={() => navigate("/admin/alerts")}
                aria-label="Open platform alerts"
                title="Platform Alerts"
                className="p-2 rounded-lg border border-adminBorder bg-adminElevated/70 text-adminMuted hover:text-adminAccentStrong hover:border-adminAccent/40 transition-colors cursor-pointer shrink-0"
              >
                <BellRing size={15} />
              </button>
            )}

            {/* Admin Account Menu */}
            <div ref={accountMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-label="Administrator account menu"
                className="flex items-center gap-2 rounded-lg border border-adminBorder bg-adminElevated/80 px-2.5 py-1.5 hover:border-adminAccent/40 transition-colors cursor-pointer"
              >
                <div className="h-6 w-6 rounded-md bg-adminAccentSoft border border-adminAccent/40 flex items-center justify-center text-[11px] font-bold text-adminAccentStrong">
                  {initials}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-adminText max-w-[110px] truncate">
                    {user?.username || "Operator"}
                  </p>
                  <p className="text-[10px] text-adminMuted capitalize truncate">{roleLabel}</p>
                </div>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-adminBorder bg-adminCard shadow-2xl p-2 z-50 space-y-1">
                  <div className="px-3 py-2 border-b border-adminBorder">
                    <p className="text-xs font-bold text-adminText truncate">
                      {user?.email || user?.username || "Platform Admin"}
                    </p>
                    <p className="text-[10px] text-adminAccentStrong uppercase tracking-wider font-semibold mt-0.5">
                      {roleLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/dashboard/profile");
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-adminMuted hover:bg-adminElevated hover:text-adminText transition-colors cursor-pointer"
                  >
                    My Profile &amp; Security
                  </button>
                  {hasPlatformCapability(user, [C.SECURITY_AUDIT_READ, C.AUDIT_READ]) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        navigate("/admin/security");
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-adminMuted hover:bg-adminElevated hover:text-adminText transition-colors cursor-pointer"
                    >
                      Security & Audit Logs
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-adminDanger hover:bg-adminDanger/10 transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut size={13} />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
