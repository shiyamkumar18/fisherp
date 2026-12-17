import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Eye, EyeOff, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import {
  disableTwoFactor,
  setupTwoFactor,
  verifyTwoFactor,
} from "@/services/profileService";

export default function TwoFactorModal({
  open,
  onOpenChange,
  enabled,
  onStatusChange,
  onToast,
}) {
  const [step, setStep] = useState("setup"); // setup | backup | disable
  const [setupData, setSetupData] = useState(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [error, setError] = useState("");

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;

    if (!open) {
      setSetupData(null);
      setCode("");
      setPassword("");
      setShowPassword(false);
      setLoading(false);
      setSubmitting(false);
      setCopiedSecret(false);
      setCopiedCodes(false);
      setError("");
      return;
    }

    if (!justOpened) return;

    if (enabled) {
      setStep("disable");
      return;
    }

    setStep("setup");
    let cancelled = false;
    setLoading(true);
    setError("");
    setupTwoFactor()
      .then((res) => {
        if (!cancelled) {
          setSetupData(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err?.response?.data?.error ||
              err?.message ||
              "Failed to initialize two-factor authentication."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, enabled]);

  const handleCopy = async (text, which) => {
    if (!text || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(text);
      if (which === "secret") {
        setCopiedSecret(true);
        setTimeout(() => setCopiedSecret(false), 2000);
      } else {
        setCopiedCodes(true);
        setTimeout(() => setCopiedCodes(false), 2000);
      }
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setError("");
    const sanitized = code.trim();
    if (!/^\d{6}$/.test(sanitized)) {
      setError("Please enter the 6-digit verification code from your authenticator app.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await verifyTwoFactor(sanitized);
      setSetupData((prev) => ({
        ...(prev || {}),
        backup_codes: res.backup_codes || prev?.backup_codes || [],
      }));
      onStatusChange?.(true);
      onToast?.("Two-factor authentication enabled.");
      setStep("backup");
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.message ||
          "Invalid verification code. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable = async (e) => {
    e.preventDefault();
    setError("");
    if (!password) {
      setError("Please enter your password to disable 2FA.");
      return;
    }
    setSubmitting(true);
    try {
      await disableTwoFactor(password);
      onStatusChange?.(false);
      onToast?.("Two-factor authentication disabled.");
      onOpenChange(false);
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.message ||
          "Failed to disable 2FA. Please verify your password."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {step === "disable" ? (
              <ShieldAlert size={18} className="text-danger" />
            ) : (
              <ShieldCheck size={18} className="text-gold" />
            )}
            {step === "disable"
              ? "Disable Two-Factor Authentication"
              : step === "backup"
              ? "Save Your Backup Codes"
              : "Enable Two-Factor Authentication"}
          </DialogTitle>
          <DialogDescription>
            {step === "disable"
              ? "Enter your account password to turn off 2FA protection."
              : step === "backup"
              ? "Store these one-time recovery codes securely in case you lose access to your authenticator."
              : "Add the setup secret below to Google Authenticator, Authy, or any TOTP app, then confirm with a 6-digit code."}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {error}
          </div>
        )}

        {step === "setup" && (
          <form onSubmit={handleVerify} className="space-y-4">
            {loading ? (
              <div className="py-6 text-center text-sm text-textSecondary">
                Generating authenticator secret...
              </div>
            ) : setupData?.secret ? (
              <>
                <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-textSecondary">
                      Authenticator Secret Key
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(setupData.secret, "secret")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-gold hover:underline"
                    >
                      {copiedSecret ? <Check size={13} /> : <Copy size={13} />}
                      {copiedSecret ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="break-all font-mono text-xs text-textPrimary select-all">
                    {setupData.secret}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="profile-2fa-code"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
                  >
                    6-Digit Verification Code
                  </label>
                  <Input
                    id="profile-2fa-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    className="font-mono tracking-[0.35em] text-center"
                  />
                </div>
              </>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={loading || !setupData?.secret}>
                Verify & Enable
              </Button>
            </DialogFooter>
          </form>
        )}

        {step === "backup" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-gold/30 bg-surface p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gold">
                  Recovery Codes
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy((setupData?.backup_codes || []).join("\n"), "codes")
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-gold hover:underline"
                >
                  {copiedCodes ? <Check size={13} /> : <Copy size={13} />}
                  {copiedCodes ? "Copied All" : "Copy All"}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-xs text-textPrimary">
                {(setupData?.backup_codes || []).map((bCode) => (
                  <div
                    key={bCode}
                    className="rounded-lg border border-border bg-bgSecondary px-2.5 py-1.5 text-center"
                  >
                    {bCode}
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" onClick={() => onOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "disable" && (
          <form onSubmit={handleDisable} className="space-y-4">
            <div>
              <label
                htmlFor="profile-disable-2fa-password"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary"
              >
                Confirm Account Password
              </label>
              <div className="relative">
                <Input
                  id="profile-disable-2fa-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-textSecondary hover:text-textPrimary"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={submitting}>
                Disable 2FA
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
