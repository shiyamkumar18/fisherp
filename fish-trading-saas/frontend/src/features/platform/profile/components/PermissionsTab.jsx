import React, { useEffect, useState } from "react";
import { CheckCircle2, Lock, MinusCircle, Shield, UserCog } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/Badge";
import { usePermission } from "@/hooks/usePermission";
import { fetchPermissionsRoles } from "@/services/profileService";

const MODULE_GROUPS = [
  { key: "dashboard", label: "Dashboard" },
  { key: "reports", label: "Reports & Analytics" },
  { key: "purchases", label: "Purchases" },
  { key: "sales", label: "Sales" },
  { key: "inventory", label: "Inventory" },
  { key: "catalog", label: "Products" },
  { key: "suppliers", label: "Suppliers" },
  { key: "customers", label: "Customers / Buyers" },
  { key: "payments", label: "Payments" },
  { key: "settings", label: "Settings" },
];

function StatusPill({ state }) {
  if (state === "allowed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-success">
        <CheckCircle2 size={12} />
        Allowed
      </span>
    );
  }
  if (state === "not_assigned") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-border/40 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-textSecondary">
        <MinusCircle size={12} />
        Not Assigned
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-danger">
      <Lock size={12} />
      Restricted
    </span>
  );
}

export default function PermissionsTab({ profile }) {
  const {
    role,
    isTenantAdmin,
    isPlatformUser,
    isRawPlatformStaff,
    canViewForm,
    canEditForm,
    canDelete,
    canViewFinancial,
    canManageStaff,
  } = usePermission();

  const [roleMatrix, setRoleMatrix] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchPermissionsRoles()
      .then((roles) => {
        if (cancelled || !Array.isArray(roles)) return;
        const normalizedTarget = String(profile.role_display || profile.role || role || "")
          .toLowerCase()
          .replace(/_/g, " ");
        const match = roles.find(
          (r) => String(r.name || "").toLowerCase().replace(/_/g, " ") === normalizedTarget
        );
        if (match?.permissions) {
          setRoleMatrix(match.permissions);
        }
      })
      .catch(() => {
        // Fallback cleanly to local RBAC hook if permissions catalog is unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [profile.role, profile.role_display, role]);

  const granular = profile.granular_permissions || {};

  const resolveState = (moduleKey, action) => {
    // 1. User-level granular override takes top precedence
    if (granular[moduleKey] && typeof granular[moduleKey][action] !== "undefined") {
      return granular[moduleKey][action] ? "allowed" : "restricted";
    }

    // 2. Database role matrix when available for module+action
    const backendKey = moduleKey === "catalog" ? "products" : moduleKey;
    const matrixMod = roleMatrix?.[moduleKey] || roleMatrix?.[backendKey];
    if (matrixMod && typeof matrixMod[action] !== "undefined") {
      return matrixMod[action] ? "allowed" : "restricted";
    }

    // 3. Frontend RBAC hook matching backend fallback rules
    if (action === "view") {
      return canViewForm(moduleKey) ? "allowed" : "not_assigned";
    }
    if (action === "edit") {
      return canEditForm(moduleKey) ? "allowed" : "restricted";
    }
    if (action === "delete") {
      if (moduleKey === "dashboard" || moduleKey === "reports") return "not_assigned";
      return canDelete(moduleKey) ? "allowed" : "restricted";
    }
    return "not_assigned";
  };

  const specialCapabilities = [
    {
      title: "Financials & Profit Margins",
      allowed: Boolean(profile.can_view_financials || canViewFinancial()),
    },
    {
      title: "Staff Management",
      allowed: Boolean(profile.can_manage_users || canManageStaff()),
    },
    {
      title: "Delete Records",
      allowed: Boolean(profile.can_delete_records || canDelete("sales") || isTenantAdmin() || isPlatformUser()),
    },
    {
      title: "Sales Operations",
      allowed: Boolean(canViewForm("sales") || canEditForm("sales")),
    },
    {
      title: "Inventory & Purchases",
      allowed: Boolean(canViewForm("inventory") || canViewForm("purchases")),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Role Summary Card */}
      <Card className="p-6 space-y-5" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <UserCog size={18} className="text-gold" />
              Role & Module Access (Read-Only)
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Access scope enforced by your workspace role and multi-tenant RBAC rules.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge status="primary">{profile.role_display || profile.role || "User"}</Badge>
            <Badge status="default">
              {isRawPlatformStaff
                ? "Platform Scope"
                : profile.company_name || "Tenant Scoped"}
            </Badge>
          </div>
        </div>

        {/* Special Capabilities Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {specialCapabilities.map((perm) => (
            <div
              key={perm.title}
              className="flex items-center gap-3 p-3.5 border border-border rounded-xl bg-bgSecondary/40"
            >
              {perm.allowed ? (
                <CheckCircle2 size={16} className="text-success shrink-0" />
              ) : (
                <Lock size={16} className="text-textSecondary/60 shrink-0" />
              )}
              <span
                className={`text-xs font-bold ${
                  perm.allowed ? "text-textPrimary" : "text-textSecondary"
                }`}
              >
                {perm.title}
              </span>
              <span
                className={`ml-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                  perm.allowed
                    ? "bg-success/10 text-success"
                    : "bg-border/40 text-textSecondary"
                }`}
              >
                {perm.allowed ? "Allowed" : "Restricted"}
              </span>
            </div>
          ))}
        </div>

        {/* Module Matrix Table (Desktop) */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-tableHeader border-b border-border text-[11px] uppercase tracking-wider text-textSecondary">
                <th className="py-3 px-4 font-bold">Module</th>
                <th className="py-3 px-4 font-bold">View / Read</th>
                <th className="py-3 px-4 font-bold">Create / Update</th>
                <th className="py-3 px-4 font-bold">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {MODULE_GROUPS.map((mod) => (
                <tr key={mod.key} className="hover:bg-hover/40 transition-colors">
                  <td className="py-3 px-4 font-semibold text-textPrimary">{mod.label}</td>
                  <td className="py-3 px-4">
                    <StatusPill state={resolveState(mod.key, "view")} />
                  </td>
                  <td className="py-3 px-4">
                    <StatusPill state={resolveState(mod.key, "edit")} />
                  </td>
                  <td className="py-3 px-4">
                    <StatusPill state={resolveState(mod.key, "delete")} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Module Cards (Mobile) */}
        <div className="md:hidden space-y-3">
          {MODULE_GROUPS.map((mod) => (
            <div
              key={mod.key}
              className="rounded-xl border border-border bg-bgSecondary/30 p-3.5 space-y-2.5"
            >
              <p className="text-sm font-bold text-textPrimary">{mod.label}</p>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span className="block text-textSecondary mb-1">Read</span>
                  <StatusPill state={resolveState(mod.key, "view")} />
                </div>
                <div>
                  <span className="block text-textSecondary mb-1">Edit</span>
                  <StatusPill state={resolveState(mod.key, "edit")} />
                </div>
                <div>
                  <span className="block text-textSecondary mb-1">Delete</span>
                  <StatusPill state={resolveState(mod.key, "delete")} />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Granular Custom Overrides */}
        {Object.keys(granular).length > 0 && (
          <div className="p-4 border border-warning/30 bg-warning/5 rounded-xl space-y-2">
            <h4 className="text-sm font-bold text-warning flex items-center gap-2">
              <Shield size={14} /> Custom Granular Overrides Active
            </h4>
            <ul className="text-xs text-textSecondary space-y-1">
              {Object.entries(granular).map(([key, val]) => {
                const summary =
                  val && typeof val === "object"
                    ? Object.entries(val)
                        .filter(([, allowed]) => Boolean(allowed))
                        .map(([action]) => action)
                        .join(", ") || "None"
                    : val
                    ? "Allowed"
                    : "Restricted";
                return (
                  <li key={key}>
                    <strong className="capitalize text-textPrimary">{key}</strong>: {summary}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <p className="text-xs text-textSecondary border-t border-border pt-3">
          Permissions are read-only and strictly scoped to your current tenant workspace. Contact your Tenant Admin to request changes.
        </p>
      </Card>
    </div>
  );
}
