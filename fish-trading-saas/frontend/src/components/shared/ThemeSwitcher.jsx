import { useState, useRef, useEffect } from "react";
import { Sun, Moon, Monitor, Check } from "lucide-react";
import { useUiStore } from "@/store/uiStore";

const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

export default function ThemeSwitcher({
  variant = "segmented",
  inverted = false,
  className = "",
}) {
  const { theme, setTheme } = useUiStore();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  if (variant === "compact") {
    const activeOption = THEME_OPTIONS.find((opt) => opt.value === theme) || THEME_OPTIONS[2];
    const ActiveIcon = activeOption.icon;

    return (
      <div ref={containerRef} className={`relative ${className}`}>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Theme: ${activeOption.label}. Open theme selector`}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-textSecondary transition hover:border-gold/60 hover:text-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer"
        >
          <ActiveIcon className="h-3.5 w-3.5 text-gold" />
          <span className="hidden sm:inline">{activeOption.label}</span>
        </button>

        {open ? (
          <div
            role="menu"
            aria-label="Select theme"
            className="absolute right-0 mt-2 w-40 rounded-xl border border-border bg-elevated p-1.5 shadow-lg z-50"
          >
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = theme === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setTheme(option.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                    isSelected
                      ? "bg-goldSoft text-textPrimary"
                      : "text-textSecondary hover:bg-hover hover:text-textPrimary"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className={`h-3.5 w-3.5 ${isSelected ? "text-gold" : ""}`} />
                    {option.label}
                  </span>
                  {isSelected ? <Check className="h-3.5 w-3.5 text-gold" /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className={`inline-flex items-center rounded-xl border p-1 ${
        inverted
          ? "border-white/15 bg-white/5"
          : "border-border bg-bgSecondary/75"
      } ${className}`}
    >
      {THEME_OPTIONS.map((option) => {
        const Icon = option.icon;
        const isActive = theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => setTheme(option.value)}
            aria-pressed={isActive}
            aria-label={`${option.label} theme`}
            title={`${option.label} theme`}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer ${
              inverted
                ? isActive
                  ? "bg-[#142438] text-[#F8F6F0] border border-[#D4B477]/40 shadow-sm"
                  : "text-[#B3BFCC] hover:text-[#F8F6F0] border border-transparent"
                : isActive
                ? "bg-surface text-textPrimary shadow-sm border border-gold/30"
                : "text-textSecondary hover:text-textPrimary border border-transparent"
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${isActive ? (inverted ? "text-[#D4B477]" : "text-gold") : ""}`} />
            <span className={inverted ? "inline" : "hidden lg:inline"}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
