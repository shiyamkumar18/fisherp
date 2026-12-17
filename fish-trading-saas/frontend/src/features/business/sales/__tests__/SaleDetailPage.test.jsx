import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SaleDetailPage from "@/features/business/sales/pages/SaleDetailPage";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import { apiClient, extractValidationMessage, normalizeError } from "@/services/apiClient";
import { fetchCustomers } from "@/services/customerService";
import { fetchPurchaseBatches } from "@/services/purchaseService";

vi.mock("@/services/customerService", () => ({
  fetchCustomers: vi.fn(),
}));

vi.mock("@/services/purchaseService", () => ({
  fetchPurchaseBatches: vi.fn(),
}));

vi.mock("@/services/apiClient", async () => {
  const actual = await vi.importActual("@/services/apiClient");
  return {
    ...actual,
    apiClient: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
    },
  };
});

function renderSaleRoute(initialEntry = "/dashboard/sales/new") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider>
        <Routes>
          <Route path="/dashboard/sales/new" element={<SaleDetailPage />} />
          <Route path="/dashboard/sales/:id" element={<div>Saved Sale Detail</div>} />
          <Route path="/dashboard/customers" element={<div>Customers Page</div>} />
          <Route path="/dashboard/purchases/new" element={<div>New Purchase Page</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("SaleDetailPage Invoice Form & Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "test-token" },
      user: { role: "tenant_admin" },
      token: "test-token",
      impersonation: null,
      entitlements: [],
    });
  });

  it("submits valid backend sale_type, editable weight, single discount mode, and excludes read-only totals", async () => {
    fetchCustomers.mockResolvedValueOnce([
      { id: 1, name: "Harbor Buyer", address: "123 Pier Rd" },
    ]);
    fetchPurchaseBatches.mockResolvedValueOnce([
      {
        id: 10,
        batch_number: "PB-001",
        fish_name: "Seer Fish",
        remaining_packages: 15,
        package_weight: 20,
      },
    ]);
    apiClient.post.mockResolvedValueOnce({ data: { id: 99 } });

    renderSaleRoute("/dashboard/sales/new");

    await waitFor(() => {
      expect(screen.getByDisplayValue("Retail Sale")).toBeInTheDocument();
    });

    const spinbuttons = screen.getAllByRole("spinbutton");
    // spinbuttons order: Packages Sold, Weight / Pkg, Selling Price / Kg, Discount %, Tax %, Amount Received
    expect(spinbuttons[0]).toHaveValue(1);
    expect(spinbuttons[1]).toHaveValue(20);

    fireEvent.change(spinbuttons[2], { target: { value: "450" } });
    fireEvent.change(spinbuttons[3], { target: { value: "10" } });

    fireEvent.click(screen.getByRole("button", { name: /generate invoice/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledTimes(1);
    });

    const [endpoint, payload] = apiClient.post.mock.calls[0];
    expect(endpoint).toBe("/sales/");
    expect(payload).toMatchObject({
      buyer: 1,
      batch: 10,
      sale_type: "retail",
      number_of_packages_sold: 1,
      selling_weight_per_package: 20,
      selling_price_per_kg: 450,
      discount_percent: 10,
      discount_amount: 0,
      tax_percent: 5,
      amount_received: 0,
      delivery_address: "123 Pier Rd",
    });
    expect(payload).not.toHaveProperty("total_revenue");
    expect(payload).not.toHaveProperty("tax_amount");
    expect(payload).not.toHaveProperty("final_amount");

    await waitFor(() => {
      expect(screen.getByText("Saved Sale Detail")).toBeInTheDocument();
    });
  });

  it("displays normalized backend error toast when invoice save fails", async () => {
    fetchCustomers.mockResolvedValueOnce([
      { id: 1, name: "Harbor Buyer", address: "123 Pier Rd" },
    ]);
    fetchPurchaseBatches.mockResolvedValueOnce([
      {
        id: 10,
        batch_number: "PB-001",
        fish_name: "Seer Fish",
        remaining_packages: 15,
        package_weight: 20,
      },
    ]);
    apiClient.post.mockRejectedValueOnce({
      message: "buyer: Buyer credit limit exceeded.",
    });

    renderSaleRoute("/dashboard/sales/new");

    await waitFor(() => {
      expect(screen.getByDisplayValue("Retail Sale")).toBeInTheDocument();
    });

    const spinbuttons = screen.getAllByRole("spinbutton");
    fireEvent.change(spinbuttons[2], { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: /generate invoice/i }));

    await waitFor(() => {
      expect(screen.getByText("buyer: Buyer credit limit exceeded.")).toBeInTheDocument();
    });
  });

  it("shows empty customer and active batch guidance links when dependencies are empty", async () => {
    fetchCustomers.mockResolvedValueOnce([]);
    fetchPurchaseBatches.mockResolvedValueOnce([]);

    renderSaleRoute("/dashboard/sales/new");

    await waitFor(() => {
      expect(screen.getByText("No customers found")).toBeInTheDocument();
      expect(screen.getByText("No active stock batches available")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /\+ add customer/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /\+ record purchase batch/i })).toBeInTheDocument();
    });
  });
});

describe("apiClient validation error extraction", () => {
  it("extracts DRF serializer field errors cleanly", () => {
    expect(
      extractValidationMessage({ sale_type: ['"domestic" is not a valid choice.'] })
    ).toBe('sale type: "domestic" is not a valid choice.');

    expect(
      extractValidationMessage({
        non_field_errors: ["Use either a flat discount or a percent discount, not both."],
      })
    ).toBe("Use either a flat discount or a percent discount, not both.");

    const normalized = normalizeError({
      response: {
        status: 400,
        data: { discount_percent: ["Ensure this value is less than or equal to 100."] },
      },
    });
    expect(normalized.message).toBe(
      "discount percent: Ensure this value is less than or equal to 100."
    );
    expect(normalized.status).toBe(400);
  });
});
