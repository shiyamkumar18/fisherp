export default function AuthField({
  id,
  label,
  required = false,
  optional = false,
  hint,
  error,
  icon: Icon,
  endAdornment,
  children,
}) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center">
          <label htmlFor={id} className="text-xs font-semibold tracking-tight text-textPrimary">
            {label}
          </label>
          {required ? (
            <span className="ml-1 text-xs font-bold text-gold" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        {optional ? (
          <span className="text-[11px] font-medium text-textSecondary">Optional</span>
        ) : null}
      </div>

      <div className="relative">
        {Icon ? (
          <Icon
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-textSecondary/70"
          />
        ) : null}
        {children}
        {endAdornment}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11.5px] leading-snug text-textSecondary">{hint}</p>
      ) : null}
    </div>
  );
}
