import { apiClient } from "@/services/apiClient";
import { config } from "@/config";
import { productsMock } from "@/services/mocks/productMock";

// Fetches inventory items (remaining stock per fish batch).
export const fetchProducts = async () => {
  if (config.useMocks) return productsMock;
  const response = await apiClient.get("/inventory/");
  return response.data.results || response.data || [];
};

// Soft-delete a fish type by ID.
export const deleteProduct = async (id) => {
  if (config.useMocks) return;
  await apiClient.delete(`/fish/${id}/`);
};

// Fetch fish catalog definitions (not inventory)
export const fetchFishTypes = async () => {
  const mockFish = [
    { id: 1, name: "Mackerel (Indian)", category: 1, category_name: "Sea Fish", unit_type: "box", box_weight_kg: 20, is_active: true },
    { id: 2, name: "Tuna (Yellowfin)", category: 2, category_name: "Premium", unit_type: "box", box_weight_kg: 40, is_active: true },
    { id: 3, name: "Pomfret", category: 2, category_name: "Premium", unit_type: "box", box_weight_kg: 27, is_active: true },
    { id: 4, name: "Sardine", category: 1, category_name: "Sea Fish", unit_type: "box", box_weight_kg: 10, is_active: true },
    { id: 5, name: "Kingfish", category: 2, category_name: "Premium", unit_type: "box", box_weight_kg: 27, is_active: true },
    { id: 6, name: "Rohu", category: 3, category_name: "Freshwater", unit_type: "kg", box_weight_kg: null, is_active: true }
  ];
  if (config.useMocks) return mockFish;
  const response = await apiClient.get("/fish/");
  return response.data.results || response.data || [];
};

export const fetchFishDetail = async (id) => {
  if (config.useMocks) return { id, name: "Mackerel (Indian)", category: 1, unit_type: "box", box_weight_kg: 20, min_price_per_kg: 0, max_price_per_kg: 0, avg_price_per_kg: 0, is_active: true };
  const response = await apiClient.get(`/fish/${id}/`);
  return response.data;
};

// Create a new fish definition
export const createFishType = async (data) => {
  if (config.useMocks) {
    return { id: Date.now(), category_name: "Custom", ...data };
  }
  const response = await apiClient.post("/fish/", data);
  return response.data;
};

// Update an existing fish definition
export const updateFishType = async (id, data) => {
  if (config.useMocks) {
    return { id, ...data };
  }
  const response = await apiClient.patch(`/fish/${id}/`, data);
  return response.data;
};

// Fetch fish categories
export const fetchFishCategories = async () => {
  if (config.useMocks) {
    return [
      { id: 1, name: "Sea Fish", category_type: "saltwater" },
      { id: 2, name: "Freshwater", category_type: "freshwater" },
    ];
  }
  const response = await apiClient.get("/fish-categories/");
  return response.data.results || response.data || [];
};

// Create a fish category
export const createFishCategory = async (data) => {
  if (config.useMocks) return { id: Date.now(), ...data };
  const response = await apiClient.post("/fish-categories/", data);
  return response.data;
};
