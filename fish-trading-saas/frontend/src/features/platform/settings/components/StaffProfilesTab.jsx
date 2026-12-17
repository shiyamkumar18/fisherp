import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  Edit2,
  Eye,
  KeyRound,
  LogOut,
  Mail,
  Plus,
  Power,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  Users,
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
import {
  TENANT_PERMISSION_GROUPS,
  TENANT_ROLE_OPTIONS,
} from "@/hooks/usePermission";

const ROLE_DB_NAME_MAP = {
  owner: "owner",
  organization_admin: "organization_admin",
  finance_manager: "finance_manager",
  accountant: "accountant",
  operations_manager: "operations_manager",
  branch_manager: "branch_manager",
  staff: "staff",
  viewer: "viewer",
  tenant_admin: "organization_admin",
};

const ROLE_OPTIONS = TENANT_ROLE_OPTIONS;

const PERM_MODULES = [
  "dashboard",
  "sales",
  "purchases",
  "inventory",
  "auction",
  "products",
  "buyers",
  "suppliers",
  "finance",
  "payments",
  "accounting",
  "branches",
  "employees",
  "reports",
  "settings",
];

const PERM_COLUMNS = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Delete" },
  { key: "approve", label: "Approve" },
  { key: "export", label: "Export" },
  { key: "manage", label: "Manage" },
];

export default function StaffProfilesTab({
  staff = [],
  orgStaff = [],
  departments = [],
  branches = [],
  invites = [],
  currentUserId,
  isOwner = false,
  canEdit = false,
  onCreateStaff,
  onUpdateStaff,
  onSyncOrgProfile,
  onSendInvite,
  onResendInvite,
  onRevokeInvite,
  onRevokeSessions,
  onTransferOwnership,
}) {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("username");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [loadingRolePerms, setLoadingRolePerms] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    username: "",
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    role: "staff",
    permission_groups: [],
    scope_type: "organization",
    assigned_branch_ids: [],
    department: "",
    branchId: "",
    departmentId: "",
    is_active: true,
    granular_permissions: {},
  });

  const [viewMember, setViewMember] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'status' | 'reset' | 'revoke_sessions', member }
  const [tempPasswordBanner, setTempPasswordBanner] = useState(null); // { username, password }
  const [copiedTemp, setCopiedTemp] = useState(false);

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [inviteForm, setInviteForm] = useState({
    email: "",
    first_name: "",
    last_name: "",
    role: "staff",
    permission_groups: [],
    scope_type: "organization",
    assigned_branch_ids: [],
    department_id: "",
  });

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Merge User records with Organization StaffProfile records (branch / department links)
  const enrichedStaff = useMemo(() => {
    const profileByUserId = new Map();
    orgStaff.forEach((sp) => {
      if (sp.user?.id) profileByUserId.set(sp.user.id, sp);
    });

    return staff.map((u) => {
      const sp = profileByUserId.get(u.id) || null;
      return {
        ...u,
        orgProfile: sp,
        branchId: sp?.branch || null,
        branchName: sp?.branch_detail?.name || "",
        departmentId: sp?.department || null,
        departmentName: sp?.department_detail?.name || u.department || "",
      };
    });
  }, [staff, orgStaff]);

  const metrics = useMemo(() => {
    const total = enrichedStaff.length;
    const active = enrichedStaff.filter((s) => s.is_active && !s.is_suspended).length;
    const inactive = total - active;
    const branchAssigned = enrichedStaff.filter((s) => Boolean(s.branchId)).length;
    return { total, active, inactive, branchAssigned };
  }, [enrichedStaff]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = enrichedStaff.filter((s) => {
      const isActiveMember = s.is_active && !s.is_suspended;
      if (statusFilter === "active" && !isActiveMember) return false;
      if (statusFilter === "inactive" && isActiveMember) return false;
      if (roleFilter !== "all" && s.role !== roleFilter) return false;
      if (deptFilter !== "all" && String(s.departmentId || "") !== String(deptFilter)) return false;
      if (branchFilter !== "all" && String(s.branchId || "") !== String(branchFilter)) return false;
      if (!q) return true;
      const fullName = `${s.first_name || ""} ${s.last_name || ""}`.trim().toLowerCase();
      return (
        fullName.includes(q) ||
        String(s.username || "").toLowerCase().includes(q) ||
        String(s.email || "").toLowerCase().includes(q) ||
        String(s.phone || "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "role") return String(a.role || "").localeCompare(String(b.role || ""));
      if (sortBy === "last_login") {
        const tA = a.last_login ? new Date(a.last_login).getTime() : 0;
        const tB = b.last_login ? new Date(b.last_login).getTime() : 0;
        return tB - tA;
      }
      return String(a.username || "").localeCompare(String(b.username || ""));
    });
  }, [enrichedStaff, search, roleFilter, deptFilter, branchFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  async function loadRoleDefaults(roleValue) {
    const dbRoleName = ROLE_DB_NAME_MAP[roleValue];
    if (!dbRoleName) return {};
    try {
      setLoadingRolePerms(true);
      const res = await fetchPermissionRoleDefaults(dbRoleName);
      const perms = res?.permissions || {};
      const next = {};
      for (const mod of PERM_MODULES) {
        const modPerms = perms[mod] || {};
        next[mod] = {};
        for (const col of PERM_COLUMNS) {
          next[mod][col.key] = Boolean(modPerms[col.key]);
        }
      }
      return next;
    } catch {
      return {};
    } finally {
      setLoadingRolePerms(false);
    }
  }

  const openCreateModal = async () => {
    setEditingMember(null);
    setFormError("");
    const defaults = await loadRoleDefaults("staff");
    setForm({
      username: "",
      first_name: "",
      last_name: "",
      email: "",
      phone: "",
      role: "staff",
      permission_groups: [],
      scope_type: "organization",
      assigned_branch_ids: [],
      department: "",
      branchId: "",
      departmentId: "",
      is_active: true,
      granular_permissions: defaults,
    });
    setModalOpen(true);
  };

  const openEditModal = async (member) => {
    setEditingMember(member);
    setFormError("");
    const hasPerms =
      member.granular_permissions && Object.keys(member.granular_permissions).length > 0;
    const assignedBranchIds = Array.isArray(member.assigned_branch_ids)
      ? member.assigned_branch_ids
      : member.branchId
      ? [member.branchId]
      : [];
    setForm({
      username: member.username || "",
      first_name: member.first_name || "",
      last_name: member.last_name || "",
      email: member.email || "",
      phone: member.phone || "",
      role: member.role || "staff",
      permission_groups: Array.isArray(member.permission_groups) ? member.permission_groups : [],
      scope_type: member.scope_type || "organization",
      assigned_branch_ids: assignedBranchIds,
      department: member.department || "",
      branchId: member.branchId ? String(member.branchId) : "",
      departmentId: member.departmentId ? String(member.departmentId) : "",
      is_active: member.is_active !== false && !member.is_suspended,
      granular_permissions: member.granular_permissions || {},
    });
    setModalOpen(true);
    if (!hasPerms) {
      const defaults = await loadRoleDefaults(member.role || "staff");
      setForm((prev) => ({ ...prev, granular_permissions: defaults }));
    }
  };

  const handleRoleChange = async (newRole) => {
    const defaultScope = newRole === "branch_manager" || newRole === "operations_manager" ? "branch" : "organization";
    setForm((prev) => ({ ...prev, role: newRole, scope_type: defaultScope }));
    const defaults = await loadRoleDefaults(newRole);
    setForm((prev) => ({ ...prev, role: newRole, scope_type: defaultScope, granular_permissions: defaults }));
  };

  const toggleGroup = (groupKey) => {
    setForm((prev) => {
      const exists = prev.permission_groups.includes(groupKey);
      return {
        ...prev,
        permission_groups: exists
          ? prev.permission_groups.filter((g) => g !== groupKey)
          : [...prev.permission_groups, groupKey],
      };
    });
  };

  const toggleAssignedBranch = (branchId) => {
    setForm((prev) => {
      const exists = prev.assigned_branch_ids.includes(branchId);
      const nextIds = exists
        ? prev.assigned_branch_ids.filter((id) => id !== branchId)
        : [...prev.assigned_branch_ids, branchId];
      return {
        ...prev,
        assigned_branch_ids: nextIds,
        branchId: nextIds[0] ? String(nextIds[0]) : "",
      };
    });
  };

  const handleTogglePerm = (mod, action) => {
    setForm((prev) => {
      const curMod = prev.granular_permissions[mod] || {};
      return {
        ...prev,
        granular_permissions: {
          ...prev.granular_permissions,
          [mod]: { ...curMod, [action]: !curMod[action] },
        },
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.username.trim() || !form.email.trim()) {
      setFormError("Username and email address are required.");
      return;
    }

    setSaving(true);
    try {
      const selectedDept = departments.find((d) => String(d.id) === String(form.departmentId));
      const deptLabel = selectedDept ? selectedDept.name : form.department;
      let userId = editingMember?.id;

      const effectiveBranchIds =
        form.scope_type === "branch"
          ? form.assigned_branch_ids.length > 0
            ? form.assigned_branch_ids
            : form.branchId
            ? [Number(form.branchId)]
            : []
          : form.branchId
          ? [Number(form.branchId)]
          : [];

      if (editingMember) {
        await onUpdateStaff({
          user_id: editingMember.id,
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          phone: form.phone.trim(),
          department: deptLabel,
          role: form.role,
          permission_groups: form.permission_groups,
          scope_type: form.scope_type,
          assigned_branch_ids: effectiveBranchIds,
          is_active: form.is_active,
          is_suspended: !form.is_active,
          granular_permissions: form.granular_permissions,
        });
      } else {
        const res = await onCreateStaff({
          username: form.username.trim(),
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          department: deptLabel,
          role: form.role,
          permission_groups: form.permission_groups,
          scope_type: form.scope_type,
          assigned_branch_ids: effectiveBranchIds,
          granular_permissions: form.granular_permissions,
        });
        userId = res?.user?.id;
        if (res?.temp_password) {
          setTempPasswordBanner({ username: form.username.trim(), password: res.temp_password });
        }
      }

      if (userId && (form.branchId || form.departmentId || editingMember?.orgProfile)) {
        await onSyncOrgProfile?.({
          userId,
          existingProfileId: editingMember?.orgProfile?.id || null,
          branch: form.branchId ? Number(form.branchId) : null,
          department: form.departmentId ? Number(form.departmentId) : null,
        });
      }

      setModalOpen(false);
    } catch (err) {
      setFormError(err?.response?.data?.error || err?.message || "Failed to save staff member.");
    } finally {
      setSaving(false);
    }
  };

  const handleExecuteConfirmAction = async () => {
    if (!confirmAction) return;
    const { type, member } = confirmAction;
    setConfirmAction(null);
    if (type === "status") {
      const nextActive = !(member.is_active && !member.is_suspended);
      await onUpdateStaff({
        user_id: member.id,
        is_active: nextActive,
        is_suspended: !nextActive,
      });
    } else if (type === "reset") {
      const res = await onUpdateStaff({ user_id: member.id, reset_password: true });
      if (res?.temp_password) {
        setTempPasswordBanner({ username: member.username, password: res.temp_password });
      }
    } else if (type === "revoke_sessions") {
      await onRevokeSessions?.(member.id);
    }
  };

  const handleSendInviteSubmit = async (e) => {
    e.preventDefault();
    setInviteError("");
    setInviting(true);
    try {
      await onSendInvite?.({
        ...inviteForm,
        department_id: inviteForm.department_id ? Number(inviteForm.department_id) : null,
      });
      setInviteModalOpen(false);
      setInviteForm({
        email: "",
        first_name: "",
        last_name: "",
        role: "staff",
        permission_groups: [],
        scope_type: "organization",
        assigned_branch_ids: [],
        department_id: "",
      });
    } catch (err) {
      setInviteError(err?.response?.data?.error || err?.message || "Failed to send invitation.");
    } finally {
      setInviting(false);
    }
  };

  const handleTransferOwnershipSubmit = async (e) => {
    e.preventDefault();
    if (!transferTargetId) return;
    setTransferring(true);
    try {
      await onTransferOwnership?.(Number(transferTargetId));
      setTransferModalOpen(false);
    } finally {
      setTransferring(false);
    }
  };

  const handleCopyTemp = async () => {
    if (!tempPasswordBanner?.password || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(tempPasswordBanner.password);
      setCopiedTemp(true);
      setTimeout(() => setCopiedTemp(false), 2000);
    } catch {
      // Ignore clipboard denial
    }
  };

  return (
    <div className="space-y-6">
      {/* One-time Provisioned Credentials Notice */}
      {tempPasswordBanner && (
        <div
          role="status"
          className="rounded-2xl border border-gold/40 bg-goldSoft p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-xs space-y-1">
            <p className="font-bold text-textPrimary">
              Temporary password generated for @{tempPasswordBanner.username}
            </p>
            <p className="text-textSecondary">
              Share this one-time password securely:{" "}
              <code className="px-2 py-0.5 rounded bg-surface border border-border font-mono text-gold select-all">
                {tempPasswordBanner.password}
              </code>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={handleCopyTemp}>
              {copiedTemp ? <Check size={13} /> : <Copy size={13} />}
              {copiedTemp ? "Copied" : "Copy"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setTempPasswordBanner(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4" hoverEffect={false}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">Total Staff</p>
          <p className="mt-1 text-2xl font-extrabold text-textPrimary">{metrics.total}</p>
        </Card>
        <Card className="p-4" hoverEffect={false}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">Active Accounts</p>
          <p className="mt-1 text-2xl font-extrabold text-success">{metrics.active}</p>
        </Card>
        <Card className="p-4" hoverEffect={false}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">Inactive / Suspended</p>
          <p className="mt-1 text-2xl font-extrabold text-warning">{metrics.inactive}</p>
        </Card>
        <Card className="p-4" hoverEffect={false}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-textSecondary">Branch Assigned</p>
          <p className="mt-1 text-2xl font-extrabold text-gold">{metrics.branchAssigned}</p>
        </Card>
      </div>

      {/* Main Directory Card */}
      <Card className="p-6 space-y-5" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Users size={18} className="text-gold" />
              Team Members & Access
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Manage staff accounts, roles, branch assignments, and workspace permissions.
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {isOwner && onTransferOwnership && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTransferTargetId("");
                    setTransferModalOpen(true);
                  }}
                >
                  <Crown size={14} className="text-gold" />
                  Transfer Ownership
                </Button>
              )}
              {onSendInvite && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setInviteError("");
                    setInviteModalOpen(true);
                  }}
                >
                  <Mail size={14} />
                  Invite Staff
                </Button>
              )}
              <Button type="button" size="sm" onClick={openCreateModal}>
                <Plus size={15} />
                Add Staff
              </Button>
            </div>
          )}
        </div>

        {/* Search, Filters & Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textSecondary pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, username, email..."
              className="h-10 pl-9 text-xs"
              aria-label="Search staff"
            />
          </div>

          <select
            aria-label="Filter staff by role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
          >
            <option value="all">All Roles</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>

          <select
            aria-label="Filter staff by department"
            value={deptFilter}
            onChange={(e) => {
              setDeptFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter staff by branch"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
          >
            <option value="all">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter staff by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 flex-1 px-3 rounded-xl border border-border bg-input text-xs text-textPrimary"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <select
              aria-label="Sort staff"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-10 px-2.5 rounded-xl border border-border bg-input text-xs text-textPrimary"
            >
              <option value="username">Sort: Name</option>
              <option value="role">Sort: Role</option>
              <option value="last_login">Sort: Active</option>
            </select>
          </div>
        </div>

        {/* Desktop Table */}
        {paginated.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-bgSecondary/20 p-10 text-center space-y-2">
            <Users size={24} className="mx-auto text-textSecondary/60" />
            <p className="text-sm font-semibold text-textPrimary">No matching staff accounts</p>
            <p className="text-xs text-textSecondary">
              Try adjusting your search or filter criteria.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-tableHeader border-b border-border text-[11px] uppercase tracking-wider text-textSecondary">
                  <tr>
                    <th className="py-3 px-4 font-bold">Staff Member</th>
                    <th className="py-3 px-4 font-bold">Contact</th>
                    <th className="py-3 px-4 font-bold">Role & Scope</th>
                    <th className="py-3 px-4 font-bold">Department / Branch</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold">Last Active</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginated.map((s) => {
                    const displayName = [s.first_name, s.last_name].filter(Boolean).join(" ").trim();
                    const isSelf = Number(s.id) === Number(currentUserId);
                    const isActiveMember = s.is_active && !s.is_suspended;
                    return (
                      <tr key={s.id} className="hover:bg-hover/40 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-9 w-9 shrink-0 rounded-xl bg-goldSoft border border-gold/25 flex items-center justify-center text-gold font-bold uppercase text-xs">
                              {(s.first_name?.[0] || s.username?.[0] || "U").toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-textPrimary truncate">
                                {displayName || s.username}
                              </p>
                              <p className="text-xs font-mono text-textSecondary truncate">
                                @{s.username}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <p className="font-medium text-textPrimary">{s.email}</p>
                          <p className="text-textSecondary">{s.phone || "No phone"}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge status={s.role === "owner" ? "warning" : "default"}>
                              {String(s.role || "").replace(/_/g, " ")}
                            </Badge>
                            {s.scope_type === "branch" && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-warning/10 text-warning">
                                Branch
                              </span>
                            )}
                          </div>
                          {Array.isArray(s.permission_groups) && s.permission_groups.length > 0 && (
                            <p className="text-[10px] text-textSecondary mt-1 truncate max-w-[200px]">
                              {s.permission_groups.map((g) => g.replace(/_/g, " ")).join(", ")}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-textSecondary">
                          <p className="text-textPrimary font-medium">{s.departmentName || "—"}</p>
                          <p>{s.branchName || "Unassigned branch"}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge status={isActiveMember ? "success" : "danger"}>
                            {s.is_suspended ? "Suspended" : s.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-textSecondary">
                          {s.last_login ? new Date(s.last_login).toLocaleDateString() : "Never"}
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setViewMember(s)}
                            aria-label={`View ${s.username}`}
                            title="View Profile"
                            className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition-colors"
                          >
                            <Eye size={15} />
                          </button>
                          {canEdit && !isSelf && !(s.is_owner && !isOwner) && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                aria-label={`Edit ${s.username}`}
                                title="Edit & Access"
                                className="p-2 rounded-lg text-textSecondary hover:text-gold hover:bg-goldSoft transition-colors"
                              >
                                <Edit2 size={15} />
                              </button>
                              {onRevokeSessions && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmAction({ type: "revoke_sessions", member: s })}
                                  aria-label={`Revoke sessions for ${s.username}`}
                                  title="Revoke Sessions"
                                  className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition-colors"
                                >
                                  <LogOut size={15} />
                                </button>
                              )}
                              {!s.is_owner && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmAction({ type: "status", member: s })}
                                    aria-label={isActiveMember ? `Deactivate ${s.username}` : `Activate ${s.username}`}
                                    title={isActiveMember ? "Deactivate User" : "Activate User"}
                                    className="p-2 rounded-lg text-textSecondary hover:text-warning hover:bg-warning/10 transition-colors"
                                  >
                                    <Power size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmAction({ type: "reset", member: s })}
                                    aria-label={`Reset password for ${s.username}`}
                                    title="Reset Password"
                                    className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition-colors"
                                  >
                                    <KeyRound size={15} />
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
            <div className="lg:hidden space-y-3">
              {paginated.map((s) => {
                const displayName = [s.first_name, s.last_name].filter(Boolean).join(" ").trim();
                const isSelf = Number(s.id) === Number(currentUserId);
                const isActiveMember = s.is_active && !s.is_suspended;
                return (
                  <div key={s.id} className="rounded-xl border border-border bg-bgSecondary/30 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-textPrimary truncate">
                          {displayName || s.username}
                        </p>
                        <p className="text-xs font-mono text-textSecondary">@{s.username}</p>
                        <p className="text-xs text-textSecondary mt-0.5 truncate">{s.email}</p>
                      </div>
                      <Badge status={isActiveMember ? "success" : "danger"}>
                        {isActiveMember ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-textSecondary">
                      <Badge status="default">{String(s.role || "").replace(/_/g, " ")}</Badge>
                      {s.branchName && <span>Branch: {s.branchName}</span>}
                      {s.departmentName && <span>Dept: {s.departmentName}</span>}
                    </div>
                    <div className="flex items-center justify-end gap-2 border-t border-border pt-2.5">
                      <Button type="button" variant="outline" size="sm" onClick={() => setViewMember(s)}>
                        View
                      </Button>
                      {canEdit && !isSelf && (
                        <Button type="button" variant="outline" size="sm" onClick={() => openEditModal(s)}>
                          Edit Access
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-textSecondary">
                <span>
                  Page {page} of {totalPages} ({filtered.length} total)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} /> Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Add / Edit Staff Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto p-0">
          <DialogHeader className="p-6 border-b border-border bg-surface sticky top-0 z-10">
            <DialogTitle className="flex items-center gap-2">
              <Users size={18} className="text-gold" />
              {editingMember ? "Edit Staff Member & Access" : "Add New Staff Member"}
            </DialogTitle>
            <DialogDescription>
              Configure account credentials, role tier, branch assignment, and module-level overrides.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {formError && (
              <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs font-medium text-danger flex items-center gap-2">
                <AlertCircle size={15} />
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="staff-username" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Username *
                </label>
                <Input
                  id="staff-username"
                  required
                  disabled={Boolean(editingMember)}
                  value={form.username}
                  onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="staff-email" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Work Email *
                </label>
                <Input
                  id="staff-email"
                  type="email"
                  required
                  disabled={Boolean(editingMember)}
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="staff-fname" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  First Name
                </label>
                <Input
                  id="staff-fname"
                  value={form.first_name}
                  onChange={(e) => setForm((p) => ({ ...p, first_name: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="staff-lname" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Last Name
                </label>
                <Input
                  id="staff-lname"
                  value={form.last_name}
                  onChange={(e) => setForm((p) => ({ ...p, last_name: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="staff-phone" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Contact Phone
                </label>
                <Input
                  id="staff-phone"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="staff-role" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Assigned Role *
                </label>
                <select
                  id="staff-role"
                  value={form.role}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  disabled={loadingRolePerms || editingMember?.is_owner}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  {ROLE_OPTIONS.filter((r) => r.value !== "owner" || editingMember?.is_owner).map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="staff-scope" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Authorization Scope
                </label>
                <select
                  id="staff-scope"
                  value={form.scope_type}
                  onChange={(e) => setForm((p) => ({ ...p, scope_type: e.target.value }))}
                  disabled={editingMember?.is_owner}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  <option value="organization">Organization-wide</option>
                  <option value="branch">Assigned Branches Only</option>
                </select>
              </div>
              <div>
                <label htmlFor="staff-dept" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Department
                </label>
                <select
                  id="staff-dept"
                  value={form.departmentId}
                  onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  <option value="">No department assigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="staff-branch" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Primary Branch
                </label>
                <select
                  id="staff-branch"
                  value={form.branchId}
                  onChange={(e) => {
                    const bVal = e.target.value;
                    setForm((p) => ({
                      ...p,
                      branchId: bVal,
                      assigned_branch_ids: bVal ? Array.from(new Set([Number(bVal), ...p.assigned_branch_ids])) : p.assigned_branch_ids,
                    }));
                  }}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  <option value="">No branch assigned</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Composable Permission Groups */}
            <div className="space-y-2 rounded-xl border border-border bg-bgSecondary/20 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-textSecondary">
                Operational Permission Groups
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {TENANT_PERMISSION_GROUPS.map((g) => (
                  <label key={g.key} className="inline-flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.permission_groups.includes(g.key)}
                      onChange={() => toggleGroup(g.key)}
                      className="h-4 w-4 accent-primary"
                    />
                    {g.label}
                  </label>
                ))}
              </div>
            </div>

            {form.scope_type === "branch" && branches.length > 0 && (
              <div className="space-y-2 rounded-xl border border-border bg-bgSecondary/20 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Authorized Branches
                </p>
                <div className="flex flex-wrap gap-3">
                  {branches.map((b) => (
                    <label key={b.id} className="inline-flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.assigned_branch_ids.includes(b.id)}
                        onChange={() => toggleAssignedBranch(b.id)}
                        className="h-4 w-4 accent-primary"
                      />
                      {b.name}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {editingMember && (
              <label className="flex items-center gap-2.5 text-sm text-textPrimary cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                  className="h-4 w-4 accent-primary"
                />
                Account is active (uncheck to suspend sign-in)
              </label>
            )}

            {/* Granular Permission Overrides */}
            <div className="space-y-3 border-t border-border pt-5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-textPrimary flex items-center gap-2">
                  <Shield size={15} className="text-gold" />
                  Module Permission Overrides
                </h4>
                {loadingRolePerms && (
                  <span className="text-xs text-gold animate-pulse">Loading role defaults...</span>
                )}
              </div>

              <div className="overflow-x-auto border border-border rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-tableHeader">
                    <tr>
                      <th className="p-3 border-b border-border font-bold uppercase tracking-wider text-textSecondary">
                        Module
                      </th>
                      {PERM_COLUMNS.map((col) => (
                        <th key={col.key} className="p-3 border-b border-border text-center font-bold uppercase tracking-wider text-textSecondary">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {PERM_MODULES.map((mod) => {
                      const modPerms = form.granular_permissions[mod] || {};
                      return (
                        <tr key={mod} className="hover:bg-hover/40">
                          <td className="p-2.5 px-3 font-bold capitalize text-textPrimary">
                            {mod.replace(/_/g, " ")}
                          </td>
                          {PERM_COLUMNS.map((col) => (
                            <td key={col.key} className="p-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(modPerms[col.key])}
                                onChange={() => handleTogglePerm(mod, col.key)}
                                disabled={loadingRolePerms}
                                aria-label={`${mod} ${col.label}`}
                                className="h-4 w-4 accent-primary cursor-pointer"
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editingMember ? "Save Staff Changes" : "Provision Staff"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Staff Modal */}
      <Dialog open={Boolean(viewMember)} onOpenChange={() => setViewMember(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{viewMember?.username}</DialogTitle>
            <DialogDescription>{viewMember?.email}</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="text-textSecondary uppercase font-bold">Full Name</dt>
              <dd className="mt-1 text-textPrimary font-semibold">
                {[viewMember?.first_name, viewMember?.last_name].filter(Boolean).join(" ") || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-textSecondary uppercase font-bold">Role</dt>
              <dd className="mt-1 text-textPrimary font-semibold capitalize">
                {String(viewMember?.role || "").replace(/_/g, " ")}
              </dd>
            </div>
            <div>
              <dt className="text-textSecondary uppercase font-bold">Phone</dt>
              <dd className="mt-1 text-textPrimary">{viewMember?.phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-textSecondary uppercase font-bold">Status</dt>
              <dd className="mt-1">
                <Badge status={viewMember?.is_active && !viewMember?.is_suspended ? "success" : "danger"}>
                  {viewMember?.is_active && !viewMember?.is_suspended ? "Active" : "Inactive"}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-textSecondary uppercase font-bold">Department</dt>
              <dd className="mt-1 text-textPrimary">{viewMember?.departmentName || "—"}</dd>
            </div>
            <div>
              <dt className="text-textSecondary uppercase font-bold">Branch</dt>
              <dd className="mt-1 text-textPrimary">{viewMember?.branchName || "—"}</dd>
            </div>
          </dl>
          <DialogFooter>
            <Button type="button" onClick={() => setViewMember(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Status / Password Reset / Session Revoke Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "reset"
            ? `Reset Password for @${confirmAction?.member?.username}?`
            : confirmAction?.type === "revoke_sessions"
            ? `Revoke All Active Sessions for @${confirmAction?.member?.username}?`
            : confirmAction?.member?.is_active && !confirmAction?.member?.is_suspended
            ? `Suspend @${confirmAction?.member?.username}?`
            : `Reactivate @${confirmAction?.member?.username}?`
        }
        description={
          confirmAction?.type === "reset"
            ? "A new temporary password will be generated immediately and existing sessions revoked."
            : confirmAction?.type === "revoke_sessions"
            ? "All active access and refresh tokens for this user will be invalidated immediately."
            : confirmAction?.member?.is_active && !confirmAction?.member?.is_suspended
            ? "This user will be blocked from signing in until reactivated."
            : "This user will regain access to the workspace."
        }
        confirmLabel={
          confirmAction?.type === "reset"
            ? "Reset Password"
            : confirmAction?.type === "revoke_sessions"
            ? "Revoke Sessions"
            : "Confirm"
        }
        onConfirm={handleExecuteConfirmAction}
        onCancel={() => setConfirmAction(null)}
        danger={confirmAction?.type !== "status" || Boolean(confirmAction?.member?.is_active)}
      />

      {/* Pending / Recent Invitations Strip */}
      {invites.length > 0 && (
        <Card className="p-6 space-y-4" hoverEffect={false}>
          <h4 className="text-sm font-bold flex items-center gap-2 text-textPrimary">
            <Mail size={16} className="text-gold" />
            Workspace Email Invitations ({invites.length})
          </h4>
          <div className="divide-y divide-border rounded-xl border border-border">
            {invites.map((inv) => (
              <div key={inv.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-textPrimary">{inv.email}</p>
                  <p className="text-textSecondary">
                    Role: {inv.role} • Scope: {inv.scope_type} • Expires:{" "}
                    {inv.expires_at ? new Date(inv.expires_at).toLocaleDateString() : "—"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge status={inv.status === "accepted" ? "success" : inv.status === "pending" ? "warning" : "danger"}>
                    {inv.status}
                  </Badge>
                  {canEdit && (inv.status === "pending" || inv.status === "expired") && (
                    <>
                      {onResendInvite && (
                        <Button type="button" variant="outline" size="sm" onClick={() => onResendInvite(inv.id)}>
                          <RefreshCw size={12} /> Resend
                        </Button>
                      )}
                      {onRevokeInvite && inv.status === "pending" && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => onRevokeInvite(inv.id)}>
                          <Trash2 size={12} className="text-danger" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Email Invite Modal */}
      <Dialog open={inviteModalOpen} onOpenChange={setInviteModalOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail size={18} className="text-gold" />
              Invite Team Member by Email
            </DialogTitle>
            <DialogDescription>
              Send an expiring activation link so the user can configure their own password.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSendInviteSubmit} className="space-y-4">
            {inviteError && (
              <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger font-medium">
                {inviteError}
              </div>
            )}
            <div>
              <label htmlFor="inv-email" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                Work Email *
              </label>
              <Input
                id="inv-email"
                type="email"
                required
                value={inviteForm.email}
                onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-first" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                  First Name
                </label>
                <Input
                  id="inv-first"
                  value={inviteForm.first_name}
                  onChange={(e) => setInviteForm((p) => ({ ...p, first_name: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="inv-last" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                  Last Name
                </label>
                <Input
                  id="inv-last"
                  value={inviteForm.last_name}
                  onChange={(e) => setInviteForm((p) => ({ ...p, last_name: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-role" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                  Role *
                </label>
                <select
                  id="inv-role"
                  value={inviteForm.role}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    const nextScope =
                      nextRole === "branch_manager" || nextRole === "operations_manager"
                        ? "branch"
                        : "organization";
                    setInviteForm((p) => ({ ...p, role: nextRole, scope_type: nextScope }));
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  {ROLE_OPTIONS.filter((r) => r.value !== "owner").map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="inv-scope" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                  Scope Boundary
                </label>
                <select
                  id="inv-scope"
                  value={inviteForm.scope_type}
                  onChange={(e) => setInviteForm((p) => ({ ...p, scope_type: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  <option value="organization">Organization-wide</option>
                  <option value="branch">Assigned Branches Only</option>
                </select>
              </div>
            </div>
            <div className="space-y-2 rounded-xl border border-border bg-bgSecondary/20 p-3">
              <p className="text-[11px] font-bold uppercase text-textSecondary">Permission Groups</p>
              <div className="grid grid-cols-2 gap-2">
                {TENANT_PERMISSION_GROUPS.map((g) => (
                  <label key={g.key} className="inline-flex items-center gap-2 text-xs text-textPrimary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inviteForm.permission_groups.includes(g.key)}
                      onChange={() =>
                        setInviteForm((p) => ({
                          ...p,
                          permission_groups: p.permission_groups.includes(g.key)
                            ? p.permission_groups.filter((k) => k !== g.key)
                            : [...p.permission_groups, g.key],
                        }))
                      }
                      className="h-4 w-4 accent-primary"
                    />
                    {g.label}
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviteModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={inviting}>
                Send Invitation
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Safe Ownership Transfer Modal */}
      <Dialog open={transferModalOpen} onOpenChange={setTransferModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown size={18} className="text-gold" />
              Transfer Organization Ownership
            </DialogTitle>
            <DialogDescription>
              Promoting another active member to Owner demotes your account to Organization Admin and revokes current sessions.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTransferOwnershipSubmit} className="space-y-4">
            <div>
              <label htmlFor="transfer-target" className="mb-1.5 block text-xs font-bold uppercase text-textSecondary">
                New Organization Owner *
              </label>
              <select
                id="transfer-target"
                required
                value={transferTargetId}
                onChange={(e) => setTransferTargetId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
              >
                <option value="">Select active team member...</option>
                {enrichedStaff
                  .filter((m) => Number(m.id) !== Number(currentUserId) && m.is_active && !m.is_suspended)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.username} ({m.email})
                    </option>
                  ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTransferModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={transferring} disabled={!transferTargetId}>
                Confirm Transfer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
