export default function Loader({
  overlay = false,
  inline,
  size,
  label = "Loading...",
  className = "",
}) {
  const isInline =
    inline ?? (size !== undefined || /\b(w-|h-|size-|animate-spin)\b/.test(className));

  if (isInline) {
    const cleanedClasses = className.replace(/\banimate-spin\b/g, "").trim();
    const iconSizeProps = size !== undefined ? { width: size, height: size } : {};

    return (
      <svg
        aria-hidden="true"
        className={`animate-spin ${size === undefined && !/\b(w-|h-|size-)\b/.test(cleanedClasses) ? "h-4 w-4" : ""} ${cleanedClasses || "text-current"}`.trim()}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        {...iconSizeProps}
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
        />
      </svg>
    );
  }

  const spinnerSize = size ?? 32;
  const spinner = (
    <svg
      aria-hidden="true"
      className="animate-spin text-gold"
      width={spinnerSize}
      height={spinnerSize}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );

  if (overlay) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/20"
        role="status"
        aria-label={label}
      >
        {spinner}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center py-12 ${className}`.trim()}
      role="status"
      aria-label={label}
    >
      {spinner}
      <div className="mt-2 text-sm text-textSecondary">{label}</div>
    </div>
  );
}
