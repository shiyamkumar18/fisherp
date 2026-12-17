import { useRef, useState } from "react";
import Loader from "@/components/ui/Loader";
import { getGoogleLoginUrl } from "@/services/authService";

export default function GoogleLoginButton({
  companyName = "",
  redirectUri,
  disabled = false,
  onNavigate,
  onError,
  className = "",
}) {
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);

  const handleClick = () => {
    if (disabled || loading || submittingRef.current) {
      return;
    }

    submittingRef.current = true;
    setLoading(true);

    try {
      const targetUrl = getGoogleLoginUrl({ companyName, redirectUri });
      if (typeof onNavigate === "function") {
        onNavigate(targetUrl);
      } else {
        window.location.assign(targetUrl);
      }
    } catch (err) {
      submittingRef.current = false;
      setLoading(false);
      if (typeof onError === "function") {
        onError(err?.message || "Unable to initiate Google Sign-In. Please try again.");
      }
    }
  };

  const isDisabled = disabled || loading;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isDisabled}
      aria-busy={loading}
      aria-label="Continue with Google"
      className={`group flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-textPrimary shadow-sm transition-all duration-200 hover:border-gold/65 hover:bg-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-goldSoft disabled:pointer-events-none disabled:opacity-60 cursor-pointer ${className}`}
    >
      {loading ? (
        <Loader inline className="h-4 w-4 text-gold shrink-0" />
      ) : (
        <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.0 24.0 0 0 0 0 21.56l7.98-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
        </svg>
      )}
      <span>{loading ? "Connecting to Google…" : "Continue with Google"}</span>
    </button>
  );
}
