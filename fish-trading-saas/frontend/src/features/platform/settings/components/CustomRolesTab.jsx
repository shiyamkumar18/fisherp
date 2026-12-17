import React, { useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Copy,
  Edit2,
  Eye,
  History,
  Lock,
  Plus,
  Power,
  Search,
  Shield,
  Trash2,
  UserCog,
} from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { fetchPermissionRoleDefaults } from "@/services/settingsService";
import { useAuthStore } from "@/store/authStore";

const ROLE_MODULES = [
  { key: "dashboard", label: "Dashboard" },
  { key: "sales", label: "Sales" },
  { key: "purchases", label: "Purchases" },
  { key: "inventory", label: "Inventory" },
  { key: "auction", label: "Auction" },
  { key: "products", label: "Products" },
  { key: "buyers", label: "Buyers" },
  { key: "suppliers", label: "Suppliers" },
  { key: "finance", label: "Finance" },
  { key: "payments", label: "Payments" },
  { key: "accounting", label: "Accounting" },
  { key: "branches", label: "Branches" },
  { key: "employees", label: "Employees" },
  { key: "reports", label: "Reports" },
  { key: "settings", label: "Settings" },
];

const ACTIONS = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Delete" },
  { key: "approve", label: "Approve" },
  { key: "export", label: "Export" },
  { key: "manage", label: "Manage" },
];

const BASE_ROLE_MAP = {
  staff: "Staff",
  operations_manager: "Operations Manager",
  branch_manager: "Branch Manager",
  accountant: "Accountant",
  finance_manager: "Finance Manager",
  viewer: "Viewer",
};

export default function CustomRolesTab({
  roles = [],
  standardRoles = [],
  permissionGroups = [],
  branches = [],
  canEdit = false,
  isTenantAdmin = false,
  onCreate,
  onUpdate,
  onDuplicate,
  onToggleActive,
  onDelete,
  onOpenAudit,
}) {
  const { user } = useAuthStore();
  const isOwner = user?.role === "owner" || Boolean(user?.is_owner);
  const actorMatrix = user?.module_permissions || null;

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [inspectStandard, setInspectStandard] = useState(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    base_role_mapping: "staff",
    scope_type: "organization",
    assigned_branches: [],
    permissions: {},
    is_active: true,
  });
  const [loadingDefaults, setLoadingDefaults] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reassignRoleId, setReassignRoleId] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roles.filter((r) => {
      if (!q) return true;
      return (
        String(r.name || "").toLowerCase().includes(q) ||
        String(r.description || "").toLowerCase().includes(q)
      );
    });
  }, [roles, search]);

  const isCellLocked = (modKey, actKey) => {
    if (isOwner) return false;
    if (!isTenantAdmin && modKey === "settings") return true;
    if (actorMatrix && actorMatrix[modKey]) {
      return !Boolean(actorMatrix[modKey][actKey]);
    }
    return false;
  };

  const applyBaseDefaults = async (baseRoleKey) => {
    const stdMatch = standardRoles.find((r) => r.key === baseRoleKey);
    if (stdMatch?.permissions) {
      setForm((prev) => ({
        ...prev,
        scope_type: stdMatch.default_scope || prev.scope_type,
        permissions: JSON.parse(JSON.stringify(stdMatch.permissions)),
      }));
      return;
    }
    setLoadingDefaults(true);
    try {
      const res = await fetchPermissionRoleDefaults(baseRoleKey);
      const perms = res?.permissions || {};
      const next = {};
      ROLE_MODULES.forEach((m) => {
        const src = perms[m.key] || {};
        next[m.key] = {};
        ACTIONS.forEach((a) => {
          next[m.key][a.key] = Boolean(src[a.key]);
        });
      });
      setForm((prev) => ({ ...prev, permissions: next }));
    } catch {
      // Keep current matrix if defaults unavailable
    } finally {
      setLoadingDefaults(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: "",
      description: "",
      base_role_mapping: "staff",
      scope_type: "organization",
      assigned_branches: [],
      permissions: {},
      is_active: true,
    });
    setModalOpen(true);
    applyBaseDefaults("staff");
  };

  const openEdit = (role) => {
    setEditing(role);
    setForm({
      name: role.name || "",
      description: role.description || "",
      base_role_mapping: role.base_role_mapping || "staff",
      scope_type: role.scope_type || "organization",
      assigned_branches: Array.isArray(role.assigned_branches) ? role.assigned_branches : [],
      permissions: role.permissions || {},
      is_active: role.is_active !== false,
    });
    setModalOpen(true);
  };

  const toggleMatrixCell = (modKey, actKey) => {
    if (isCellLocked(modKey, actKey)) return;
    setForm((prev) => {
      const curMod = prev.permissions[modKey] || {};
      return {
        ...prev,
        permissions: {
          ...prev.permissions,
          [modKey]: { ...curMod, [actKey]: !curMod[actKey] },
        },
      };
    });
  };

  const toggleBranch = (branchId) => {
    setForm((prev) => {
      const exists = prev.assigned_branches.includes(branchId);
      return {
        ...prev,
        assigned_branches: exists
          ? prev.assigned_branches.filter((id) => id !== branchId)
          : [...prev.assigned_branches, branchId],
      };
    });
  };

  const executeSave = async () => {
    setConfirmSave(false);
    setSaving(true);
    try {
      const payload = {
        ...form,
        assigned_branches: form.scope_type === "branch" ? form.assigned_branches : [],
      };
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editing) {
      setConfirmSave(true);
      return;
    }
    executeSave();
  };

  const summarizeModules = (perms = {}) =>
    ROLE_MODULES.filter((m) => Object.values(perms[m.key] || {}).some(Boolean)).map((m) => m.label);

  return (
    <div className="space-y-6">
      {/* Standard Tenant Roles Catalog */}
      {standardRoles.length > 0 && (
        <Card className="p-6 space-y-4" hoverEffect={false}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
                <Shield size={18} className="text-gold" />
                Standard Organization Roles ({standardRoles.length})
              </h3>
              <p className="text-xs text-textSecondary mt-1">
                Built-in least-privilege roles combined with permission groups and branch scope.
              </p>
            </div>
            {onOpenAudit && (
              <Button type="button" variant="outline" size="sm" onClick={onOpenAudit}>
                <History size={14} />
                Audit History
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {standardRoles.map((sr) => (
              <div
                key={sr.key}
                className="rounded-xl border border-border bg-bgSecondary/25 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-textPrimary">{sr.label}</span>
                    <Badge status={sr.default_scope === "branch" ? "warning" : "default"}>
                      {sr.default_scope === "branch" ? "Branch Scope" : "Org Scope"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-textSecondary leading-relaxed">{sr.description}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs">
                  <span className="text-textSecondary font-medium">
                    {sr.assigned_count ?? 0} user{sr.assigned_count === 1 ? "" : "s"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectStandard(sr)}
                    className="inline-flex items-center gap-1 text-gold font-semibold hover:underline cursor-pointer"
                  >
                    <Eye size={12} /> Matrix
                  </button>
                </div>
              </div>
            ))}
          </div>

          {permissionGroups.length > 0 && (
            <div className="pt-2 border-t border-border/60">
              <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary mb-2">
                Composable Operational Permission Groups
              </p>
              <div className="flex flex-wrap gap-2">
                {permissionGroups.map((pg) => (
                  <span
                    key={pg.key}
                    title={pg.description}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs font-medium text-textPrimary"
                  >
                    <CheckCircle2 size={12} className="text-gold" />
                    {pg.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Custom Roles */}
      <Card className="p-6 space-y-5" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <UserCog size={18} className="text-gold" />
              Custom Roles & Permission Templates
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Create, duplicate, branch-scope, and manage reusable templates strictly within your administrative scope.
            </p>
          </div>
          {canEdit && (
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus size={14} />
              Create Custom Role
            </Button>
          )}
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textSecondary pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search custom roles..."
            className="h-10 pl-9 text-sm"
            aria-label="Search custom roles"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-bgSecondary/20 p-10 text-center space-y-2">
            <UserCog size={24} className="mx-auto text-textSecondary/60" />
            <p className="text-sm font-semibold text-textPrimary">No custom roles created yet</p>
            <p className="text-xs text-textSecondary">
              Create a custom role template to standardize module permissions and branch scopes across your organization.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((role) => {
              const allowedMods = summarizeModules(role.permissions);
              return (
                <div
                  key={role.id}
                  className="rounded-2xl border border-border bg-bgSecondary/30 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-base text-textPrimary">{role.name}</h4>
                          <Badge status={role.is_active ? "success" : "default"}>
                            {role.is_active ? "Active" : "Inactive"}
                          </Badge>
                          <Badge status={role.scope_type === "branch" ? "warning" : "default"}>
                            {role.scope_type === "branch" ? "Branch Scoped" : "Org Scoped"}
                          </Badge>
                        </div>
                        <p className="text-xs text-textSecondary mt-1">
                          {role.description || "No description provided."}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-textSecondary shrink-0">
                        {role.staff_count || 0} assigned
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {allowedMods.length === 0 ? (
                        <span className="text-xs text-textSecondary">No module permissions enabled</span>
                      ) : (
                        allowedMods.map((label) => (
                          <span
                            key={label}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-surface border border-border text-textPrimary"
                          >
                            <CheckCircle2 size={11} className="text-success" />
                            {label}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                      <Button type="button" variant="outline" size="sm" onClick={() => openEdit(role)}>
                        <Edit2 size={13} />
                        Edit Matrix
                      </Button>
                      {onDuplicate && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onDuplicate(role.id)}
                          aria-label={`Duplicate ${role.name}`}
                          title="Duplicate Role"
                        >
                          <Copy size={13} />
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          onToggleActive
                            ? onToggleActive(role.id)
                            : onUpdate(role.id, { is_active: !role.is_active })
                        }
                        aria-label={role.is_active ? `Deactivate ${role.name}` : `Activate ${role.name}`}
                        title={role.is_active ? "Deactivate Role" : "Activate Role"}
                      >
                        <Power size={13} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setReassignRoleId("");
                          setDeleteTarget(role);
                        }}
                        aria-label={`Delete ${role.name}`}
                        title="Delete Role"
                      >
                        <Trash2 size={13} className="text-danger" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Inspect Standard Role Matrix */}
      <Dialog open={Boolean(inspectStandard)} onOpenChange={() => setInspectStandard(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield size={18} className="text-gold" />
              {inspectStandard?.label} — Default Permission Matrix
            </DialogTitle>
            <DialogDescription>{inspectStandard?.description}</DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-tableHeader">
                <tr>
                  <th className="p-3 border-b border-border font-bold uppercase text-textSecondary">Module</th>
                  {ACTIONS.map((a) => (
                    <th key={a.key} className="p-3 border-b border-border text-center font-bold uppercase text-textSecondary">
                      {a.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ROLE_MODULES.map((m) => {
                  const row = inspectStandard?.permissions?.[m.key] || {};
                  return (
                    <tr key={m.key}>
                      <td className="p-2.5 px-3 font-bold text-textPrimary">{m.label}</td>
                      {ACTIONS.map((a) => (
                        <td key={a.key} className="p-2.5 text-center">
                          {row[a.key] ? (
                            <CheckCircle2 size={14} className="inline text-success" />
                          ) : (
                            <span className="text-textSecondary/40">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setInspectStandard(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Custom Role Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield size={18} className="text-gold" />
              {editing ? `Edit Role: ${editing.name}` : "Create Custom Role"}
            </DialogTitle>
            <DialogDescription>
              Configure tenant-scoped module permissions and branch boundaries. Privileges above your authority are locked.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="role-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Role Name *
                </label>
                <Input
                  id="role-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Harbor Dispatch Lead"
                />
              </div>

              <div>
                <label htmlFor="role-base" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Base Role Preset
                </label>
                <select
                  id="role-base"
                  value={form.base_role_mapping}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((p) => ({ ...p, base_role_mapping: val }));
                    applyBaseDefaults(val);
                  }}
                  className="h-11 w-full px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  {Object.entries(BASE_ROLE_MAP).map(([val, label]) => (
                    <option key={val} value={val}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="role-scope" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Scope Boundary
                </label>
                <select
                  id="role-scope"
                  value={form.scope_type}
                  onChange={(e) => setForm((p) => ({ ...p, scope_type: e.target.value }))}
                  className="h-11 w-full px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  <option value="organization">Organization-wide</option>
                  <option value="branch">Assigned Branches Only</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="role-desc" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Description
                </label>
                <Input
                  id="role-desc"
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Summarize operational authority for this role"
                />
              </div>
            </div>

            {form.scope_type === "branch" && (
              <div className="rounded-xl border border-border bg-bgSecondary/20 p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-textSecondary flex items-center gap-1.5">
                  <Building2 size={13} className="text-gold" /> Allowed Branches
                </p>
                {branches.length === 0 ? (
                  <p className="text-xs text-textSecondary">No branches configured yet in Organization Branches.</p>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {branches.map((b) => (
                      <label key={b.id} className="inline-flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.assigned_branches.includes(b.id)}
                          onChange={() => toggleBranch(b.id)}
                          className="h-4 w-4 accent-primary"
                        />
                        {b.name}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="overflow-x-auto border border-border rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-tableHeader">
                  <tr>
                    <th className="p-3 border-b border-border font-bold uppercase tracking-wider text-textSecondary">
                      Module
                    </th>
                    {ACTIONS.map((a) => (
                      <th key={a.key} className="p-3 border-b border-border text-center font-bold uppercase tracking-wider text-textSecondary">
                        {a.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ROLE_MODULES.map((m) => {
                    const rowPerms = form.permissions[m.key] || {};
                    return (
                      <tr key={m.key} className="hover:bg-hover/40">
                        <td className="p-2.5 px-3 font-bold text-textPrimary">{m.label}</td>
                        {ACTIONS.map((a) => {
                          const locked = isCellLocked(m.key, a.key);
                          return (
                            <td key={a.key} className="p-2.5 text-center">
                              {locked ? (
                                <Lock size={13} className="inline text-textSecondary/50" aria-label={`${m.label} ${a.label} locked`} />
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={Boolean(rowPerms[a.key])}
                                  onChange={() => toggleMatrixCell(m.key, a.key)}
                                  disabled={loadingDefaults}
                                  aria-label={`${m.label} ${a.label}`}
                                  className="h-4 w-4 accent-primary cursor-pointer"
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing ? "Update Role" : "Create Role"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmSave}
        title="Confirm Role Permission Changes?"
        description="Modifying permissions for an existing custom role affects assigned staff and revokes their active sessions for security."
        confirmLabel="Confirm Update"
        onConfirm={executeSave}
        onCancel={() => setConfirmSave(false)}
      />

      {/* Safe Delete / Reassignment Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Custom Role: {deleteTarget?.name}</DialogTitle>
            <DialogDescription>
              {Number(deleteTarget?.staff_count || 0) > 0
                ? `${deleteTarget.staff_count} staff member(s) are assigned to this role. Select a replacement active role to safely reassign them before deletion.`
                : "Are you sure you want to delete this custom role?"}
            </DialogDescription>
          </DialogHeader>
          {Number(deleteTarget?.staff_count || 0) > 0 && (
            <div className="space-y-1.5">
              <label htmlFor="reassign-role" className="block text-xs font-bold uppercase text-textSecondary">
                Reassign Staff To *
              </label>
              <select
                id="reassign-role"
                value={reassignRoleId}
                onChange={(e) => setReassignRoleId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
              >
                <option value="">Select target active role...</option>
                {roles
                  .filter((r) => r.id !== deleteTarget?.id && r.is_active)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={Number(deleteTarget?.staff_count || 0) > 0 && !reassignRoleId}
              onClick={async () => {
                const target = deleteTarget;
                const reassign = reassignRoleId || null;
                setDeleteTarget(null);
                if (target) await onDelete(target.id, reassign);
              }}
            >
              Delete Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
