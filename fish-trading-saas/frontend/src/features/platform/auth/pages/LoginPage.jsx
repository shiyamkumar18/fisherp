import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Eye, EyeOff, Building2, Mail, Lock, ShieldCheck, AlertCircle } from "lucide-react";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import GoogleLoginButton from "@/features/platform/auth/components/GoogleLoginButton";
import AuthSplitShell from "@/features/platform/auth/components/AuthSplitShell";
import AuthField from "@/features/platform/auth/components/AuthField";
import { loginUser, verifyTwoFactorLogin } from "@/services/authService";
import { isPlatformStaffRole } from "@/features/platform/admin/config/platformRbac";
import { useAuthStore } from "@/store/authStore";
import { useToast } from "@/components/shared/toast-provider";
import harborFleetImg from "@/assets/images/harbor-fleet-catch.jpg";

const OAUTH_ERROR_MESSAGES = {
  cancelled: "Google sign-in was cancelled.",
  google_not_configured:
    "Google Sign-In is not configured on this server yet. Please sign in with your email and password.",
  invalid_state: "Your Google Sign-In session expired or could not be verified. Please try again.",
  invalid_id_token: "Google identity verification failed. Please try again.",
  email_not_verified: "Your Google email address must be verified before signing in.",
  invalid_authorization_code: "Google authorization expired. Please try again.",
  google_timeout: "Google Sign-In timed out. Please try again.",
  google_network_error: "Unable to reach Google right now. Please try again.",
  account_inactive: "Your user account is inactive. Please contact your administrator.",
  account_suspended: "Your user account has been suspended. Please contact your administrator.",
  account_locked: "Your account is temporarily locked. Please try again later.",
  company_inactive: "This company workspace is currently inactive. Please contact support.",
  subscription_expired: "Your workspace subscription has expired. Please renew to continue.",
  no_tenant_membership:
    "No FisherP workspace is linked to this Google account. Create a company workspace or ask your admin to invite you.",
};

const LOGIN_SNAPSHOT_METRICS = [
  { label: "Active Lots", value: "42 Batches" },
  { label: "Cold-Store Stock", value: "14,820 kg" },
  { label: "Settlement Rate", value: "98.4%" },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuthStore();
  const { push } = useToast();
  const submittingRef = useRef(false);

  const [form, setForm] = useState({ company_name: "", email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [twoFactorChallenge, setTwoFactorChallenge] = useState(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");

  useEffect(() => {
    const oauthErr = searchParams.get("oauth_error") || searchParams.get("error");
    if (oauthErr) {
      setError(
        OAUTH_ERROR_MESSAGES[oauthErr] ||
          "Google Sign-In could not be completed. Please try again or use your password."
      );
    }
  }, [searchParams]);

  const finishLogin = (session) => {
    const role = session.user?.role;
    const isPlatformStaff = Boolean(session.user?.is_platform_user || isPlatformStaffRole(role));

    login(session);
    push({ message: "Welcome back." });
    navigate(isPlatformStaff ? "/admin/dashboard" : "/dashboard");
  };

  const updateField = (key) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: "" }));
    }
    if (error) setError("");
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;

    setError("");
    const emailVal = (e.target.elements.email?.value ?? form.email).trim();
    const passwordVal = e.target.elements.password?.value ?? form.password;
    const companyVal = (e.target.elements.company_name?.value ?? form.company_name).trim();

    const nextFieldErrors = {};
    if (!emailVal) {
      nextFieldErrors.email = "Enter your email address or username.";
    }
    if (!passwordVal) {
      nextFieldErrors.password = "Enter your password.";
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError("Please fill in your sign-in credentials.");
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setLoading(true);
    try {
      const session = await loginUser({
        email: emailVal,
        password: passwordVal,
        company_name: companyVal,
      });
      if (session.requiresTwoFactor) {
        setTwoFactorChallenge(session.challengeToken);
        setTwoFactorCode("");
        return;
      }
      finishLogin(session);
    } catch (apiError) {
      const msg = apiError?.message || "Invalid credentials. Please check your details and try again.";
      setError(msg);
      push({ message: msg, variant: "error" });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const onVerifyTwoFactor = async (e) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;

    setError("");
    if (!/^\d{6}$/.test(twoFactorCode)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const session = await verifyTwoFactorLogin(twoFactorChallenge, twoFactorCode);
      setTwoFactorChallenge(null);
      finishLogin(session);
    } catch (apiError) {
      const msg = apiError?.message || "Invalid or expired verification code.";
      setError(msg);
      push({ message: msg, variant: "error" });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthSplitShell
      mode="login"
      showcaseEyebrow="Workspace Operations"
      showcaseTitle="Precision control from morning auction to daily ledger."
      showcaseDescription="Run your wholesale seafood desk with batch-level purchase costing, cold-storage tracking, and disciplined buyer settlements."
      imageSrc={harborFleetImg}
      imageAlt="Coastal fishing fleet moored at harbor dock before morning seafood wholesale auction"
      snapshotLabel="Harbor Trade Desk"
      snapshotMetrics={LOGIN_SNAPSHOT_METRICS}
      mobileEyebrow="Workspace Access"
      footerNote="Protected by multi-tenant isolation & encrypted JWT sessions"
      maxFormWidth="max-w-[440px]"
    >
      {/* Header */}
      <div className="mb-6">
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
          {twoFactorChallenge ? "Two-Factor Verification" : "Workspace Sign In"}
        </span>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-textPrimary">
          {twoFactorChallenge ? "Verify your identity" : "Welcome back"}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-textSecondary">
          {twoFactorChallenge
            ? "Two-factor authentication is enabled on this account. Enter the 6-digit code from your authenticator app."
            : "Sign in to manage your seafood trading operations, inventory and business finances."}
        </p>
      </div>

      {!twoFactorChallenge ? (
        <>
          <GoogleLoginButton
            companyName={form.company_name}
            disabled={loading}
            onError={(msg) => setError(msg)}
          />

          <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-textSecondary/80">
            <span className="h-px flex-1 bg-border" />
            or sign in with credentials
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      ) : null}

      {twoFactorChallenge ? (
        <form className="space-y-4" onSubmit={onVerifyTwoFactor} noValidate>
          <AuthField
            id="two_factor_code"
            label="Authenticator code"
            required
            icon={ShieldCheck}
            hint="Enter the 6-digit verification code from your authenticator app."
          >
            <Input
              id="two_factor_code"
              name="two_factor_code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              className="pl-10 tracking-[0.25em] font-semibold"
              value={twoFactorCode}
              onChange={(event) => {
                setTwoFactorCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                if (error) setError("");
              }}
            />
          </AuthField>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <Button type="submit" className="w-full" size="lg" loading={loading}>
            {loading ? "Verifying…" : "Verify and sign in"}
          </Button>

          <button
            type="button"
            onClick={() => {
              setTwoFactorChallenge(null);
              setTwoFactorCode("");
              setError("");
            }}
            className="w-full rounded-lg py-1.5 text-sm font-semibold text-gold transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
          >
            Back to sign in
          </button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={onSubmit} noValidate>
          <AuthField
            id="company_name"
            label="Company name"
            optional
            icon={Building2}
            hint="Leave blank unless you belong to multiple workspaces."
          >
            <Input
              id="company_name"
              name="company_name"
              className="pl-10"
              placeholder="e.g. Coromandel Marine Wholesale"
              autoComplete="organization"
              value={form.company_name}
              onChange={updateField("company_name")}
            />
          </AuthField>

          <AuthField
            id="email"
            label="Email or username"
            required
            icon={Mail}
            error={fieldErrors.email}
          >
            <Input
              id="email"
              name="email"
              type="text"
              className="pl-10"
              placeholder="you@company.com or username"
              autoComplete="username"
              aria-invalid={fieldErrors.email ? "true" : undefined}
              aria-describedby={fieldErrors.email ? "email-error" : undefined}
              value={form.email}
              onChange={updateField("email")}
            />
          </AuthField>

          <AuthField
            id="password"
            label="Password"
            required
            icon={Lock}
            error={fieldErrors.password}
            endAdornment={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-textSecondary/70 transition hover:bg-hover hover:text-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          >
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              className="pl-10 pr-11"
              placeholder="Enter your password"
              autoComplete="current-password"
              aria-invalid={fieldErrors.password ? "true" : undefined}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
              value={form.password}
              onChange={updateField("password")}
            />
          </AuthField>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <Button type="submit" className="w-full" size="lg" loading={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      )}

      <p className="mt-6 border-t border-border pt-5 text-center text-sm text-textSecondary">
        Don&apos;t have an account?{" "}
        <Link
          to="/register"
          className="font-semibold text-gold underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded"
        >
          Create your workspace.
        </Link>
      </p>
    </AuthSplitShell>
  );
}
