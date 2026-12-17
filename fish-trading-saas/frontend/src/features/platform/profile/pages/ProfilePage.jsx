import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Briefcase,
  Building2,
  ChevronRight,
  Edit3,
  History,
  Bell,
  Settings,
  Shield,
  User,
  UserCog,
} from "lucide-react";
import Card from "@/components/ui/card";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import Skeleton from "@/components/ui/skeleton";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useAuthStore } from "@/store/authStore";
import { useToast } from "@/components/shared/toast-provider";
import {
  fetchMyAuditTimeline,
  fetchProfile,
  fetchSessions,
  revokeSession,
  updateProfile,
} from "@/services/profileService";
import ChangePasswordModal from "../components/ChangePasswordModal";
import TwoFactorModal from "../components/TwoFactorModal";
import ProfileOverviewTab from "../components/ProfileOverviewTab";
import PersonalInfoTab from "../components/PersonalInfoTab";
import SecuritySessionsTab from "../components/SecuritySessionsTab";
import NotificationsTab from "../components/NotificationsTab";
import WorkPreferencesTab from "../components/WorkPreferencesTab";
import ActivityHistoryTab from "../components/ActivityHistoryTab";
import PermissionsTab from "../components/PermissionsTab";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: User },
  { id: "personal", label: "Personal Info", icon: Briefcase },
  { id: "security", label: "Security & Sessions", icon: Shield },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "preferences", label: "Work Preferences", icon: Settings },
  { id: "history", label: "Activity History", icon: History },
  { id: "permissions", label: "My Permissions", icon: UserCog },
];

const DEFAULT_FORM = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  department: "",
  employee_id: "",
  timezone: "UTC",
  language: "en",
  theme: "dark",
  address: "",
  emergency_contact: "",
  work_preferences: {
    default_view: "dashboard",
    start_page: "/dashboard",
    date_format: "DD/MM/YYYY",
    currency_format: "INR",
    rows_per_page: 20,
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
};

function buildFormFromProfile(data = {}) {
  return {
    first_name: data.first_name || "",
    last_name: data.last_name || "",
    email: data.email || "",
    phone: data.phone || data.phone_number || "",
    department: data.department || "",
    employee_id: data.employee_id || "",
    timezone: data.timezone || "UTC",
    language: data.language || "en",
    theme: data.theme || "dark",
    address: data.address || "",
    emergency_contact: data.emergency_contact || "",
    work_preferences: {
      ...DEFAULT_FORM.work_preferences,
      ...(data.work_preferences || {}),
    },
    notification_settings: {
      ...DEFAULT_FORM.notification_settings,
      ...(data.notification_settings || {}),
    },
  };
}

export default function ProfilePage() {
  const { session, login, updateUser } = useAuthStore();
  const { push } = useToast();

  const [twoFactorModalOpen, setTwoFactorModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [pendingTab, setPendingTab] = useState(null);

  const [profile, setProfile] = useState({});
  const [sessions, setSessions] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [form, setForm] = useState(DEFAULT_FORM);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(DEFAULT_FORM));
  const [validationErrors, setValidationErrors] = useState({});

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        const data = await fetchProfile();
        if (cancelled) return;
        setProfile(data || {});
        const initialForm = buildFormFromProfile(data);
        setForm(initialForm);
        setSavedSnapshot(JSON.stringify(initialForm));

        const [sessRes, auditRes] = await Promise.allSettled([
          fetchSessions(),
          fetchMyAuditTimeline({ page: 1 }),
        ]);

        if (!cancelled && sessRes.status === "fulfilled" && Array.isArray(sessRes.value)) {
          setSessions(sessRes.value);
        }

        if (!cancelled && auditRes.status === "fulfilled") {
          const val = auditRes.value;
          if (Array.isArray(val?.results)) {
            setAuditLogs(val.results);
          } else if (Array.isArray(val)) {
            setAuditLogs(val);
          }
        }
      } catch (e) {
        if (!cancelled) {
          push({
            message: e?.response?.data?.error || e?.message || "Failed to load profile",
            variant: "error",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadData();
    return () => {
      cancelled = true;
    };
  }, [push]);

  const isDirty = useMemo(() => JSON.stringify(form) !== savedSnapshot, [form, savedSnapshot]);

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (validationErrors[field]) {
      setValidationErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleWorkPrefChange = (key, value) => {
    setForm((prev) => ({
      ...prev,
      work_preferences: { ...prev.work_preferences, [key]: value },
    }));
  };

  const handleNotificationToggle = (key, checked) => {
    setForm((prev) => ({
      ...prev,
      notification_settings: { ...prev.notification_settings, [key]: checked },
    }));
  };

  const validateProfileForm = () => {
    const errs = {};
    const emailTrimmed = String(form.email || "").trim();
    if (emailTrimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      errs.email = "Enter a valid email address.";
    }
    const phoneTrimmed = String(form.phone || "").trim();
    if (phoneTrimmed && !/^\d{10}$/.test(phoneTrimmed)) {
      errs.phone = "Phone number must be exactly 10 digits.";
    }
    setValidationErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!session) return;
    if (!validateProfileForm()) {
      push({ message: "Please fix the highlighted fields before saving.", variant: "error" });
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form };
      const updated = await updateProfile(payload);
      const updatedUser = updated.user || updated;
      setProfile((prev) => ({ ...(prev || {}), ...updatedUser }));
      const syncedForm = buildFormFromProfile({ ...profile, ...updatedUser, ...payload });
      setForm(syncedForm);
      setSavedSnapshot(JSON.stringify(syncedForm));
      if (updateUser) {
        updateUser(updatedUser);
      } else {
        login({ ...session, user: { ...session.user, ...updatedUser } });
      }
      push({ message: "Profile updated successfully.", variant: "success" });
    } catch (e) {
      push({
        message: e?.response?.data?.error || e?.message || "Error updating profile.",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetForm = () => {
    try {
      setForm(JSON.parse(savedSnapshot));
      setValidationErrors({});
    } catch {
      setForm(buildFormFromProfile(profile));
    }
  };

  const handleSelectTab = (nextTabId) => {
    if (nextTabId === activeTab) return;
    const isEditableTab =
      activeTab === "personal" || activeTab === "notifications" || activeTab === "preferences";
    if (isEditableTab && isDirty) {
      setPendingTab(nextTabId);
      return;
    }
    setActiveTab(nextTabId);
  };

  const handleConfirmAbandonChanges = () => {
    handleResetForm();
    const target = pendingTab;
    setPendingTab(null);
    if (target) setActiveTab(target);
  };

  const handleLogoutDevice = async (sessionId) => {
    try {
      await revokeSession(sessionId);
      setSessions((prev) =>
        sessionId === "all"
          ? prev.filter((s) => s.is_current)
          : prev.filter((s) => s.id !== sessionId)
      );
      push({
        message:
          sessionId === "all"
            ? "All other devices logged out successfully."
            : "Device logged out successfully.",
        variant: "success",
      });
    } catch (e) {
      push({
        message: e?.response?.data?.error || e?.message || "Failed to logout device.",
        variant: "error",
      });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-20" aria-busy="true" aria-label="Loading profile">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-32 w-full rounded-2xl" />
        <div className="flex flex-col lg:flex-row gap-6">
          <Skeleton className="h-72 w-full lg:w-64 rounded-2xl" />
          <div className="flex-1 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[...Array(4)].map((_, idx) => (
                <Skeleton key={idx} className="h-24 rounded-2xl" />
              ))}
            </div>
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const fullName =
    [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim() ||
    profile.username ||
    "Account User";
  const initials =
    [profile.first_name?.[0], profile.last_name?.[0]].filter(Boolean).join("").toUpperCase() ||
    profile.username?.[0]?.toUpperCase() ||
    "U";

  const statusLabel = profile.is_suspended
    ? "Suspended"
    : profile.is_active === false
    ? "Inactive"
    : "Active";
  const statusVariant = profile.is_suspended
    ? "danger"
    : profile.is_active === false
    ? "pending"
    : "success";

  return (
    <div className="space-y-6 pb-20 max-w-7xl mx-auto">
      {/* Page Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-textSecondary">
            <Link to="/dashboard" className="hover:text-textPrimary transition-colors">
              Dashboard
            </Link>
            <ChevronRight size={13} aria-hidden="true" />
            <span className="font-semibold text-textPrimary">My Profile</span>
          </nav>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-textPrimary">
            My Profile
          </h2>
          <p className="text-sm text-textSecondary">
            Manage your personal information, security and workspace preferences.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {activeTab !== "personal" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleSelectTab("personal")}
            >
              <Edit3 size={14} />
              Edit Profile
            </Button>
          )}
        </div>
      </div>

      {/* Identity Header Card */}
      <Card className="p-5 sm:p-6" hoverEffect={false}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4 text-center sm:text-left min-w-0">
            <div className="h-20 w-20 shrink-0 rounded-2xl bg-goldSoft border border-gold/30 flex items-center justify-center text-gold text-2xl font-extrabold uppercase overflow-hidden shadow-sm">
              {profile.photo_url ? (
                <img
                  src={profile.photo_url}
                  alt={fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h3 className="text-xl font-extrabold text-textPrimary truncate">{fullName}</h3>
                {profile.username && (
                  <span className="text-xs font-mono text-textSecondary">@{profile.username}</span>
                )}
              </div>

              <p className="text-sm text-textSecondary truncate">
                {profile.email || "No email address on file"}
              </p>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <Badge status="primary">{profile.role_display || profile.role || "Member"}</Badge>
                <Badge status={statusVariant}>{statusLabel}</Badge>
                {profile.company_name && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-border bg-bgSecondary text-xs font-semibold text-textPrimary">
                    <Building2 size={12} className="text-gold" />
                    {profile.company_name}
                  </span>
                )}
                {profile.department && (
                  <span className="px-2.5 py-0.5 rounded-md border border-border bg-surface text-xs font-medium text-textSecondary">
                    {profile.department}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Main Split Workspace: Navigation + Active Panel */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Mobile Horizontal Tabs */}
        <nav
          aria-label="Profile sections"
          className="w-full lg:hidden flex items-center gap-1.5 overflow-x-auto pb-2"
        >
          {NAV_ITEMS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  active
                    ? "bg-goldSoft text-gold border-gold/40 shadow-sm"
                    : "bg-surface text-textSecondary border-border hover:text-textPrimary hover:bg-hover"
                }`}
              >
                <tab.icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Sticky Navigation Rail */}
        <aside className="hidden lg:block w-64 shrink-0 lg:sticky lg:top-24">
          <nav
            aria-label="Profile navigation"
            className="rounded-2xl border border-border bg-card p-2 space-y-1 shadow-sm"
          >
            {NAV_ITEMS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer border-l-2 ${
                    active
                      ? "bg-goldSoft text-gold border-gold font-bold"
                      : "border-transparent text-textSecondary hover:bg-hover hover:text-textPrimary"
                  }`}
                >
                  <tab.icon size={16} className={active ? "text-gold" : "text-textSecondary"} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Tab Content */}
        <div className="w-full flex-1 min-w-0">
          {activeTab === "overview" && (
            <ProfileOverviewTab
              profile={profile}
              sessions={sessions}
              auditLogs={auditLogs}
              onSelectTab={handleSelectTab}
            />
          )}

          {activeTab === "personal" && (
            <PersonalInfoTab
              profile={profile}
              form={form}
              onChangeField={handleFieldChange}
              isDirty={isDirty}
              saving={saving}
              validationErrors={validationErrors}
              onSave={handleSave}
              onReset={handleResetForm}
            />
          )}

          {activeTab === "security" && (
            <SecuritySessionsTab
              profile={profile}
              sessions={sessions}
              auditLogs={auditLogs}
              onOpenPasswordModal={() => setPasswordModalOpen(true)}
              onOpenTwoFactorModal={() => setTwoFactorModalOpen(true)}
              onLogoutDevice={handleLogoutDevice}
            />
          )}

          {activeTab === "notifications" && (
            <NotificationsTab
              settings={form.notification_settings}
              onToggleSetting={handleNotificationToggle}
              isDirty={isDirty}
              saving={saving}
              onSave={handleSave}
              onReset={handleResetForm}
            />
          )}

          {activeTab === "preferences" && (
            <WorkPreferencesTab
              form={form}
              onChangeTopField={handleFieldChange}
              onChangeWorkPref={handleWorkPrefChange}
              isDirty={isDirty}
              saving={saving}
              onSave={handleSave}
              onReset={handleResetForm}
            />
          )}

          {activeTab === "history" && <ActivityHistoryTab initialLogs={auditLogs} />}

          {activeTab === "permissions" && <PermissionsTab profile={profile} />}
        </div>
      </div>

      {/* Security Dialogs */}
      <ChangePasswordModal
        open={passwordModalOpen}
        onOpenChange={setPasswordModalOpen}
        onSuccess={(msg) => push({ message: msg, variant: "success" })}
      />

      <TwoFactorModal
        open={twoFactorModalOpen}
        onOpenChange={setTwoFactorModalOpen}
        enabled={Boolean(profile.two_factor_enabled)}
        onStatusChange={(enabled) => {
          setProfile((prev) => ({ ...(prev || {}), two_factor_enabled: enabled }));
          if (updateUser) {
            updateUser({ two_factor_enabled: enabled });
          }
        }}
        onToast={(msg) => push({ message: msg, variant: "success" })}
      />

      <ConfirmDialog
        open={Boolean(pendingTab)}
        title="Discard Unsaved Changes?"
        description="You have unsaved edits in this section. Leaving now will discard those changes."
        confirmLabel="Discard & Switch"
        cancelLabel="Keep Editing"
        onConfirm={handleConfirmAbandonChanges}
        onCancel={() => setPendingTab(null)}
        danger
      />
    </div>
  );
}
