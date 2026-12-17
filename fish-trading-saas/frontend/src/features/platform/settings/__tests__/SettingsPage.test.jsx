import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SettingsPage from "@/features/platform/settings/pages/SettingsPage";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import * as settingsService from "@/services/settingsService";

vi.mock("@/services/settingsService", () => ({
  fetchCompanyDetails: vi.fn(),
  updateCompanyDetails: vi.fn(),
  fetchTenantUsers: vi.fn(),
  createTenantUser: vi.fn(),
  updateTenantUser: vi.fn(),
  fetchOrganizationStaff: vi.fn(),
  createOrganizationStaff: vi.fn(),
  updateOrganizationStaff: vi.fn(),
  fetchDepartments: vi.fn(),
  createDepartment: vi.fn(),
  updateDepartment: vi.fn(),
  deleteDepartment: vi.fn(),
  fetchBranches: vi.fn(),
  createBranch: vi.fn(),
  updateBranch: vi.fn(),
  deleteBranch: vi.fn(),
  fetchOrganizationRoles: vi.fn(),
  createOrganizationRole: vi.fn(),
  updateOrganizationRole: vi.fn(),
  deleteOrganizationRole: vi.fn(),
  duplicateOrganizationRole: vi.fn(),
  toggleOrganizationRoleActive: vi.fn(),
  deleteOrganizationRoleWithReassign: vi.fn(),
  fetchPermissionRoleDefaults: vi.fn(),
  fetchPermissionRegistry: vi.fn(),
  fetchTenantInvites: vi.fn(),
  sendTenantInvite: vi.fn(),
  resendTenantInvite: vi.fn(),
  revokeTenantInvite: vi.fn(),
  acceptTenantInvite: vi.fn(),
  transferOrganizationOwnership: vi.fn(),
  revokeTenantUserSessions: vi.fn(),
  fetchApprovalWorkflows: vi.fn(),
  createApprovalWorkflow: vi.fn(),
  updateApprovalWorkflow: vi.fn(),
  deleteApprovalWorkflow: vi.fn(),
  fetchApprovalRecords: vi.fn(),
  approveApprovalRecord: vi.fn(),
  rejectApprovalRecord: vi.fn(),
  fetchAuditTrail: vi.fn(),
  unwrapResults: (d) => (Array.isArray(d) ? d : Array.isArray(d?.results) ? d.results : []),
}));

const mockCompany = {
  id: 1,
  name: "Coastal Marine Traders",
  slug: "coastal-marine",
  email: "ops@coastalmarine.test",
  phone: "9876543210",
  gst: "33ABCDE1234F1Z5",
  business_registration_number: "CIN-1234",
  website: "https://coastalmarine.test",
  address: "Harbor Pier 4",
  city: "Chennai",
  state: "Tamil Nadu",
  country: "India",
  postal_code: "600013",
  is_active: true,
  is_verified: true,
  owner_name: "Shiyam Kumar",
  settings: {
    regional: { timezone: "Asia/Kolkata", currency: "INR", date_format: "DD/MM/YYYY", language: "en" },
    sales: { require_approval: false, default_credit_days: 7, max_discount_pct: 15 },
    voice: { enabled: true, tamil_support: true, strict_confirmation: true },
  },
};

function renderSettings() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <SettingsPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

function clickSettingsTab(regex) {
  const buttons = screen.getAllByRole("button", { name: regex });
  fireEvent.click(buttons[0]);
}

describe("SettingsPage Enterprise Workspace Administration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "jwt-token" },
      user: { id: 1, username: "admin_user", role: "tenant_admin" },
      token: "jwt-token",
      impersonation: null,
      entitlements: [],
    });

    settingsService.fetchCompanyDetails.mockResolvedValue({ ...mockCompany });
    settingsService.fetchTenantUsers.mockResolvedValue([
      {
        id: 1,
        username: "admin_user",
        first_name: "Shiyam",
        last_name: "Kumar",
        email: "admin@test.com",
        role: "tenant_admin",
        is_active: true,
        is_suspended: false,
      },
      {
        id: 2,
        username: "kiran_trader",
        first_name: "Kiran",
        last_name: "Raj",
        email: "kiran@test.com",
        role: "trader",
        is_active: true,
        is_suspended: false,
      },
    ]);
    settingsService.fetchDepartments.mockResolvedValue([
      { id: 10, name: "Auction Floor", description: "Morning auction desk", is_active: true, staff_count: 1 },
    ]);
    settingsService.fetchBranches.mockResolvedValue([
      { id: 20, name: "Kasimedu Wharf", code: "KSM-1", address: "Bay 2", contact_phone: "9988776655", is_active: true, staff_count: 1 },
    ]);
    settingsService.fetchOrganizationStaff.mockResolvedValue([
      {
        id: 5,
        user: { id: 2, username: "kiran_trader" },
        branch: 20,
        branch_detail: { id: 20, name: "Kasimedu Wharf" },
        department: 10,
        department_detail: { id: 10, name: "Auction Floor" },
        status: "active",
      },
    ]);
    settingsService.fetchOrganizationRoles.mockResolvedValue([
      {
        id: 30,
        name: "Senior Trader",
        description: "Sales and buyer credit lead",
        base_role_mapping: "trader",
        permissions: { sales: { view: true, create: true, edit: true } },
        is_active: true,
        staff_count: 1,
      },
    ]);
    settingsService.fetchPermissionRoleDefaults.mockResolvedValue({
      permissions: { sales: { view: true, create: true } },
    });
    settingsService.fetchPermissionRegistry.mockResolvedValue({
      tenant_roles: {
        owner: { label: "Owner" },
        organization_admin: { label: "Organization Admin" },
        finance_manager: { label: "Finance Manager" },
        accountant: { label: "Accountant" },
        operations_manager: { label: "Operations Manager" },
        branch_manager: { label: "Branch Manager" },
        staff: { label: "Staff" },
        viewer: { label: "Viewer" },
      },
      tenant_permission_groups: {
        purchase_management: { label: "Purchase Management" },
        inventory_management: { label: "Inventory Management" },
        auction_management: { label: "Auction Management" },
        trading_and_sales: { label: "Trading & Sales" },
        store_operations: { label: "Store Operations" },
        supervision: { label: "Supervision" },
      },
    });
    settingsService.fetchTenantInvites.mockResolvedValue({ results: [] });
    settingsService.fetchApprovalWorkflows.mockResolvedValue([
      { id: 40, module: "purchase", action: "create", threshold_amount: 50000, required_roles: ["tenant_admin"], is_active: true },
    ]);
    settingsService.fetchApprovalRecords.mockResolvedValue([
      { id: 50, workflow: 40, requester_name: "kiran_trader", content_type: "business.PurchaseBatch", object_id: "PO-88", status: "pending" },
    ]);
    settingsService.fetchAuditTrail.mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 99,
          action: "UPDATE",
          module: "settings",
          entity_type: "Company",
          entity_label: "Updated sales threshold",
          performed_at: "2026-12-14T10:15:00Z",
          username: "admin_user",
          ip_address: "127.0.0.1",
        },
      ],
    });
  });

  it("blocks unauthorized non-admin roles from accessing tenant settings", async () => {
    useAuthStore.setState({
      session: { access: "jwt-token" },
      user: { id: 2, username: "kiran_trader", role: "trader" },
      token: "jwt-token",
      impersonation: null,
      entitlements: [],
    });

    renderSettings();
    expect(await screen.findByText(/Administrator Access Required/i)).toBeInTheDocument();
    expect(settingsService.fetchCompanyDetails).not.toHaveBeenCalled();
  });

  it("renders Workspace Profile without global save button and saves contextual changes", async () => {
    settingsService.updateCompanyDetails.mockResolvedValueOnce({
      company: { ...mockCompany, city: "Kochi" },
    });

    renderSettings();
    await waitFor(() => expect(screen.getByLabelText(/^City$/i)).toHaveValue("Chennai"));
    expect(screen.queryByRole("button", { name: /Save Global Settings/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: "Kochi" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Workspace Profile/i }));

    await waitFor(() =>
      expect(settingsService.updateCompanyDetails).toHaveBeenCalledWith(
        expect.objectContaining({ city: "Kochi" }),
        null
      )
    );
    expect(await screen.findByText(/Workspace profile updated successfully\./i)).toBeInTheDocument();
  });

  it("renders live Staff directory metrics, filtering, provisioning, and org tabs without Coming Soon", async () => {
    settingsService.createTenantUser.mockResolvedValueOnce({
      message: "User created successfully",
      user: { id: 9, username: "new_store", email: "store@test.com", role: "store" },
      temp_password: "TempPass99",
    });

    renderSettings();
    await waitFor(() => expect(screen.getByLabelText(/^City$/i)).toHaveValue("Chennai"));

    // Staff Profiles
    clickSettingsTab(/Staff Profiles/i);
    await waitFor(() => expect(screen.getByText(/Team Members & Access/i)).toBeInTheDocument());
    expect(screen.getAllByText(/Kasimedu Wharf/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Add Staff/i }));
    fireEvent.change(await screen.findByLabelText(/Username \*/i), { target: { value: "new_store" } });
    fireEvent.change(screen.getByLabelText(/Work Email \*/i), { target: { value: "store@test.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Provision Staff/i }));

    await waitFor(() =>
      expect(settingsService.createTenantUser).toHaveBeenCalledWith(
        expect.objectContaining({ username: "new_store", email: "store@test.com" })
      )
    );
    expect(await screen.findByText("TempPass99")).toBeInTheDocument();

    // Departments, Branches, Custom Roles should be real interactive views (never Coming Soon)
    clickSettingsTab(/^Departments$/i);
    await waitFor(() => expect(screen.getAllByText("Auction Floor").length).toBeGreaterThan(0));
    expect(screen.queryByText(/Coming Soon/i)).not.toBeInTheDocument();

    clickSettingsTab(/^Branches$/i);
    await waitFor(() => expect(screen.getAllByText("Kasimedu Wharf").length).toBeGreaterThan(0));

    clickSettingsTab(/^Custom Roles$/i);
    await waitFor(() => expect(screen.getAllByText("Senior Trader").length).toBeGreaterThan(0));
  });

  it("supports email invitations and ownership transfer for canonical owner", async () => {
    useAuthStore.setState({
      session: { access: "jwt-token" },
      user: { id: 1, username: "admin_user", role: "owner" },
      token: "jwt-token",
      impersonation: null,
      entitlements: [],
    });
    settingsService.sendTenantInvite.mockResolvedValueOnce({
      message: "Invitation sent to branch@test.com.",
      invite_id: 77,
    });
    settingsService.transferOrganizationOwnership.mockResolvedValueOnce({
      message: "Ownership transferred.",
    });

    renderSettings();
    await waitFor(() => expect(screen.getByLabelText(/^City$/i)).toHaveValue("Chennai"));

    clickSettingsTab(/Staff Profiles/i);
    await waitFor(() => expect(screen.getByText(/Team Members & Access/i)).toBeInTheDocument());

    // Email invite flow
    fireEvent.click(screen.getByRole("button", { name: /Invite Staff/i }));
    fireEvent.change(await screen.findByLabelText(/Work Email \*/i), {
      target: { value: "branch@test.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send Invitation/i }));
    await waitFor(() =>
      expect(settingsService.sendTenantInvite).toHaveBeenCalledWith(
        expect.objectContaining({ email: "branch@test.com" })
      )
    );

    // Transfer ownership button visible to owner
    expect(screen.getByRole("button", { name: /Transfer Ownership/i })).toBeInTheDocument();
  });

  it("saves Module Policies contextually, manages Approval Workflows, and displays Audit Trail", async () => {
    settingsService.updateCompanyDetails.mockResolvedValueOnce({
      company: {
        ...mockCompany,
        settings: { ...mockCompany.settings, sales: { require_approval: true, default_credit_days: 7, max_discount_pct: 15 } },
      },
    });
    settingsService.approveApprovalRecord.mockResolvedValueOnce({ status: "approved" });

    renderSettings();
    await waitFor(() => expect(screen.getByLabelText(/^City$/i)).toHaveValue("Chennai"));

    // Sales Policy contextual save
    clickSettingsTab(/Sales Rules/i);
    const salesSwitch = screen.getByRole("switch", { name: /Require Manager Approval for sales/i });
    fireEvent.click(salesSwitch);
    fireEvent.click(screen.getByRole("button", { name: /Save Policy/i }));
    await waitFor(() =>
      expect(settingsService.updateCompanyDetails).toHaveBeenCalledWith(
        expect.objectContaining({
          settings: expect.objectContaining({
            sales: expect.objectContaining({ require_approval: true }),
          }),
        })
      )
    );

    // Approval Workflows & Queue
    clickSettingsTab(/Approval Workflows/i);
    expect(await screen.findByText(/PO-88/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Approve$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm Approval/i }));
    await waitFor(() => expect(settingsService.approveApprovalRecord).toHaveBeenCalledWith(50, ""));

    // Audit Trail
    clickSettingsTab(/Audit Trail/i);
    await waitFor(() =>
      expect(screen.getAllByText(/Updated sales threshold/i).length).toBeGreaterThan(0)
    );
    expect(screen.queryByText(/Invalid Date/i)).not.toBeInTheDocument();
  });
});
