import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Banknote,
  Building2,
  ChevronRight,
  History,
  Lock,
  Mic,
  Network,
  Package,
  Shield,
  ShoppingBag,
  ShoppingCart,
  UserCog,
  Users,
} from "lucide-react";
import Card from "@/components/ui/card";
import Skeleton from "@/components/ui/skeleton";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useAuthStore } from "@/store/authStore";
import { useToast } from "@/components/shared/toast-provider";
import { usePermission } from "@/hooks/usePermission";
import {
  approveApprovalRecord,
  createApprovalWorkflow,
  createBranch,
  createDepartment,
  createOrganizationRole,
  createOrganizationStaff,
  createTenantUser,
  deleteApprovalWorkflow,
  deleteBranch,
  deleteDepartment,
  deleteOrganizationRole,
  deleteOrganizationRoleWithReassign,
  duplicateOrganizationRole,
  fetchApprovalRecords,
  fetchApprovalWorkflows,
  fetchAuditTrail,
  fetchBranches,
  fetchCompanyDetails,
  fetchDepartments,
  fetchOrganizationRoles,
  fetchOrganizationStaff,
  fetchPermissionRegistry,
  fetchTenantInvites,
  fetchTenantUsers,
  rejectApprovalRecord,
  resendTenantInvite,
  revokeTenantInvite,
  revokeTenantUserSessions,
  sendTenantInvite,
  toggleOrganizationRoleActive,
  transferOrganizationOwnership,
  unwrapResults,
  updateApprovalWorkflow,
  updateBranch,
  updateCompanyDetails,
  updateDepartment,
  updateOrganizationRole,
  updateOrganizationStaff,
  updateTenantUser,
} from "@/services/settingsService";
import WorkspaceProfileTab from "../components/WorkspaceProfileTab";
import StaffProfilesTab from "../components/StaffProfilesTab";
import DepartmentsTab from "../components/DepartmentsTab";
import BranchesTab from "../components/BranchesTab";
import CustomRolesTab from "../components/CustomRolesTab";
import ModulePoliciesTab from "../components/ModulePoliciesTab";
import ApprovalWorkflowsTab from "../components/ApprovalWorkflowsTab";
import AuditTrailTab from "../components/AuditTrailTab";

export default function SettingsPage() {
  const { user, logout } = useAuthStore();
  const { canManageCompanySettings, canManageStaff, isTenantAdmin, isOwner } = usePermission();
  const { push } = useToast();

  const [activeTab, setActiveTab] = useState("company");
  const [pendingTab, setPendingTab] = useState(null);
  const [sectionDirty, setSectionDirty] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [company, setCompany] = useState({});
  const [staff, setStaff] = useState([]);
  const [orgStaff, setOrgStaff] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [branches, setBranches] = useState([]);
  const [orgRoles, setOrgRoles] = useState([]);
  const [invites, setInvites] = useState([]);
  const [registry, setRegistry] = useState({ tenant_roles: [], tenant_permission_groups: [] });
  const [workflows, setWorkflows] = useState([]);
  const [approvalRecords, setApprovalRecords] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const canManageCompany = canManageCompanySettings();
  const canManageTeam = canManageStaff();
  const hasAnySettingsAccess = canManageCompany || canManageTeam;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        compRes,
        usersRes,
        orgStaffRes,
        deptRes,
        branchRes,
        rolesRes,
        invitesRes,
        registryRes,
        wfRes,
        recRes,
        auditRes,
      ] = await Promise.allSettled([
        fetchCompanyDetails(),
        canManageTeam ? fetchTenantUsers() : Promise.resolve([]),
        canManageTeam ? fetchOrganizationStaff() : Promise.resolve([]),
        fetchDepartments(),
        fetchBranches(),
        canManageTeam ? fetchOrganizationRoles() : Promise.resolve([]),
        canManageTeam ? fetchTenantInvites() : Promise.resolve({ results: [] }),
        canManageTeam ? fetchPermissionRegistry() : Promise.resolve({ tenant_roles: [], tenant_permission_groups: [] }),
        fetchApprovalWorkflows(),
        fetchApprovalRecords(),
        fetchAuditTrail({ page: 1 }),
      ]);

      if (compRes.status === "fulfilled" && compRes.value) {
        setCompany(compRes.value);
      }
      if (usersRes.status === "fulfilled") setStaff(unwrapResults(usersRes.value));
      if (orgStaffRes.status === "fulfilled") setOrgStaff(unwrapResults(orgStaffRes.value));
      if (deptRes.status === "fulfilled") setDepartments(unwrapResults(deptRes.value));
      if (branchRes.status === "fulfilled") setBranches(unwrapResults(branchRes.value));
      if (rolesRes.status === "fulfilled") setOrgRoles(unwrapResults(rolesRes.value));
      if (invitesRes.status === "fulfilled") setInvites(unwrapResults(invitesRes.value));
      if (registryRes.status === "fulfilled" && registryRes.value) setRegistry(registryRes.value);
      if (wfRes.status === "fulfilled") setWorkflows(unwrapResults(wfRes.value));
      if (recRes.status === "fulfilled") setApprovalRecords(unwrapResults(recRes.value));
      if (auditRes.status === "fulfilled") setAuditLogs(unwrapResults(auditRes.value));
    } catch {
      push({ message: "Failed to load workspace settings.", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [canManageTeam, push]);

  useEffect(() => {
    if (hasAnySettingsAccess) {
      loadData();
    } else {
      setLoading(false);
    }
  }, [hasAnySettingsAccess, loadData]);

  const navGroups = [
    {
      title: "General",
      items: [
        {
          id: "company",
          label: "Workspace Profile",
          desc: "Company identity, branding & regional settings",
          icon: Building2,
          visible: true,
        },
        {
          id: "staff",
          label: "Staff Profiles",
          desc: "Team accounts, branches & granular access",
          icon: Users,
          visible: canManageTeam,
        },
        {
          id: "departments",
          label: "Departments",
          desc: "Functional teams and staff count",
          icon: Network,
          visible: canManageTeam,
        },
        {
          id: "branches",
          label: "Branches",
          desc: "Harbor depots and business locations",
          icon: Building2,
          visible: canManageTeam,
        },
        {
          id: "roles",
          label: "Custom Roles",
          desc: "Reusable module permission templates",
          icon: UserCog,
          visible: canManageTeam,
        },
      ],
    },
    {
      title: "Module Policies",
      items: [
        { id: "sales", label: "Sales Rules", desc: "Billing approvals and credit terms", icon: ShoppingCart, visible: true },
        { id: "purchase", label: "Purchase Rules", desc: "Procurement approvals and supplier checks", icon: ShoppingBag, visible: true },
        { id: "inventory", label: "Inventory Rules", desc: "Stock thresholds and negative stock guards", icon: Package, visible: true },
        { id: "payment", label: "Financial Rules", desc: "Settlement references and thresholds", icon: Banknote, visible: true },
        { id: "voice", label: "Voice AI Rules", desc: "Voice commands and confirmation controls", icon: Mic, visible: true },
      ],
    },
    {
      title: "Security & Logs",
      items: [
        {
          id: "approval_rules",
          label: "Approval Workflows",
          desc: "Threshold rules and pending approval queue",
          icon: Shield,
          visible: true,
        },
        {
          id: "audit",
          label: "Audit Trail",
          desc: "Immutable workspace activity ledger",
          icon: History,
          visible: true,
        },
      ],
    },
  ].map((g) => ({ ...g, items: g.items.filter((i) => i.visible) }));

  const handleSelectTab = (nextId) => {
    if (nextId === activeTab) return;
    if (sectionDirty) {
      setPendingTab(nextId);
      return;
    }
    setActiveTab(nextId);
  };

  const handleConfirmDiscard = () => {
    const next = pendingTab;
    setPendingTab(null);
    setSectionDirty(false);
    setResetSignal((n) => n + 1);
    if (next) setActiveTab(next);
  };

  const extractErr = (err, fallback) =>
    err?.response?.data?.error || err?.response?.data?.detail || err?.message || fallback;

  // ---- Company & Policy Mutations ----
  const handleSaveCompany = async (payload, logoFile = null) => {
    try {
      const res = await updateCompanyDetails(payload, logoFile);
      if (res?.company) {
        setCompany((prev) => ({ ...prev, ...res.company }));
      } else {
        setCompany((prev) => ({ ...prev, ...payload }));
      }
      setSectionDirty(false);
      push({ message: "Workspace profile updated successfully.", variant: "success" });
    } catch (err) {
      push({ message: extractErr(err, "Failed to update workspace profile."), variant: "error" });
      throw err;
    }
  };

  const handleSavePolicy = async (moduleKey, policyValue) => {
    try {
      const nextSettings = {
        ...(company.settings || {}),
        [moduleKey]: policyValue,
      };
      const res = await updateCompanyDetails({ settings: nextSettings });
      if (res?.company) {
        setCompany((prev) => ({ ...prev, ...res.company }));
      } else {
        setCompany((prev) => ({ ...prev, settings: nextSettings }));
      }
      setSectionDirty(false);
      push({ message: `${moduleKey.charAt(0).toUpperCase() + moduleKey.slice(1)} policy saved.`, variant: "success" });
    } catch (err) {
      push({ message: extractErr(err, "Failed to save module policy."), variant: "error" });
      throw err;
    }
  };

  // ---- Staff Mutations ----
  const handleCreateStaff = async (payload) => {
    try {
      const res = await createTenantUser(payload);
      push({ message: "Staff member created successfully.", variant: "success" });
      await loadData();
      return res;
    } catch (err) {
      push({ message: extractErr(err, "Failed to create staff member."), variant: "error" });
      throw err;
    }
  };

  const handleUpdateStaff = async (payload) => {
    try {
      const res = await updateTenantUser(payload);
      push({ message: res?.message || "Staff member updated successfully.", variant: "success" });
      await loadData();
      return res;
    } catch (err) {
      push({ message: extractErr(err, "Failed to update staff member."), variant: "error" });
      throw err;
    }
  };

  const handleSyncOrgProfile = async ({ userId, existingProfileId, branch, department }) => {
    const body = { user_id: userId, branch: branch || null, department: department || null };
    if (existingProfileId) {
      await updateOrganizationStaff(existingProfileId, body);
    } else {
      await createOrganizationStaff(body);
    }
    const updatedOrgStaff = await fetchOrganizationStaff();
    setOrgStaff(unwrapResults(updatedOrgStaff));
  };

  // ---- Departments ----
  const handleCreateDept = async (payload) => {
    try {
      await createDepartment(payload);
      push({ message: "Department created.", variant: "success" });
      setDepartments(unwrapResults(await fetchDepartments()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to create department."), variant: "error" });
      throw err;
    }
  };

  const handleUpdateDept = async (id, payload) => {
    try {
      await updateDepartment(id, payload);
      push({ message: "Department updated.", variant: "success" });
      setDepartments(unwrapResults(await fetchDepartments()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to update department."), variant: "error" });
      throw err;
    }
  };

  const handleDeleteDept = async (id) => {
    try {
      await deleteDepartment(id);
      push({ message: "Department deleted.", variant: "success" });
      setDepartments(unwrapResults(await fetchDepartments()));
    } catch (err) {
      push({ message: extractErr(err, "Cannot delete department."), variant: "error" });
    }
  };

  // ---- Branches ----
  const handleCreateBranch = async (payload) => {
    try {
      await createBranch(payload);
      push({ message: "Branch created.", variant: "success" });
      setBranches(unwrapResults(await fetchBranches()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to create branch."), variant: "error" });
      throw err;
    }
  };

  const handleUpdateBranch = async (id, payload) => {
    try {
      await updateBranch(id, payload);
      push({ message: "Branch updated.", variant: "success" });
      setBranches(unwrapResults(await fetchBranches()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to update branch."), variant: "error" });
      throw err;
    }
  };

  const handleDeleteBranch = async (id) => {
    try {
      await deleteBranch(id);
      push({ message: "Branch deleted.", variant: "success" });
      setBranches(unwrapResults(await fetchBranches()));
    } catch (err) {
      push({ message: extractErr(err, "Cannot delete branch."), variant: "error" });
    }
  };

  // ---- Custom Roles ----
  const handleCreateRole = async (payload) => {
    try {
      await createOrganizationRole(payload);
      push({ message: "Custom role created.", variant: "success" });
      setOrgRoles(unwrapResults(await fetchOrganizationRoles()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to create role."), variant: "error" });
      throw err;
    }
  };

  const handleUpdateRole = async (id, payload) => {
    try {
      await updateOrganizationRole(id, payload);
      push({ message: "Custom role updated.", variant: "success" });
      setOrgRoles(unwrapResults(await fetchOrganizationRoles()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to update role."), variant: "error" });
      throw err;
    }
  };

  const handleDeleteRole = async (id, reassignToId = null) => {
    try {
      if (reassignToId) {
        await deleteOrganizationRoleWithReassign(id, reassignToId);
      } else {
        await deleteOrganizationRole(id);
      }
      push({ message: "Custom role deleted.", variant: "success" });
      await loadData();
    } catch (err) {
      push({ message: extractErr(err, "Cannot delete custom role."), variant: "error" });
    }
  };

  const handleDuplicateRole = async (id) => {
    try {
      await duplicateOrganizationRole(id);
      push({ message: "Custom role duplicated.", variant: "success" });
      setOrgRoles(unwrapResults(await fetchOrganizationRoles()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to duplicate role."), variant: "error" });
    }
  };

  const handleToggleRoleActive = async (id) => {
    try {
      await toggleOrganizationRoleActive(id);
      push({ message: "Custom role status updated.", variant: "success" });
      setOrgRoles(unwrapResults(await fetchOrganizationRoles()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to update role status."), variant: "error" });
    }
  };

  // ---- Invites, Sessions & Ownership Transfer ----
  const handleSendInvite = async (payload) => {
    try {
      const res = await sendTenantInvite(payload);
      push({ message: res?.message || "Invitation sent.", variant: "success" });
      setInvites(unwrapResults(await fetchTenantInvites()));
      return res;
    } catch (err) {
      push({ message: extractErr(err, "Failed to send invitation."), variant: "error" });
      throw err;
    }
  };

  const handleResendInvite = async (inviteId) => {
    try {
      const res = await resendTenantInvite(inviteId);
      push({ message: res?.message || "Invitation resent.", variant: "success" });
      setInvites(unwrapResults(await fetchTenantInvites()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to resend invitation."), variant: "error" });
    }
  };

  const handleRevokeInvite = async (inviteId) => {
    try {
      const res = await revokeTenantInvite(inviteId);
      push({ message: res?.message || "Invitation revoked.", variant: "success" });
      setInvites(unwrapResults(await fetchTenantInvites()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to revoke invitation."), variant: "error" });
    }
  };

  const handleRevokeSessions = async (userId) => {
    try {
      const res = await revokeTenantUserSessions(userId);
      push({ message: res?.message || "Active sessions revoked.", variant: "success" });
    } catch (err) {
      push({ message: extractErr(err, "Failed to revoke sessions."), variant: "error" });
    }
  };

  const handleTransferOwnership = async (targetUserId) => {
    try {
      const res = await transferOrganizationOwnership(targetUserId);
      push({ message: res?.message || "Ownership transferred.", variant: "success" });
      logout();
    } catch (err) {
      push({ message: extractErr(err, "Failed to transfer ownership."), variant: "error" });
      throw err;
    }
  };

  // ---- Approval Workflows & Records ----
  const handleCreateWorkflow = async (payload) => {
    try {
      await createApprovalWorkflow(payload);
      push({ message: "Approval workflow created.", variant: "success" });
      setWorkflows(unwrapResults(await fetchApprovalWorkflows()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to create workflow."), variant: "error" });
      throw err;
    }
  };

  const handleUpdateWorkflow = async (id, payload) => {
    try {
      await updateApprovalWorkflow(id, payload);
      push({ message: "Approval workflow updated.", variant: "success" });
      setWorkflows(unwrapResults(await fetchApprovalWorkflows()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to update workflow."), variant: "error" });
      throw err;
    }
  };

  const handleDeleteWorkflow = async (id) => {
    try {
      await deleteApprovalWorkflow(id);
      push({ message: "Approval workflow deleted.", variant: "success" });
      setWorkflows(unwrapResults(await fetchApprovalWorkflows()));
    } catch (err) {
      push({ message: extractErr(err, "Cannot delete workflow."), variant: "error" });
    }
  };

  const handleApproveRecord = async (id, comments) => {
    try {
      await approveApprovalRecord(id, comments);
      push({ message: "Approval request approved.", variant: "success" });
      setApprovalRecords(unwrapResults(await fetchApprovalRecords()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to approve request."), variant: "error" });
    }
  };

  const handleRejectRecord = async (id, comments) => {
    try {
      await rejectApprovalRecord(id, comments);
      push({ message: "Approval request rejected.", variant: "success" });
      setApprovalRecords(unwrapResults(await fetchApprovalRecords()));
    } catch (err) {
      push({ message: extractErr(err, "Failed to reject request."), variant: "error" });
    }
  };

  if (!hasAnySettingsAccess) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <Card className="p-8 text-center space-y-3" hoverEffect={false}>
          <div className="mx-auto h-12 w-12 rounded-2xl bg-danger/10 text-danger flex items-center justify-center">
            <Lock size={22} />
          </div>
          <h2 className="text-xl font-extrabold text-textPrimary">Administrator Access Required</h2>
          <p className="text-sm text-textSecondary">
            Tenant Settings are restricted to workspace administrators. Contact your Tenant Admin if you need organizational changes.
          </p>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-6 pb-16" aria-busy="true" aria-label="Loading workspace settings">
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="flex flex-col lg:flex-row gap-6">
          <Skeleton className="h-96 w-full lg:w-64 rounded-2xl" />
          <div className="flex-1 space-y-4">
            <Skeleton className="h-32 rounded-2xl" />
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-textSecondary">
            <Link to="/dashboard" className="hover:text-textPrimary transition-colors">
              App
            </Link>
            <ChevronRight size={13} aria-hidden="true" />
            <span className="font-semibold text-textPrimary">Tenant Settings</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-textPrimary tracking-tight">
            Workspace Settings
          </h1>
          <p className="text-sm text-textSecondary">
            Manage your organization, team access, operational policies and security.
          </p>
        </div>

        {sectionDirty && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-warning/30 bg-warning/10 text-warning text-xs font-bold self-start sm:self-auto">
            Unsaved changes in current section
          </span>
        )}
      </div>

      {/* Responsive Navigation + Main Workspace Area */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Mobile & Tablet Horizontal Scrollable Tabs */}
        <nav
          aria-label="Settings sections"
          className="w-full lg:hidden flex items-center gap-1.5 overflow-x-auto pb-2"
        >
          {navGroups.flatMap((g) => g.items).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? "bg-goldSoft text-gold border-gold/40 shadow-sm"
                    : "bg-surface text-textSecondary border-border hover:text-textPrimary hover:bg-hover"
                }`}
              >
                <item.icon size={14} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Sticky Navigation Rail */}
        <aside className="hidden lg:block w-64 shrink-0 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto">
          <nav
            aria-label="Settings navigation"
            className="rounded-2xl border border-border bg-card p-3 space-y-5 shadow-sm"
          >
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-textSecondary">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.desc}
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer border-l-2 ${
                        active
                          ? "bg-goldSoft text-gold border-gold font-bold"
                          : "border-transparent text-textSecondary hover:bg-hover hover:text-textPrimary"
                      }`}
                    >
                      <item.icon size={16} className={active ? "text-gold shrink-0" : "text-textSecondary shrink-0"} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Content */}
        <div className="w-full flex-1 min-w-0">
          {activeTab === "company" && (
            <WorkspaceProfileTab
              company={company}
              canEdit={canManageCompany}
              onSaveCompany={handleSaveCompany}
              onDirtyChange={setSectionDirty}
              resetSignal={resetSignal}
            />
          )}

          {activeTab === "staff" && canManageTeam && (
            <StaffProfilesTab
              staff={staff}
              orgStaff={orgStaff}
              departments={departments}
              branches={branches}
              invites={invites}
              currentUserId={user?.id}
              isOwner={isOwner()}
              canEdit={canManageTeam}
              onCreateStaff={handleCreateStaff}
              onUpdateStaff={handleUpdateStaff}
              onSyncOrgProfile={handleSyncOrgProfile}
              onSendInvite={handleSendInvite}
              onResendInvite={handleResendInvite}
              onRevokeInvite={handleRevokeInvite}
              onRevokeSessions={handleRevokeSessions}
              onTransferOwnership={handleTransferOwnership}
            />
          )}

          {activeTab === "departments" && canManageTeam && (
            <DepartmentsTab
              departments={departments}
              orgStaff={orgStaff}
              canEdit={canManageTeam}
              onCreate={handleCreateDept}
              onUpdate={handleUpdateDept}
              onDelete={handleDeleteDept}
            />
          )}

          {activeTab === "branches" && canManageTeam && (
            <BranchesTab
              branches={branches}
              orgStaff={orgStaff}
              canEdit={canManageTeam}
              onCreate={handleCreateBranch}
              onUpdate={handleUpdateBranch}
              onDelete={handleDeleteBranch}
            />
          )}

          {activeTab === "roles" && canManageTeam && (
            <CustomRolesTab
              roles={orgRoles}
              standardRoles={registry.tenant_roles || []}
              permissionGroups={registry.tenant_permission_groups || []}
              branches={branches}
              canEdit={canManageTeam}
              isTenantAdmin={isTenantAdmin()}
              onCreate={handleCreateRole}
              onUpdate={handleUpdateRole}
              onDuplicate={handleDuplicateRole}
              onToggleActive={handleToggleRoleActive}
              onDelete={handleDeleteRole}
              onOpenAudit={() => handleSelectTab("audit")}
            />
          )}

          {["sales", "purchase", "inventory", "payment", "voice"].includes(activeTab) && (
            <ModulePoliciesTab
              moduleKey={activeTab}
              companySettings={company.settings || {}}
              canEdit={canManageCompany}
              onSavePolicy={handleSavePolicy}
              onOpenWorkflows={() => handleSelectTab("approval_rules")}
              onDirtyChange={setSectionDirty}
            />
          )}

          {activeTab === "approval_rules" && (
            <ApprovalWorkflowsTab
              workflows={workflows}
              records={approvalRecords}
              canEdit={canManageCompany}
              onCreateWorkflow={handleCreateWorkflow}
              onUpdateWorkflow={handleUpdateWorkflow}
              onDeleteWorkflow={handleDeleteWorkflow}
              onApproveRecord={handleApproveRecord}
              onRejectRecord={handleRejectRecord}
            />
          )}

          {activeTab === "audit" && <AuditTrailTab initialLogs={auditLogs} staff={staff} />}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingTab)}
        title="Discard Unsaved Settings?"
        description="You have unsaved modifications in this section. Leaving now will discard your edits."
        confirmLabel="Discard & Switch"
        cancelLabel="Stay Here"
        onConfirm={handleConfirmDiscard}
        onCancel={() => setPendingTab(null)}
        danger
      />
    </div>
  );
}
