import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Building2,
  Mail,
  Lock,
  User,
  Phone,
  CheckCircle2,
  AlertCircle,
  Check,
  ArrowRight,
} from "lucide-react";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import AuthSplitShell from "@/features/platform/auth/components/AuthSplitShell";
import AuthField from "@/features/platform/auth/components/AuthField";
import LegalPolicyModal from "@/features/platform/auth/components/LegalPolicyModal";
import { useToast } from "@/components/shared/toast-provider";
import { apiClient } from "@/services/apiClient";
import coldChainImg from "@/assets/images/cold-chain-facility.jpg";

const strengthColors = ["bg-border", "bg-danger", "bg-warning", "bg-gold", "bg-success"];
const strengthLabels = ["", "Weak", "Fair", "Good", "Strong"];

const REGISTER_SNAPSHOT_METRICS = [
  { label: "Onboarding Time", value: "< 2 Mins" },
  { label: "Tenant Isolation", value: "Dedicated" },
  { label: "Starter Trial", value: "14 Days" },
];

function getPasswordChecks(value) {
  return [
    { key: "length", label: "At least 8 characters", met: value.length >= 8 },
    {
      key: "case",
      label: "Upper & lowercase letters",
      met: /[a-z]/.test(value) && /[A-Z]/.test(value),
    },
    { key: "number", label: "At least one number", met: /[0-9]/.test(value) },
    { key: "symbol", label: "Special character", met: /[^a-zA-Z0-9]/.test(value) },
  ];
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { push } = useToast();
  const submittingRef = useRef(false);
  const redirectTimerRef = useRef(null);

  const prefilledFromGoogle = Boolean(searchParams.get("email"));

  const [form, setForm] = useState({
    first_name: searchParams.get("first_name") || "",
    last_name: searchParams.get("last_name") || "",
    company_name: "",
    email: searchParams.get("email") || "",
    phone: "",
    password: "",
    password_confirm: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submittedWorkspace, setSubmittedWorkspace] = useState(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [activePolicy, setActivePolicy] = useState(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const setField = (key) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      const next = { ...prev, [key]: "" };
      if (key === "password" && prev.password_confirm) {
        next.password_confirm = "";
      }
      return next;
    });
    if (error) setError("");
  };

  const validate = () => {
    const errs = {};
    const phoneDigits = form.phone.replace(/\D/g, "");

    if (!form.first_name.trim()) {
      errs.first_name = "First name is required.";
    }
    if (!form.email.trim()) {
      errs.email = "Work email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = "Enter a valid work email address.";
    }
    if (!form.company_name.trim()) {
      errs.company_name = "Company name is required.";
    } else if (form.company_name.trim().length < 2) {
      errs.company_name = "Company name must be at least 2 characters.";
    }
    if (!form.phone.trim()) {
      errs.phone = "Phone number is required.";
    } else if (!/^[+\d\s-]+$/.test(form.phone.trim()) || phoneDigits.length < 7) {
      errs.phone = "Enter a valid phone number (at least 7 digits).";
    }
    if (!form.password) {
      errs.password = "Password is required.";
    } else if (form.password.length < 8) {
      errs.password = "Password must be at least 8 characters.";
    }
    if (!form.password_confirm) {
      errs.password_confirm = "Please confirm your password.";
    } else if (form.password !== form.password_confirm) {
      errs.password_confirm = "Passwords do not match.";
    }
    if (!agreed) {
      errs.terms = "Accept the Terms of Service and Privacy Policy to continue.";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || loading || submittedWorkspace) return;

    setError("");
    if (!validate()) return;

    submittingRef.current = true;
    setLoading(true);
    try {
      const payload = {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        company_name: form.company_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        password_confirm: form.password_confirm,
      };
      await apiClient.post("/register/", payload);
      setSubmittedWorkspace({
        companyName: payload.company_name,
        email: payload.email,
      });
      push({ message: "Workspace created! Redirecting to sign in…" });
      redirectTimerRef.current = setTimeout(() => {
        navigate("/login");
      }, 2000);
    } catch (err) {
      const backendErrors = err?.errors || err?.response?.data?.errors;
      const nextFieldErrors =
        backendErrors && typeof backendErrors === "object"
          ? Object.fromEntries(
              Object.entries(backendErrors)
                .filter(([field]) => field in form)
                .map(([field, value]) => [
                  field,
                  Array.isArray(value) ? value.join(" ") : String(value),
                ])
            )
          : {};
      const fieldMessages =
        backendErrors && typeof backendErrors === "object"
          ? Object.values(backendErrors)
              .flat()
              .filter((message) => typeof message === "string")
          : [];
      const msg = fieldMessages[0] || err?.message || "Registration failed. Please try again.";
      setFieldErrors((previous) => ({ ...previous, ...nextFieldErrors }));
      setError(Object.keys(nextFieldErrors).length ? "" : msg);
      push({ message: msg, variant: "error" });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const passwordChecks = getPasswordChecks(form.password);
  const strength = passwordChecks.filter((c) => c.met).length;
  const liveMismatch =
    Boolean(form.password_confirm) &&
    form.password !== form.password_confirm &&
    !fieldErrors.password_confirm;

  return (
    <AuthSplitShell
      mode="register"
      showcaseEyebrow="Company Onboarding"
      showcaseTitle="Built for seafood wholesalers from boat landing to settlement."
      showcaseDescription="Provision an isolated workspace for your trading house with multi-role access, batch stock costing, and buyer credit controls."
      imageSrc={coldChainImg}
      imageAlt="Stainless wholesale seafood processing and cold-chain facility ready for batch grading"
      snapshotLabel="Cold-Chain & Finance"
      snapshotMetrics={REGISTER_SNAPSHOT_METRICS}
      mobileEyebrow="Company Onboarding"
      footerNote="14-day complimentary trial · Isolated tenant workspace · No credit card required"
      maxFormWidth="max-w-[540px]"
    >
      {submittedWorkspace ? (
        <div className="space-y-5 py-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-success/30 bg-success/10 text-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
              Workspace Ready
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold text-textPrimary">
              Welcome to FisherP
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-textSecondary">
              Your workspace{" "}
              <span className="font-semibold text-textPrimary">{submittedWorkspace.companyName}</span>{" "}
              has been provisioned for{" "}
              <span className="font-semibold text-textPrimary">{submittedWorkspace.email}</span>.
              Redirecting you to sign in…
            </p>
          </div>
          <div className="pt-2">
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-ctaText shadow-sm transition hover:bg-primaryHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              Continue to Sign In
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
              Company Onboarding
            </span>
            <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-textPrimary">
              Create your trading workspace
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-textSecondary">
              Set up your seafood trading business on FisherP and manage your operations from one platform.
            </p>
          </div>

          {prefilledFromGoogle ? (
            <div className="mb-5 rounded-xl border border-gold/35 bg-goldSoft/60 px-4 py-3 text-xs leading-relaxed text-textPrimary">
              Your Google profile details have been prefilled below. Complete your company details to
              create your FisherP workspace.
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <form className="space-y-6" onSubmit={onSubmit} noValidate>
            {/* Section A — Personal Information */}
            <fieldset className="space-y-3.5">
              <legend className="text-[11px] font-bold uppercase tracking-[0.16em] text-gold">
                Personal Information
              </legend>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <AuthField
                  id="first_name"
                  label="First name"
                  required
                  icon={User}
                  error={fieldErrors.first_name}
                >
                  <Input
                    id="first_name"
                    name="first_name"
                    className="pl-10"
                    placeholder="Karthik"
                    autoComplete="given-name"
                    aria-invalid={fieldErrors.first_name ? "true" : undefined}
                    aria-describedby={fieldErrors.first_name ? "first_name-error" : undefined}
                    value={form.first_name}
                    onChange={setField("first_name")}
                  />
                </AuthField>

                <AuthField
                  id="last_name"
                  label="Last name"
                  optional
                  icon={User}
                  error={fieldErrors.last_name}
                >
                  <Input
                    id="last_name"
                    name="last_name"
                    className="pl-10"
                    placeholder="Subramanian"
                    autoComplete="family-name"
                    aria-invalid={fieldErrors.last_name ? "true" : undefined}
                    aria-describedby={fieldErrors.last_name ? "last_name-error" : undefined}
                    value={form.last_name}
                    onChange={setField("last_name")}
                  />
                </AuthField>
              </div>

              <AuthField
                id="reg_email"
                label="Work email"
                required
                icon={Mail}
                error={fieldErrors.email}
              >
                <Input
                  id="reg_email"
                  name="email"
                  type="email"
                  className="pl-10"
                  placeholder="you@company.com"
                  autoComplete="email"
                  aria-invalid={fieldErrors.email ? "true" : undefined}
                  aria-describedby={fieldErrors.email ? "reg_email-error" : undefined}
                  value={form.email}
                  onChange={setField("email")}
                />
              </AuthField>
            </fieldset>

            <div className="h-px bg-border" />

            {/* Section B — Company Information */}
            <fieldset className="space-y-3.5">
              <legend className="text-[11px] font-bold uppercase tracking-[0.16em] text-gold">
                Company Information
              </legend>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <AuthField
                  id="company_name"
                  label="Company name"
                  required
                  icon={Building2}
                  error={fieldErrors.company_name}
                >
                  <Input
                    id="company_name"
                    name="company_name"
                    className="pl-10"
                    placeholder="Coromandel Marine Wholesale"
                    autoComplete="organization"
                    aria-invalid={fieldErrors.company_name ? "true" : undefined}
                    aria-describedby={fieldErrors.company_name ? "company_name-error" : undefined}
                    value={form.company_name}
                    onChange={setField("company_name")}
                  />
                </AuthField>

                <AuthField
                  id="reg_phone"
                  label="Phone number"
                  required
                  icon={Phone}
                  error={fieldErrors.phone}
                >
                  <Input
                    id="reg_phone"
                    name="phone"
                    type="tel"
                    className="pl-10"
                    placeholder="+91 98765 43210"
                    autoComplete="tel"
                    aria-invalid={fieldErrors.phone ? "true" : undefined}
                    aria-describedby={fieldErrors.phone ? "reg_phone-error" : undefined}
                    value={form.phone}
                    onChange={setField("phone")}
                  />
                </AuthField>
              </div>
            </fieldset>

            <div className="h-px bg-border" />

            {/* Section C — Account Security */}
            <fieldset className="space-y-3.5">
              <legend className="text-[11px] font-bold uppercase tracking-[0.16em] text-gold">
                Account Security
              </legend>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <AuthField
                  id="reg_password"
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
                    id="reg_password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className="pl-10 pr-11"
                    placeholder="Minimum 8 characters"
                    autoComplete="new-password"
                    aria-invalid={fieldErrors.password ? "true" : undefined}
                    aria-describedby={fieldErrors.password ? "reg_password-error" : undefined}
                    value={form.password}
                    onChange={setField("password")}
                  />
                </AuthField>

                <AuthField
                  id="reg_password_confirm"
                  label="Confirm password"
                  required
                  icon={Lock}
                  error={
                    fieldErrors.password_confirm ||
                    (liveMismatch ? "Passwords do not match." : "")
                  }
                  endAdornment={
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-textSecondary/70 transition hover:bg-hover hover:text-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
                      aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                >
                  <Input
                    id="reg_password_confirm"
                    name="password_confirm"
                    type={showConfirm ? "text" : "password"}
                    className="pl-10 pr-11"
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    aria-invalid={fieldErrors.password_confirm || liveMismatch ? "true" : undefined}
                    aria-describedby={
                      fieldErrors.password_confirm || liveMismatch
                        ? "reg_password_confirm-error"
                        : undefined
                    }
                    value={form.password_confirm}
                    onChange={setField("password_confirm")}
                  />
                </AuthField>
              </div>

              {/* Password requirements & strength */}
              <div className="rounded-xl border border-border bg-bgSecondary/55 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-textSecondary">
                    Password requirements
                  </span>
                  {form.password ? (
                    <span className="text-[11px] font-bold text-textPrimary">
                      Strength: {strengthLabels[strength]}
                    </span>
                  ) : null}
                </div>

                {form.password ? (
                  <div className="flex h-1.5 gap-1" aria-hidden="true">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-full flex-1 rounded-full transition-colors ${
                          strength >= step ? strengthColors[strength] : "bg-border"
                        }`}
                      />
                    ))}
                  </div>
                ) : null}

                <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {passwordChecks.map((rule) => (
                    <li
                      key={rule.key}
                      className={`flex items-center gap-1.5 text-[11.5px] transition-colors ${
                        rule.met ? "font-medium text-success" : "text-textSecondary"
                      }`}
                    >
                      <Check
                        className={`h-3.5 w-3.5 shrink-0 ${
                          rule.met ? "text-success" : "text-textSecondary/45"
                        }`}
                        aria-hidden="true"
                      />
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </fieldset>

            {/* Section D — Consent */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-start gap-2.5 text-sm text-textSecondary">
                <input
                  id="terms_agreed"
                  type="checkbox"
                  checked={agreed}
                  aria-invalid={fieldErrors.terms ? "true" : undefined}
                  aria-describedby={fieldErrors.terms ? "terms_agreed-error" : undefined}
                  onChange={(e) => {
                    setAgreed(e.target.checked);
                    setFieldErrors((prev) => ({ ...prev, terms: "" }));
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-gold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                />
                <label htmlFor="terms_agreed" className="cursor-pointer leading-snug">
                  I agree to the{" "}
                  <button
                    type="button"
                    onClick={() => setActivePolicy("terms")}
                    className="font-semibold text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded cursor-pointer"
                  >
                    Terms of Service
                  </button>{" "}
                  and{" "}
                  <button
                    type="button"
                    onClick={() => setActivePolicy("privacy")}
                    className="font-semibold text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </label>
              </div>
              {fieldErrors.terms ? (
                <p id="terms_agreed-error" role="alert" className="text-xs font-medium text-danger">
                  {fieldErrors.terms}
                </p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" size="lg" loading={loading}>
              {loading ? "Creating workspace…" : "Create workspace"}
            </Button>
          </form>

          <p className="mt-6 border-t border-border pt-5 text-center text-sm text-textSecondary">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-semibold text-gold underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded"
            >
              Sign in.
            </Link>
          </p>
        </>
      )}

      <LegalPolicyModal policyKey={activePolicy} onClose={() => setActivePolicy(null)} />
    </AuthSplitShell>
  );
}
