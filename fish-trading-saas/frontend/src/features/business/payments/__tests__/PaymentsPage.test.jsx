import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PaymentsPage from "@/features/business/payments/pages/PaymentsPage";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import { fetchPayments, createPayment } from "@/services/paymentService";
import { fetchSuppliers } from "@/services/supplierService";
import { fetchCustomers } from "@/services/customerService";
import { fetchPurchaseBatches } from "@/services/purchaseService";
import { fetchSales } from "@/services/salesService";

vi.mock("@/services/paymentService", () => ({
  fetchPayments: vi.fn(),
  createPayment: vi.fn(),
}));

vi.mock("@/services/supplierService", () => ({
  fetchSuppliers: vi.fn(),
}));

vi.mock("@/services/customerService", () => ({
  fetchCustomers: vi.fn(),
}));

vi.mock("@/services/purchaseService", () => ({
  fetchPurchaseBatches: vi.fn(),
}));

vi.mock("@/services/salesService", () => ({
  fetchSales: vi.fn(),
}));

function renderPaymentsPage() {
  return render(
    <MemoryRouter initialEntries={["/dashboard/payments"]}>
      <ToastProvider>
        <Routes>
          <Route path="/dashboard/payments" element={<PaymentsPage />} />
          <Route path="/dashboard/customers" element={<div>Customers Page</div>} />
          <Route path="/dashboard/suppliers" element={<div>Suppliers Page</div>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("PaymentsPage Log Financial Transaction Modal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "test-token" },
      user: { role: "tenant_admin" },
      token: "test-token",
      impersonation: null,
      entitlements: [],
    });
    fetchPayments.mockResolvedValue([]);
    fetchSuppliers.mockResolvedValue([{ id: 20, name: "Coastal Supplier" }]);
    fetchPurchaseBatches.mockResolvedValue([]);
    fetchCustomers.mockResolvedValue([
      { id: 1, name: "Harbor Buyer" },
      { id: 2, name: "Port Market" },
    ]);
    fetchSales.mockResolvedValue([
      { id: 101, buyer: 1, invoice_number: "INV-101", date: "2026-12-14", pending_amount: "1000.00" },
      { id: 201, buyer: 2, invoice_number: "INV-201", date: "2026-12-14", pending_amount: "300.01" },
      { id: 202, buyer: 2, invoice_number: "INV-202", date: "2026-12-14", pending_amount: "200.00" },
    ]);
  });

  it("renders valid backend payment modes without invalid 'Wallet' option and uses desktop modal width", async () => {
    renderPaymentsPage();

    fireEvent.click(await screen.findByRole("button", { name: /create payment/i }));

    expect(screen.getByText("Log Financial Transaction")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Wallet" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bank Transfer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cash" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "UPI" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cheque" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Card" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Credit" })).toBeInTheDocument();
  });

  it("resets stale linked invoice when switching counterparty and rounds 50% / Full Due cleanly", async () => {
    createPayment.mockResolvedValueOnce({ id: 55 });
    renderPaymentsPage();

    fireEvent.click(await screen.findByRole("button", { name: /create payment/i }));

    expect(await screen.findByRole("option", { name: "Harbor Buyer" })).toBeInTheDocument();
    const customerSelect = screen.getByLabelText("Customer");
    fireEvent.change(customerSelect, { target: { value: "1" } });

    await waitFor(() => {
      expect(screen.getByLabelText("Smart Document Link")).toHaveValue("101");
      expect(screen.getByLabelText("Amount (INR)")).toHaveValue(1000);
    });

    // Switch to Buyer 2 (has 2 pending docs) -> stale linkedDocId "101" must reset to ""
    fireEvent.change(customerSelect, { target: { value: "2" } });

    await waitFor(() => {
      expect(screen.getByLabelText("Smart Document Link")).toHaveValue("");
      expect(screen.getByLabelText("Amount (INR)")).toHaveValue(null);
    });

    fireEvent.change(screen.getByLabelText("Smart Document Link"), { target: { value: "201" } });
    fireEvent.click(screen.getByRole("button", { name: "50%" }));
    expect(screen.getByLabelText("Amount (INR)")).toHaveValue(150.01);

    fireEvent.click(screen.getByRole("button", { name: "Card" }));
    fireEvent.change(screen.getByLabelText("Reference ID"), { target: { value: "CARD-991" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /record & mark paid/i }));

    await waitFor(() => {
      expect(createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          payment_type: "sale",
          payment_mode: "card",
          buyer: 2,
          sale: 201,
          amount: 150.01,
          reference_number: "CARD-991",
          status: "paid",
        })
      );
    });
  }, 15000);

  it("shows validation error when reference ID is missing for non-cash mode", async () => {
    renderPaymentsPage();

    fireEvent.click(await screen.findByRole("button", { name: /create payment/i }));

    expect(await screen.findByRole("option", { name: "Harbor Buyer" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Customer"), { target: { value: "1" } });
    await waitFor(() => {
      expect(screen.getByLabelText("Amount (INR)")).toHaveValue(1000);
    });

    fireEvent.click(screen.getByRole("button", { name: /create draft record/i }));

    await waitFor(() => {
      expect(
        screen.getByText("Reference ID is required for bank transfer, UPI, card, or cheque transactions.")
      ).toBeInTheDocument();
    });
    expect(createPayment).not.toHaveBeenCalled();
  });
});
