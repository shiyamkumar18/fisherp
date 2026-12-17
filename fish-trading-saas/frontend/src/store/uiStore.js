import { create } from "zustand";

const FORCE_DARK_THEME = "dark";

export const useUiStore = create((set) => ({
  sidebarOpen: false,
  notifications: [],
  theme: FORCE_DARK_THEME,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  closeSidebar: () => set({ sidebarOpen: false }),
  addNotification: (notification) =>
    set((state) => ({ notifications: [notification, ...state.notifications].slice(0, 10) })),
  setTheme: () => {
    try {
      localStorage.setItem("theme", FORCE_DARK_THEME);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    set({ theme: FORCE_DARK_THEME });
  },
  toggleTheme: () => {
    try {
      localStorage.setItem("theme", FORCE_DARK_THEME);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    set({ theme: FORCE_DARK_THEME });
  },
}));
