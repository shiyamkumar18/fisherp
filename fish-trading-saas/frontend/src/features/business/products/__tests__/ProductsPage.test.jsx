import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ProductsPage from "@/features/business/products/pages/ProductsPage";
import { ToastProvider } from "@/components/shared/toast-provider";
import { useAuthStore } from "@/store/authStore";
import {
  fetchFishTypes,
  fetchFishDetail,
  createFishType,
  updateFishType,
  deleteProduct,
  fetchFishCategories,
  createFishCategory,
} from "@/services/productService";

vi.mock("@/services/productService", () => ({
  fetchFishTypes: vi.fn(),
  fetchFishDetail: vi.fn(),
  createFishType: vi.fn(),
  updateFishType: vi.fn(),
  deleteProduct: vi.fn(),
  fetchFishCategories: vi.fn(),
  createFishCategory: vi.fn(),
}));

function renderProductsPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <ProductsPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("ProductsPage Form & Catalog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "test-token" },
      user: { role: "tenant_admin" },
      token: "test-token",
      impersonation: null,
      entitlements: [],
    });
    fetchFishCategories.mockResolvedValue([
      { id: 12, name: "Sea Fish", category_type: "saltwater", category_type_display: "Saltwater" },
      { id: 15, name: "River Catch", category_type: "freshwater", category_type_display: "Freshwater" },
    ]);
    fetchFishTypes.mockResolvedValue([
      {
        id: 1,
        name: "Seer Fish",
        category: 12,
        category_name: "Sea Fish",
        unit_type: "box",
        unit_type_display: "Box",
        box_weight_kg: "20.00",
        is_active: true,
      },
    ]);
    fetchFishDetail.mockResolvedValue({
      id: 1,
      name: "Seer Fish",
      category: 12,
      category_name: "Sea Fish",
      unit_type: "box",
      unit_type_display: "Box",
      box_weight_kg: "20.00",
      min_price_per_kg: "300.00",
      avg_price_per_kg: "350.00",
      max_price_per_kg: "420.00",
      is_active: true,
    });
  });

  it("loads dynamic categories, exposes valid backend units only, and unlocks submit after validation error", async () => {
    createFishType.mockResolvedValueOnce({ id: 2, name: "Rohu" });
    renderProductsPage();

    fireEvent.click(await screen.findByRole("button", { name: /register species/i }));

    const unitSelect = screen.getByLabelText(/trading unit/i);
    const optionValues = Array.from(unitSelect.options).map((o) => o.value);
    expect(optionValues).toEqual(["kg", "box", "piece", "bucket", "tonne"]);
    expect(optionValues).not.toContain("tray");
    expect(optionValues).not.toContain("packet");

    const catSelect = screen.getByLabelText(/category \*/i);
    expect(catSelect).toHaveValue("12");

    // Validation error on box weight <= 0 must NOT keep form locked in loading state
    fireEvent.change(screen.getByLabelText(/fish name \*/i), { target: { value: "Rohu" } });
    fireEvent.change(screen.getByLabelText(/box weight \(kg\)/i), { target: { value: "0" } });
    fireEvent.click(screen.getAllByRole("button", { name: /register species/i })[1]);

    await waitFor(() => {
      expect(screen.getByText("Box weight must be greater than zero.")).toBeInTheDocument();
    });
    expect(createFishType).not.toHaveBeenCalled();

    // Now switch unit to bucket & submit -> succeeds cleanly without reload
    fireEvent.change(unitSelect, { target: { value: "bucket" } });
    fireEvent.change(screen.getByLabelText(/avg ₹\/kg/i), { target: { value: "240" } });
    fireEvent.click(screen.getAllByRole("button", { name: /register species/i })[1]);

    await waitFor(() => {
      expect(createFishType).toHaveBeenCalledWith({
        name: "Rohu",
        category: 12,
        unit_type: "bucket",
        box_weight_kg: null,
        min_price_per_kg: 0,
        avg_price_per_kg: 240,
        max_price_per_kg: 0,
        is_active: true,
      });
    });
  }, 15000);

  it("creates a new category inline and supports editing an existing product", async () => {
    createFishCategory.mockResolvedValueOnce({
      id: 19,
      name: "Shellfish",
      category_type: "saltwater",
      category_type_display: "Saltwater",
    });
    updateFishType.mockResolvedValueOnce({ id: 1, name: "Seer Fish Updated" });

    renderProductsPage();

    // Click Edit button on existing row
    fireEvent.click(await screen.findByTitle("Edit"));

    await waitFor(() => {
      expect(screen.getByText("Edit Product Species")).toBeInTheDocument();
      expect(screen.getByLabelText(/fish name \*/i)).toHaveValue("Seer Fish");
      expect(screen.getByLabelText(/avg ₹\/kg/i)).toHaveValue(350);
    });

    // Quick add category inside modal
    fireEvent.click(screen.getByRole("button", { name: /\+ new category/i }));
    fireEvent.change(screen.getByPlaceholderText(/category name/i), { target: { value: "Shellfish" } });
    fireEvent.click(screen.getByRole("button", { name: /^add$/i }));

    await waitFor(() => {
      expect(createFishCategory).toHaveBeenCalledWith({
        name: "Shellfish",
        category_type: "saltwater",
        is_active: true,
      });
      expect(screen.getByLabelText(/category \*/i)).toHaveValue("19");
    });

    fireEvent.change(screen.getByLabelText(/fish name \*/i), { target: { value: "Seer Fish Updated" } });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(updateFishType).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          name: "Seer Fish Updated",
          category: 19,
          unit_type: "box",
          box_weight_kg: 20,
          min_price_per_kg: 300,
          avg_price_per_kg: 350,
          max_price_per_kg: 420,
          is_active: true,
        })
      );
    });
  });
});
