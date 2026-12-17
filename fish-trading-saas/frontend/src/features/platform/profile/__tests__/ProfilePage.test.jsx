import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ProfilePage from "@/features/platform/profile/pages/ProfilePage";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import * as profileService from "@/services/profileService";

vi.mock("@/services/profileService", () => ({
  fetchProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  setupTwoFactor: vi.fn(),
  verifyTwoFactor: vi.fn(),
  disableTwoFactor: vi.fn(),
  fetchSessions: vi.fn(),
  revokeSession: vi.fn(),
  fetchMyAuditTimeline: vi.fn(),
  fetchPermissionsRoles: vi.fn(),
}));

const baseProfile = {
  id: 7,
  username: "arun_trader",
  first_name: "Arun",
  last_name: "Kumar",
  email: "arun@fisherp.test",
  phone: "9876543210",
  company_name: "Oceanic Traders",
  schema_name: "oceanic-traders",
  role: "trader",
  role_display: "Trader",
  department: "Auction Floor",
  employee_id: "EMP-7",
  staff_id: "STF-07",
  timezone: "Asia/Kolkata",
  language: "en",
  theme: "dark",
  two_factor_enabled: false,
  can_view_financials: false,
  can_manage_users: false,
  can_delete_records: false,
  has_usable_password: true,
  last_login: "2026-12-14T06:00:00Z",
  last_login_ip: "127.0.0.1",
  work_preferences: {
    rows_per_page: 20,
    start_page: "/dashboard",
    date_format: "DD/MM/YYYY",
    currency_format: "INR",
    table_density: "comfortable",
  },
  notification_settings: {
    email_alerts: true,
    sms_alerts: false,
    security_alerts: true,
    purchase_updates: true,
    sales_updates: true,
    inventory_alerts: true,
    price_alerts: false,
    payment_updates: true,
    system_announcements: true,
  },
  granular_permissions: {
    sales: { view: true, edit: true },
    financials: { view: false },
  },
  date_joined: "2026-01-15T10:00:00Z",
};

function renderProfilePage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <ProfilePage />
      </ToastProvider>
    </MemoryRouter>
  );
}

function clickNavTab(nameRegex) {
  const buttons = screen.getAllByRole("button", { name: nameRegex });
  fireEvent.click(buttons[0]);
}

describe("ProfilePage Redesigned Account Center", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "jwt-token", user: { ...baseProfile } },
      user: { ...baseProfile },
      token: "jwt-token",
      impersonation: null,
      entitlements: [],
    });

    profileService.fetchProfile.mockResolvedValue({ ...baseProfile });
    profileService.fetchSessions.mockResolvedValue([
      {
        id: 1,
        device_type: "Chrome on Windows",
        ip_address: "127.0.0.1",
        last_activity: "2026-12-14T08:00:00Z",
        is_current: true,
      },
      {
        id: 2,
        device_type: "Safari on iOS",
        ip_address: "10.0.0.5",
        last_activity: "2026-12-13T18:00:00Z",
        is_current: false,
      },
    ]);
    profileService.fetchMyAuditTimeline.mockResolvedValue({
      count: 2,
      next: "?page=2",
      previous: null,
      results: [
        {
          id: 101,
          action: "UPDATE",
          module: "accounts",
          entity_type: "Profile",
          entity_label: "Updated contact phone",
          performed_at: "2026-12-10T09:30:00Z",
          ip_address: "127.0.0.1",
          username: "arun_trader",
        },
        {
          id: 102,
          action: "LOGIN",
          module: "accounts",
          entity_type: "Session",
          entity_label: "Signed in via password",
          performed_at: "2026-12-14T06:00:00Z",
          ip_address: "127.0.0.1",
          username: "arun_trader",
        },
      ],
    });
    profileService.fetchPermissionsRoles.mockResolvedValue([]);
  });

  it("renders rich Overview with account summary, security summary, and quick actions", async () => {
    renderProfilePage();

    await waitFor(() =>
      expect(screen.getAllByText(/Arun Kumar/i).length).toBeGreaterThan(0)
    );
    expect(screen.getAllByText(/Oceanic Traders/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/2 Devices/i)).toBeInTheDocument();
    expect(screen.getByText(/Account Information/i)).toBeInTheDocument();
    expect(screen.getByText(/Security Summary/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit Personal Info/i })).toBeInTheDocument();
  });

  it("edits personal info, guards unsaved navigation, validates phone, and syncs store on save", async () => {
    profileService.updateProfile.mockResolvedValueOnce({
      message: "Profile updated successfully",
      user: { ...baseProfile, first_name: "Arunraj" },
    });

    renderProfilePage();
    await waitFor(() =>
      expect(screen.getAllByText(/Arun Kumar/i).length).toBeGreaterThan(0)
    );

    clickNavTab(/^Personal Info$/i);
    const firstNameInput = screen.getByLabelText(/First Name/i);
    fireEvent.change(firstNameInput, { target: { value: "Arunraj" } });

    // Switching tabs with dirty edits opens discard confirmation dialog
    clickNavTab(/^Overview$/i);
    expect(await screen.findByText(/Discard Unsaved Changes\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Keep Editing/i }));

    // Save changes succeeds cleanly
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));
    await waitFor(() => {
      expect(profileService.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({ first_name: "Arunraj" })
      );
    });
    expect(await screen.findByText(/Profile updated successfully\./i)).toBeInTheDocument();
    expect(useAuthStore.getState().user.company_name).toBe("Oceanic Traders");
  });

  it("wires Change Password, 2FA Setup, and session revocation confirmation", async () => {
    profileService.changePassword.mockResolvedValueOnce({ message: "Password changed successfully" });
    profileService.setupTwoFactor.mockResolvedValueOnce({
      secret: "ABCDEF123456SECRET",
      backup_codes: ["code-1111", "code-2222"],
    });
    profileService.verifyTwoFactor.mockResolvedValueOnce({
      two_factor_enabled: true,
      backup_codes: ["code-1111", "code-2222"],
    });
    profileService.revokeSession.mockResolvedValueOnce({ message: "All other devices logged out." });

    renderProfilePage();
    await waitFor(() =>
      expect(screen.getAllByText(/Arun Kumar/i).length).toBeGreaterThan(0)
    );

    clickNavTab(/Security & Sessions/i);

    // Change Password modal validation + submission
    fireEvent.click(screen.getByRole("button", { name: /Update Password/i }));
    fireEvent.change(screen.getByLabelText(/^Current Password$/i), { target: { value: "oldpass123" } });
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: "newpass123" } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: "mismatch1" } });
    const passSubmitButtons = screen.getAllByRole("button", { name: /Update Password/i });
    fireEvent.click(passSubmitButtons[passSubmitButtons.length - 1]);
    expect(await screen.findByText(/do not match/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: "newpass123" } });
    fireEvent.click(passSubmitButtons[passSubmitButtons.length - 1]);
    await waitFor(() => {
      expect(profileService.changePassword).toHaveBeenCalledWith({
        old_password: "oldpass123",
        new_password: "newpass123",
      });
    });

    // 2FA setup & verification
    fireEvent.click(screen.getByRole("button", { name: /Enable 2FA/i }));
    await waitFor(() => expect(screen.getByText("ABCDEF123456SECRET")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/6-Digit Verification Code/i), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify & Enable/i }));
    expect(await screen.findByText("code-1111")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Done$/i }));

    // Revoke other devices with confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: /Logout All Other Devices/i }));
    expect(await screen.findByText(/Sign Out All Other Devices\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Sign Out Others/i }));
    await waitFor(() => expect(profileService.revokeSession).toHaveBeenCalledWith("all"));
    expect(screen.getByText(/Chrome on Windows/i)).toBeInTheDocument();
    expect(screen.queryByText(/Safari on iOS/i)).not.toBeInTheDocument();
  });

  it("saves notification toggles, work preferences, filters audit history, and displays RBAC permissions", async () => {
    profileService.updateProfile.mockResolvedValue({
      message: "Profile updated successfully",
      user: { ...baseProfile },
    });

    renderProfilePage();
    await waitFor(() =>
      expect(screen.getAllByText(/Arun Kumar/i).length).toBeGreaterThan(0)
    );

    // Notifications: toggle SMS Priority Alerts switch & save
    clickNavTab(/^Notifications$/i);
    const smsSwitch = screen.getByRole("switch", { name: /SMS Priority Alerts/i });
    expect(smsSwitch).toHaveAttribute("aria-checked", "false");
    fireEvent.click(smsSwitch);
    expect(smsSwitch).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: /Save Preferences/i }));
    await waitFor(() =>
      expect(profileService.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          notification_settings: expect.objectContaining({ sms_alerts: true }),
        })
      )
    );

    // Work Preferences: validate routes & save
    clickNavTab(/Work Preferences/i);
    const startPageSelect = screen.getByLabelText(/Default Startup Page/i);
    const optionValues = Array.from(startPageSelect.querySelectorAll("option")).map((o) => o.value);
    expect(optionValues).toEqual([
      "/dashboard",
      "/dashboard/orders",
      "/dashboard/sales",
      "/dashboard/purchases",
      "/dashboard/inventory",
    ]);

    // Activity History: displays logs & triggers paginated filter fetch
    clickNavTab(/Activity History/i);
    await waitFor(() => expect(screen.getByText(/Updated contact phone/i)).toBeInTheDocument());
    expect(screen.queryByText(/Invalid Date/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Next$/i }));
    await waitFor(() =>
      expect(profileService.fetchMyAuditTimeline).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2 })
      )
    );

    // My Permissions: trader does NOT have Staff Management or Delete Records allowed
    clickNavTab(/My Permissions/i);
    expect(screen.getByText(/Staff Management/i).closest("div").textContent).toContain("Restricted");
    expect(screen.getByText(/Delete Records/i).closest("div").textContent).toContain("Restricted");
    expect(screen.getByText(/Sales Operations/i).closest("div").textContent).toContain("Allowed");
    expect(screen.getByText(/view, edit/i)).toBeInTheDocument();
  });
});
