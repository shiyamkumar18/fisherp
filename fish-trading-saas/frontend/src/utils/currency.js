/**
 * Centralized currency and Indian number-system formatting utilities for FisherP.
 * Default standard currency: Indian Rupee (INR / ₹) with `en-IN` grouping.
 */

export const DEFAULT_CURRENCY = "INR";
export const DEFAULT_LOCALE = "en-IN";

const CURRENCY_LOCALES = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "en-IE",
  GBP: "en-GB",
  AED: "en-AE",
  SGD: "en-SG",
};

/**
 * Resolve the appropriate locale for a given ISO 4217 currency code.
 */
export function resolveLocaleForCurrency(currency = DEFAULT_CURRENCY) {
  const code = String(currency || DEFAULT_CURRENCY).trim().toUpperCase();
  return CURRENCY_LOCALES[code] || DEFAULT_LOCALE;
}

/**
 * Safely parse a monetary input into a finite number, or return null if invalid.
 */
export function toFiniteAmount(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) {
    return null;
  }
  return num;
}

/**
 * Format a numeric amount using Indian numbering (or specified ISO currency).
 * Handles negative signs consistently (-₹1,00,000), preserves decimals when present,
 * avoids duplicate currency symbols, and handles null/undefined/NaN/0 safely.
 */
export function formatCurrency(amount, options = {}) {
  const {
    currency = DEFAULT_CURRENCY,
    locale,
    minimumFractionDigits,
    maximumFractionDigits,
    fallback = "₹0",
  } = options;

  const num = toFiniteAmount(amount);
  if (num === null) {
    return fallback;
  }

  const normalizedCurrency = String(currency || DEFAULT_CURRENCY).trim().toUpperCase() || DEFAULT_CURRENCY;
  const targetLocale = locale || resolveLocaleForCurrency(normalizedCurrency);

  // Normalize -0 to 0 so we never display "-₹0"
  const safeNum = Object.is(num, -0) || num === 0 ? 0 : num;

  const maxDigits = maximumFractionDigits !== undefined ? maximumFractionDigits : 2;
  let minDigits = minimumFractionDigits;
  if (minDigits === undefined) {
    const rounded = Number(safeNum.toFixed(maxDigits));
    minDigits = Number.isInteger(rounded) ? 0 : Math.min(2, maxDigits);
  }
  if (minDigits > maxDigits) {
    minDigits = maxDigits;
  }

  return new Intl.NumberFormat(targetLocale, {
    style: "currency",
    currency: normalizedCurrency,
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  }).format(safeNum);
}

/**
 * Shorthand formatter strictly in Indian Rupee (INR / ₹) with `en-IN` grouping.
 */
export function formatINR(amount, options = {}) {
  return formatCurrency(amount, {
    ...options,
    currency: DEFAULT_CURRENCY,
    locale: DEFAULT_LOCALE,
  });
}

/**
 * Format numeric amounts using Indian grouping without a currency symbol
 * (useful for double-entry debit/credit columns and structured tables).
 */
export function formatIndianNumber(amount, options = {}) {
  const {
    minimumFractionDigits,
    maximumFractionDigits = 2,
    fallback = "0",
  } = options;

  const num = toFiniteAmount(amount);
  if (num === null) {
    return fallback;
  }

  const safeNum = Object.is(num, -0) || num === 0 ? 0 : num;
  let minDigits = minimumFractionDigits;
  if (minDigits === undefined) {
    const rounded = Number(safeNum.toFixed(maximumFractionDigits));
    minDigits = Number.isInteger(rounded) ? 0 : Math.min(2, maximumFractionDigits);
  }
  if (minDigits > maximumFractionDigits) {
    minDigits = maximumFractionDigits;
  }

  return new Intl.NumberFormat(DEFAULT_LOCALE, {
    minimumFractionDigits: minDigits,
    maximumFractionDigits,
  }).format(safeNum);
}

/**
 * Format INR cleanly for chart Y-axes / CSV metadata while preserving full precision when needed.
 */
export function formatCurrencyPerKg(amount, options = {}) {
  const num = toFiniteAmount(amount);
  if (num === null) {
    return options.fallback ?? "₹0/kg";
  }
  return `${formatCurrency(num, options)}/kg`;
}
