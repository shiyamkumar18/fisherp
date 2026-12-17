import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import InventoryPage from "@/features/business/inventory/pages/InventoryPage";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import { fetchInventory, updateInventoryItem } from "@/services/inventoryService";

vi.mock("@/services/inventoryService", () => ({
  fetchInventory: vi.fn(),
  updateInventoryItem: vi.fn(),
}));

function renderInventoryPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <InventoryPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("InventoryPage Decimal Temperature Handling", () => {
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

  it("renders string DecimalField temperatures cleanly across table, mobile cards, and details drawer", async () => {
    fetchInventory.mockResolvedValueOnce([
      {
        id: 1,
        fish_name: "Seer Fish (Vanjaram)",
        batch_number: "BAT-001",
        storage_location: "Cold Room A",
        rack_number: "R-1",
        bin_number: "BIN-01",
        initial_packages: 16,
        remaining_packages: 5,
        remaining_weight_kg: "100.00",
        current_temperature: "1.4",
        expiry_date: "2099-12-31",
        status: "in_stock",
        status_display: "In Stock",
      },
      {
        id: 2,
        fish_name: "Rohu Carp",
        batch_number: "BAT-002",
        storage_location: "Cold Room B",
        rack_number: "R-2",
        bin_number: "BIN-02",
        initial_packages: 10,
        remaining_packages: 4,
        remaining_weight_kg: "80.00",
        current_temperature: null,
        expiry_date: "2099-12-31",
        status: "in_stock",
        status_display: "In Stock",
      },
    ]);

    renderInventoryPage();

    await waitFor(() => {
      expect(screen.getAllByText("Seer Fish (Vanjaram)").length).toBeGreaterThan(0);
    });

    expect(screen.getAllByText("1.4°C").length).toBeGreaterThan(0);
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);

    // Click row to open details drawer (previously crashed at selectedItem.current_temperature?.toFixed(1))
    fireEvent.click(screen.getAllByText("Seer Fish (Vanjaram)")[0]);

    await waitFor(() => {
      expect(screen.getByText("Live Temperature")).toBeInTheDocument();
      expect(screen.getAllByText("1.4°C").length).toBeGreaterThan(1);
    });
  });
});
