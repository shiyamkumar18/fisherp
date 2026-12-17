import { useEffect } from "react";
import { X, ShieldCheck, FileText } from "lucide-react";

const POLICY_CONTENT = {
  terms: {
    title: "Terms of Service",
    subtitle: "FisherP Seafood Trading Suite",
    icon: FileText,
    sections: [
      {
        heading: "1. Workspace & Tenant Isolation",
        body: "Each registered company operates in an isolated multi-tenant workspace. Workspace administrators are responsible for managing staff roles, permissions, and account access.",
      },
      {
        heading: "2. Trading & Financial Records",
        body: "FisherP records seafood purchases, batch weights, cold-storage stock movements, wholesale invoices, and payment settlements as entered by authorized workspace users.",
      },
      {
        heading: "3. Acceptable Use & Security",
        body: "Users must safeguard login credentials and two-factor authentication tokens. Automated probing, unauthorized cross-tenant access attempts, or credential sharing are prohibited.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    subtitle: "Data Handling & Protection",
    icon: ShieldCheck,
    sections: [
      {
        heading: "1. Business & Account Data",
        body: "We collect your name, work email, phone number, and company details solely to provision your FisherP workspace, authenticate sessions, and deliver operational support.",
      },
      {
        heading: "2. Authentication & Session Security",
        body: "Passwords are stored using cryptographic one-way hashing, and sessions use signed JWT tokens with configurable two-factor verification.",
      },
      {
        heading: "3. Data Ownership",
        body: "Your wholesale supplier, buyer, inventory, and ledger data remain strictly the property of your organization and are never shared across competing workspaces.",
      },
    ],
  },
};

export default function LegalPolicyModal({ policyKey, onClose }) {
  useEffect(() => {
    if (!policyKey) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [policyKey, onClose]);

  if (!policyKey || !POLICY_CONTENT[policyKey]) return null;

  const policy = POLICY_CONTENT[policyKey];
  const Icon = policy.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1725]/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-border bg-surface p-6 shadow-lg sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/30 bg-goldSoft text-gold">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-gold">
                {policy.subtitle}
              </p>
              <h3 id="legal-modal-title" className="font-display text-2xl font-semibold text-textPrimary">
                {policy.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${policy.title}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-textSecondary transition hover:border-gold/50 hover:text-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-textSecondary">
          {policy.sections.map((section) => (
            <div key={section.heading}>
              <h4 className="font-semibold text-textPrimary">{section.heading}</h4>
              <p className="mt-1">{section.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-ctaText transition hover:bg-primaryHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
