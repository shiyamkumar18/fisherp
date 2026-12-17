import { create } from "zustand";
import { apiClient } from "@/services/apiClient";

const getStoredSession = () => {
  try {
    const raw = localStorage.getItem("auth_session");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const persistSession = (session) => {
  if (!session) {
    localStorage.removeItem("auth_session");
    return;
  }
  localStorage.setItem("auth_session", JSON.stringify(session));
};

let _entitlementsInFlight = null;

export const useAuthStore = create((set, get) => ({
  session: getStoredSession(),
  user: getStoredSession()?.user || null,
  token: getStoredSession()?.access || null,
  impersonation: getStoredSession()?.impersonation || null,
  entitlements: [],
  isHydrated: false,
  hydrate: () => {
    const s = getStoredSession();
    set({ session: s, user: s?.user || null, token: s?.access || null, impersonation: s?.impersonation || null, isHydrated: true });
    if (s?.access) {
      get().fetchEntitlements();
    }
  },
  login: (session) => {
    persistSession(session);
    set({ session, user: session?.user || null, token: session?.access || null, isHydrated: true });
    get().fetchEntitlements();
  },
  updateUser: (userPatch) => {
    const current = get().session;
    const nextUser = { ...(get().user || current?.user || {}), ...userPatch };
    if (current) {
      const nextSession = { ...current, user: nextUser };
      persistSession(nextSession);
      set({ session: nextSession, user: nextUser });
      return;
    }
    set({ user: nextUser });
  },
  logout: () => {
    _entitlementsInFlight = null;
    persistSession(null);
    set({ session: null, user: null, token: null, impersonation: null, entitlements: [], isHydrated: true });
  },
  updateTokens: (access, refresh) => {
    const current = get().session;
    if (!current) return;
    const next = { ...current, access, refresh: refresh || current.refresh };
    persistSession(next);
    set({ session: next, token: access });
  },
  fetchEntitlements: async () => {
    if (_entitlementsInFlight) return _entitlementsInFlight;
    _entitlementsInFlight = apiClient
      .get("/subscriptions/my-entitlements/")
      .then((res) => {
        set({ entitlements: res.data.entitlements || [] });
      })
      .catch((e) => {
        console.error("Failed to fetch entitlements", e);
        set({ entitlements: [] });
      })
      .finally(() => {
        _entitlementsInFlight = null;
      });
    return _entitlementsInFlight;
  },
  setImpersonation: (data) => {
    const current = get().session;
    if (!current) return;
    const next = { ...current, impersonation: data };
    persistSession(next);
    set({ session: next, impersonation: data });
  },
  endImpersonation: async () => {
    try {
      const { impersonation } = get();
      const log_id = impersonation?.log_id;
      await apiClient.delete('/impersonate/', { data: { log_id } });
    } catch (e) {
      // Ignore API errors on cleanup
    }
    const current = get().session;
    if (!current) return;
    const next = { ...current };
    delete next.impersonation;
    persistSession(next);
    set({ session: next, impersonation: null });
    window.location.reload();
  },
}));
