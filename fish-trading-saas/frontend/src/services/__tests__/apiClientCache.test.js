import { describe, it, expect, vi, beforeEach } from "vitest";
import { apiClient, clearApiCache, invalidateApiCacheForUrl } from "@/services/apiClient";
import { useAuthStore } from "@/store/authStore";

describe("apiClient GET deduplication, caching, and invalidation", () => {
  beforeEach(() => {
    clearApiCache();
    useAuthStore.setState({
      session: { access: "tok-user1" },
      user: { id: 1, role: "tenant_admin" },
      impersonation: null,
    });
  });

  it("deduplicates concurrent GET calls and caches within TTL, then invalidates on mutation", async () => {
    const adapterMock = vi.fn(async (config) => ({
      data: { ok: true, url: config.url },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    }));

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = adapterMock;

    try {
      // Concurrent GETs collapse into 1 adapter call
      const [r1, r2] = await Promise.all([
        apiClient.get("/payments/"),
        apiClient.get("/payments/"),
      ]);
      expect(adapterMock).toHaveBeenCalledTimes(1);
      expect(r1.data).toEqual({ ok: true, url: "/payments/" });
      expect(r2.data).toEqual({ ok: true, url: "/payments/" });

      // Subsequent GET within TTL hits memory cache
      await apiClient.get("/payments/");
      expect(adapterMock).toHaveBeenCalledTimes(1);

      // Mutating /payments/ invalidates /payments/, /sales/, /dashboard/
      await apiClient.get("/sales/");
      expect(adapterMock).toHaveBeenCalledTimes(2);

      invalidateApiCacheForUrl("/payments/");
      await apiClient.get("/payments/");
      await apiClient.get("/sales/");
      expect(adapterMock).toHaveBeenCalledTimes(4);
    } finally {
      apiClient.defaults.adapter = originalAdapter;
    }
  });

  it("isolates cache entries per authenticated user/tenant scope", async () => {
    const adapterMock = vi.fn(async (config) => ({
      data: { uid: useAuthStore.getState().user?.id },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    }));

    const originalAdapter = apiClient.defaults.adapter;
    apiClient.defaults.adapter = adapterMock;

    try {
      const a = await apiClient.get("/fish/");
      expect(a.data.uid).toBe(1);

      useAuthStore.setState({
        session: { access: "tok-user2" },
        user: { id: 2, role: "tenant_admin" },
      });

      const b = await apiClient.get("/fish/");
      expect(b.data.uid).toBe(2);
      expect(adapterMock).toHaveBeenCalledTimes(2);
    } finally {
      apiClient.defaults.adapter = originalAdapter;
    }
  });
});
