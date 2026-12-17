import { describe, it, expect } from "vitest";
import {
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  formatCurrency,
  formatINR,
  formatIndianNumber,
  formatCurrencyPerKg,
  toFiniteAmount,
} from "../currency";

describe("currency utility (INR / en-IN standard)", () => {
  it("exposes INR and en-IN defaults", () => {
    expect(DEFAULT_CURRENCY).toBe("INR");
    expect(DEFAULT_LOCALE).toBe("en-IN");
  });

  it("formats Indian numbering comma groups accurately", () => {
    expect(formatINR(199)).toBe("₹199");
    expect(formatINR(1999)).toBe("₹1,999");
    expect(formatINR(19999)).toBe("₹19,999");
    expect(formatINR(100000)).toBe("₹1,00,000");
    expect(formatINR(1000000)).toBe("₹10,00,000");
    expect(formatINR(10000000)).toBe("₹1,00,00,000");
  });

  it("handles decimal values cleanly without dropping paise", () => {
    expect(formatINR(418.5)).toBe("₹418.50");
    expect(formatINR("123456.78")).toBe("₹1,23,456.78");
    expect(formatINR(1999, { maximumFractionDigits: 0 })).toBe("₹1,999");
  });

  it("formats negative amounts consistently without -0", () => {
    expect(formatINR(-1250.75)).toBe("-₹1,250.75");
    expect(formatINR(-100000)).toBe("-₹1,00,000");
    expect(formatINR(-0)).toBe("₹0");
  });

  it("handles zero, null, undefined, and invalid values safely", () => {
    expect(formatINR(0)).toBe("₹0");
    expect(formatINR(null)).toBe("₹0");
    expect(formatINR(undefined)).toBe("₹0");
    expect(formatINR("not-a-number")).toBe("₹0");
    expect(formatINR(null, { fallback: "—" })).toBe("—");
    expect(toFiniteAmount("")).toBeNull();
    expect(toFiniteAmount(NaN)).toBeNull();
  });

  it("supports explicit non-INR currencies when multi-currency data specifies them", () => {
    const usd = formatCurrency(1999.5, { currency: "USD" });
    expect(usd).toContain("$");
    expect(usd).toContain("1,999.50");
    expect(formatCurrency(398, {})).toBe("₹398");
  });

  it("formats symbol-free Indian numbers and per-kg rates cleanly", () => {
    expect(formatIndianNumber(100000)).toBe("1,00,000");
    expect(formatIndianNumber(100000, { minimumFractionDigits: 2 })).toBe("1,00,000.00");
    expect(formatCurrencyPerKg(545)).toBe("₹545/kg");
    expect(formatCurrencyPerKg(418.5)).toBe("₹418.50/kg");
  });
});
