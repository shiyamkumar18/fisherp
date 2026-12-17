import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Building2, Lock, ShieldCheck, AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Loader from "@/components/ui/Loader";
import BrandMark from "@/components/shared/BrandMark";
import { isPlatformStaffRole } from "@/features/platform/admin/config/platformRbac";
import { useAuthStore } from "@/store/authStore";
import { useToast } from "@/components/shared/toast-provider";
import {
  exchangeGoogleOAuthCode,
  linkGoogleAccount,
  selectGoogleTenant,
  verifyTwoFactorLogin,
} from "@/services/authService";

const ERROR_COPY = {
  cancelled: "Google sign-in was cancelled before completion.",
  google_auth_denied: "Google denied the authentication request.",
  google_not_configured:
    "Google Sign-In is not configured on this server yet. Please sign in with email and password.",
  invalid_state: "Your sign-in session expired or failed CSRF validation. Please try again.",
  missing_authorization_code: "Google did not return an authorization code. Please try again.",
  invalid_authorization_code: "The Google authorization code expired or was invalid. Please try again.",
  invalid_id_token: "Could not verify your Google identity token. Please try again.",
  invalid_nonce: "Security nonce check failed. Please sign in again.",
  email_not_verified: "Your Google email address must be verified before accessing FisherP.",
  google_timeout: "Google authentication timed out. Please try again.",
  google_network_error: "Unable to connect to Google authentication servers. Please try again.",
  account_inactive: "Your user account is inactive. Please contact your company administrator.",
  account_suspended: "Your user account has been suspended. Please contact your administrator.",
  account_locked: "This account is temporarily locked. Please try again later.",
  company_inactive: "This company workspace is currently inactive. Please contact support.",
  subscription_expired: "Your company subscription has expired. Please renew to continue.",
  google_account_mismatch: "This FisherP account is already linked to a different Google profile.",
  platform_google_link_required:
    "Platform administrator accounts cannot auto-link via Google. Please sign in with your password.",
};

// Guard single-use oauth_code against React StrictMode double invocation.
const pendingExchanges = new Map();

export default function AuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const { push } = useToast();

  const [step, setStep] = useState("loading"); // loading | error | tenant | 2fa | link | no_tenant
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Challenge states
  const [tenantState, setTenantState] = useState({ token: "", tenants: [], selectedId: null });
  const [twoFactorState, setTwoFactorState] = useState({ token: "", code: "" });
  const [linkState, setLinkState] = useState({ token: "", email: "", password: "", message: "" });
  const [noTenantState, setNoTenantState] = useState({ email: "", firstName: "", lastName: "", message: "" });

  const completeSession = (session) => {
    const role = session.user?.role;
    const isPlatformStaff = Boolean(session.user?.is_platform_user || isPlatformStaffRole(role));

    login(session);
    push({ message: "Signed in with Google." });
    navigate(isPlatformStaff ? "/admin/dashboard" : "/dashboard", {
      replace: true,
    });
  };

  const applyOutcome = (outcome) => {
    if (outcome.authenticated) {
      completeSession(outcome.session);
      return;
    }
    if (outcome.requiresTenantSelection) {
      setTenantState({
        token: outcome.tenantSelectionToken,
        tenants: outcome.tenants,
        selectedId: outcome.tenants[0]?.id ?? null,
      });
      setStep("tenant");
      return;
    }
    if (outcome.requiresTwoFactor) {
      setTwoFactorState({ token: outcome.challengeToken, code: "" });
      setStep("2fa");
      return;
    }
    if (outcome.requiresAccountLink) {
      setLinkState({
        token: outcome.linkToken,
        email: outcome.email,
        password: "",
        message: outcome.message,
      });
      setStep("link");
      return;
    }
    if (outcome.noTenantMembership) {
      setNoTenantState({
        email: outcome.email,
        firstName: outcome.firstName,
        lastName: outcome.lastName,
        message: outcome.message,
      });
      setStep("no_tenant");
      return;
    }
    setError("Unable to complete Google Sign-In.");
    setStep("error");
  };

  useEffect(() => {
    const oauthError = params.get("error");
    if (oauthError) {
      setError(ERROR_COPY[oauthError] || "Google Sign-In failed. Please try again.");
      setStep("error");
      return;
    }

    const oauthCode = params.get("oauth_code");
    if (!oauthCode) {
      setError("Missing sign-in confirmation code. Please start Google Sign-In again.");
      setStep("error");
      return;
    }

    let active = true;
    let exchangePromise = pendingExchanges.get(oauthCode);
    if (!exchangePromise) {
      exchangePromise = exchangeGoogleOAuthCode(oauthCode);
      pendingExchanges.set(oauthCode, exchangePromise);
    }

    exchangePromise
      .then((outcome) => {
        if (!active) return;
        applyOutcome(outcome);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to verify your Google sign-in session.");
        setStep("error");
      });

    return () => {
      active = false;
    };
  }, [params]);

  const handleSelectTenant = async (e) => {
    e.preventDefault();
    if (!tenantState.selectedId) return;
    setError("");
    setSubmitting(true);
    try {
      const outcome = await selectGoogleTenant({
        tenantSelectionToken: tenantState.token,
        companyId: tenantState.selectedId,
      });
      applyOutcome(outcome);
    } catch (err) {
      setError(err?.message || "Unable to open selected company workspace.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyTwoFactor = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(twoFactorState.code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setSubmitting(true);
    try {
      const session = await verifyTwoFactorLogin(twoFactorState.token, twoFactorState.code);
      completeSession(session);
    } catch (err) {
      setError(err?.message || "Invalid or expired verification code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLinkAccount = async (e) => {
    e.preventDefault();
    setError("");
    if (!linkState.password) {
      setError("Enter your current account password to verify ownership.");
      return;
    }
    setSubmitting(true);
    try {
      const outcome = await linkGoogleAccount({
        linkToken: linkState.token,
        password: linkState.password,
      });
      applyOutcome(outcome);
    } catch (err) {
      setError(err?.message || "Could not verify password.");
    } finally {
      setSubmitting(false);
    }
  };

  const registerHref = noTenantState.email
    ? `/register?email=${encodeURIComponent(noTenantState.email)}&first_name=${encodeURIComponent(
        noTenantState.firstName
      )}&last_name=${encodeURIComponent(noTenantState.lastName)}`
    : "/register";

  return (
    <div className="min-h-screen flex flex-col bg-bg text-textPrimary">
      <header className="border-b border-border bg-headerBg/95 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-gold/75 to-transparent"
        />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <BrandMark to="/" subtitle="Seafood Trading Suite" />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card hoverEffect={false} className="w-full max-w-md p-7 sm:p-8 border-border shadow-md">
          {step === "loading" ? (
            <div className="py-8 text-center space-y-4">
              <Loader inline className="mx-auto h-8 w-8 text-gold" />
              <h1 className="font-display text-2xl font-semibold text-textPrimary">
                Completing Google Sign-In
              </h1>
              <p className="text-sm text-textSecondary">
                Verifying your identity and workspace access…
              </p>
            </div>
          ) : null}

          {step === "error" ? (
            <div className="space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-danger/30 bg-danger/10 text-danger">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-textPrimary">
                  Sign-In Could Not Be Completed
                </h1>
                <p role="alert" className="mt-2 text-sm leading-relaxed text-textSecondary">
                  {error}
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-2">
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-ctaText transition hover:bg-primaryHover"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Return to Sign In
                </Link>
              </div>
            </div>
          ) : null}

          {step === "tenant" ? (
            <form onSubmit={handleSelectTenant} className="space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/30 bg-goldSoft text-gold">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-textPrimary">
                  Select Company Workspace
                </h1>
                <p className="mt-1.5 text-sm text-textSecondary">
                  Your account belongs to multiple trading companies. Choose which workspace to enter.
                </p>
              </div>
              <div className="space-y-2.5">
                {tenantState.tenants.map((tenant) => {
                  const selected = tenantState.selectedId === tenant.id;
                  return (
                    <button
                      key={tenant.id}
                      type="button"
                      onClick={() => setTenantState((prev) => ({ ...prev, selectedId: tenant.id }))}
                      className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                        selected
                          ? "border-gold bg-goldSoft text-textPrimary"
                          : "border-border bg-surface text-textPrimary hover:border-gold/50"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold">{tenant.name}</p>
                        <p className="text-xs text-textSecondary">{tenant.slug}</p>
                      </div>
                      {selected ? <CheckCircle2 className="h-4 w-4 text-gold shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>
              {error ? (
                <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
                  {error}
                </div>
              ) : null}
              <Button className="w-full" size="lg" loading={submitting}>
                Continue to Workspace
              </Button>
            </form>
          ) : null}

          {step === "2fa" ? (
            <form onSubmit={handleVerifyTwoFactor} className="space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/30 bg-goldSoft text-gold">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-textPrimary">
                  Two-Factor Verification
                </h1>
                <p className="mt-1.5 text-sm text-textSecondary">
                  Enter the 6-digit code from your authenticator app to complete Google Sign-In.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-textSecondary" htmlFor="google_2fa_code">
                  Authenticator Code
                </label>
                <Input
                  id="google_2fa_code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={twoFactorState.code}
                  onChange={(e) =>
                    setTwoFactorState((prev) => ({
                      ...prev,
                      code: e.target.value.replace(/\D/g, "").slice(0, 6),
                    }))
                  }
                />
              </div>
              {error ? (
                <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
                  {error}
                </div>
              ) : null}
              <Button className="w-full" size="lg" loading={submitting}>
                Verify and Sign In
              </Button>
              <Link
                to="/login"
                className="block text-center text-sm font-semibold text-textSecondary hover:text-textPrimary"
              >
                Cancel and return to sign in
              </Link>
            </form>
          ) : null}

          {step === "link" ? (
            <form onSubmit={handleLinkAccount} className="space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/30 bg-goldSoft text-gold">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-textPrimary">
                  Confirm Account Ownership
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-textSecondary">
                  {linkState.message}
                </p>
                <p className="mt-2 text-xs font-semibold text-gold">{linkState.email}</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-textSecondary" htmlFor="link_password">
                  Current FisherP Password
                </label>
                <Input
                  id="link_password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={linkState.password}
                  onChange={(e) => setLinkState((prev) => ({ ...prev, password: e.target.value }))}
                />
              </div>
              {error ? (
                <div role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
                  {error}
                </div>
              ) : null}
              <Button className="w-full" size="lg" loading={submitting}>
                Verify &amp; Link Google Account
              </Button>
              <Link
                to="/login"
                className="block text-center text-sm font-semibold text-textSecondary hover:text-textPrimary"
              >
                Back to standard login
              </Link>
            </form>
          ) : null}

          {step === "no_tenant" ? (
            <div className="space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/30 bg-goldSoft text-gold">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-textPrimary">
                  No Workspace Linked Yet
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-textSecondary">
                  {noTenantState.message}
                </p>
                {noTenantState.email ? (
                  <p className="mt-2 text-xs font-semibold text-gold">
                    Verified Google email: {noTenantState.email}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-2.5 pt-1">
                <Link
                  to={registerHref}
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-ctaText transition hover:bg-primaryHover"
                >
                  Create Company Workspace
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-textPrimary transition hover:border-gold/60 hover:bg-hover"
                >
                  Back to Sign In
                </Link>
              </div>
            </div>
          ) : null}
        </Card>
      </main>
    </div>
  );
}
