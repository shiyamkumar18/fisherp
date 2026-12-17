import React, { useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { CheckCircle2, KeyRound, ShieldCheck } from "lucide-react";
import BrandMark from "@/components/shared/BrandMark";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import { acceptTenantInvite } from "@/services/settingsService";

export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";

  const [form, setForm] = useState({
    token,
    first_name: "",
    last_name: "",
    phone: "",
    password: "",
    confirm_password: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [activated, setActivated] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.token.trim()) {
      setError("Invitation token is missing or invalid.");
      return;
    }
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await acceptTenantInvite(form);
      setActivated(res);
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.message ||
          "Unable to activate invitation. Please request a fresh invite."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-bgPrimary text-textPrimary flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandMark />
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gold">
            <ShieldCheck size={14} /> Workspace Activation
          </span>
        </div>

        {activated ? (
          <div className="space-y-4 text-center py-4">
            <CheckCircle2 size={40} className="mx-auto text-success" />
            <h1 className="text-xl font-extrabold">Account Activated</h1>
            <p className="text-sm text-textSecondary">
              Welcome to <strong>{activated.company_name}</strong>. Your account{" "}
              <code className="text-gold">{activated.email}</code> is ready.
            </p>
            <Button type="button" className="w-full" onClick={() => navigate("/login")}>
              Proceed to Sign In
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h1 className="text-xl font-extrabold flex items-center gap-2">
                <KeyRound size={18} className="text-gold" />
                Set Up Your Account
              </h1>
              <p className="text-xs text-textSecondary mt-1">
                Complete your invited team profile and choose a strong password (12+ chars with uppercase, digit, and symbol).
              </p>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-semibold text-danger">
                {error}
              </div>
            )}

            {!token && (
              <div>
                <label htmlFor="invite-token" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                  Invitation Token
                </label>
                <Input
                  id="invite-token"
                  required
                  value={form.token}
                  onChange={(e) => setForm((p) => ({ ...p, token: e.target.value }))}
                  placeholder="Paste invitation token"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-fname" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                  First Name
                </label>
                <Input
                  id="inv-fname"
                  value={form.first_name}
                  onChange={(e) => setForm((p) => ({ ...p, first_name: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="inv-lname" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                  Last Name
                </label>
                <Input
                  id="inv-lname"
                  value={form.last_name}
                  onChange={(e) => setForm((p) => ({ ...p, last_name: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label htmlFor="inv-phone" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                Phone Number
              </label>
              <Input
                id="inv-phone"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="10-digit mobile number"
              />
            </div>

            <div>
              <label htmlFor="inv-pass" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                Password *
              </label>
              <Input
                id="inv-pass"
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="inv-cpass" className="mb-1 block text-xs font-bold uppercase text-textSecondary">
                Confirm Password *
              </label>
              <Input
                id="inv-cpass"
                type="password"
                required
                value={form.confirm_password}
                onChange={(e) => setForm((p) => ({ ...p, confirm_password: e.target.value }))}
              />
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              Activate Account
            </Button>

            <div className="text-center text-xs text-textSecondary pt-1">
              Already active?{" "}
              <Link to="/login" className="text-gold font-semibold hover:underline">
                Sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
