import axios from "axios";
import { config } from "@/config";
import { useAuthStore } from "@/store/authStore";

export const extractValidationMessage = (data) => {
  if (!data || typeof data !== "object") return "";
  if (typeof data.error === "string" && data.error) return data.error;
  if (typeof data.detail === "string" && data.detail) return data.detail;
  if (Array.isArray(data.errors) && data.errors.length > 0) return String(data.errors[0]);
  if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
    return String(data.non_field_errors[0]);
  }
  for (const [field, value] of Object.entries(data)) {
    if (field === "code") continue;
    const firstMsg = Array.isArray(value) ? value[0] : value;
    if (typeof firstMsg === "string" && firstMsg) {
      return `${field.replace(/_/g, " ")}: ${firstMsg}`;
    }
  }
  return "";
};

export const normalizeError = (error) => {
  if (
    axios.isCancel(error) ||
    error?.code === "ERR_CANCELED" ||
    error?.name === "CanceledError" ||
    error?.name === "AbortError"
  ) {
    return {
      message: error?.message || "Request canceled",
      code: "ERR_CANCELED",
      status: 0,
      isCanceled: true,
    };
  }
  const status = error?.response?.status || 0;
  const data = error?.response?.data || {};
  const extracted = extractValidationMessage(data);
  const message = !error?.response
    ? "Unable to connect to FisherP. Check that the server is running and try again."
    : status >= 500
      ? "FisherP is temporarily unavailable. Please try again later."
      : extracted || "The request could not be completed.";
  return {
    message,
    code: data.code || (!error?.response ? "NETWORK_ERROR" : "UNKNOWN_ERROR"),
    status,
    errors: data.errors || (typeof data === "object" ? data : undefined),
  };
};

export const apiClient = axios.create({
  baseURL: config.apiBaseUrl,
  timeout: 10000,
  withCredentials: true,
});

const _inFlightGets = new Map();
const _getCache = new Map();

const INVALIDATION_MAP = [
  { match: "/sales", clears: ["/sales", "/purchase-batches", "/inventory", "/buyers", "/dashboard"] },
  { match: "/purchase-batches", clears: ["/purchase-batches", "/inventory", "/suppliers", "/dashboard"] },
  { match: "/payments", clears: ["/payments", "/sales", "/purchase-batches", "/suppliers", "/buyers", "/dashboard"] },
  { match: "/inventory", clears: ["/inventory", "/purchase-batches", "/dashboard"] },
  { match: "/fish-categories", clears: ["/fish-categories", "/fish", "/purchase-batches", "/dashboard"] },
  { match: "/fish", clears: ["/fish", "/purchase-batches", "/inventory", "/dashboard"] },
  { match: "/suppliers", clears: ["/suppliers", "/purchase-batches", "/payments", "/dashboard"] },
  { match: "/buyers", clears: ["/buyers", "/sales", "/payments", "/dashboard"] },
  { match: "/notifications", clears: ["/notifications"] },
];

const getCacheScope = () => {
  const { session, user, impersonation } = useAuthStore.getState();
  const uid = user?.id ?? "anon";
  const imp = impersonation?.log_id ?? "none";
  const tok = session?.access ? session.access.slice(-12) : "nojwt";
  return `${uid}:${imp}:${tok}`;
};

const serializeParams = (params) => {
  if (!params || typeof params !== "object") return "";
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(entries);
};

const resolveGetTtlMs = (url, reqConfig) => {
  if (reqConfig?.cache === false) return 0;
  if (typeof reqConfig?.cacheTtlMs === "number") return reqConfig.cacheTtlMs;
  if (!url) return 0;
  if (url.includes("/auth/") || url.includes("/accounts/")) return 0;
  if (
    url.startsWith("/fish-categories") ||
    url.startsWith("/fish") ||
    url.startsWith("/subscriptions/my-entitlements")
  ) {
    return 30000;
  }
  if (
    url.startsWith("/buyers") ||
    url.startsWith("/suppliers") ||
    url.startsWith("/purchase-batches") ||
    url.startsWith("/sales") ||
    url.startsWith("/payments") ||
    url.startsWith("/inventory") ||
    url.startsWith("/dashboard/") ||
    url.startsWith("/notifications/inbox/unread_count")
  ) {
    return 15000;
  }
  return 0;
};

export const clearApiCache = () => {
  _getCache.clear();
  _inFlightGets.clear();
};

export const invalidateApiCacheForUrl = (url = "") => {
  if (!url || url.includes("/auth/") || url.includes("/subscriptions/") || url.includes("/settings")) {
    _getCache.clear();
    return;
  }
  const normalizedUrl = url.startsWith("/") ? url : `/${url}`;
  const prefixes = new Set([normalizedUrl.split("?")[0]]);
  for (const rule of INVALIDATION_MAP) {
    if (normalizedUrl.startsWith(rule.match)) {
      rule.clears.forEach((p) => prefixes.add(p));
    }
  }
  for (const [key, entry] of _getCache.entries()) {
    for (const prefix of prefixes) {
      if (entry.url.startsWith(prefix)) {
        _getCache.delete(key);
        break;
      }
    }
  }
};

apiClient.clearCache = clearApiCache;

// Attach current access token to every outgoing request.
apiClient.interceptors.request.use((req) => {
  const { session, impersonation } = useAuthStore.getState();
  if (session?.access) {
    req.headers.Authorization = `Bearer ${session.access}`;
  }
  if (impersonation?.log_id) {
    req.headers["X-Impersonation-ID"] = String(impersonation.log_id);
  }
  return req;
});

// Queue of requests that arrived while a token refresh is in-flight.
let isRefreshing = false;
let failedQueue = [];

const processQueue = (err, token = null) => {
  failedQueue.forEach((p) => (err ? p.reject(err) : p.resolve(token)));
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => {
    const method = (response?.config?.method || "get").toLowerCase();
    if (method !== "get") {
      invalidateApiCacheForUrl(response?.config?.url || "");
    }
    return response;
  },
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;

    // Attempt a silent token refresh on the first 401.
    if (
      status === 401 && 
      !originalRequest._retry &&
      originalRequest.url &&
      !originalRequest.url.includes('/auth/login') &&
      !originalRequest.url.includes('/auth/token')
    ) {
      const { session, updateTokens, logout } = useAuthStore.getState();

      if (!session?.refresh) {
        logout();
        return Promise.reject(normalizeError(error));
      }

      // If a refresh is already running, wait in queue.
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post(
          `${config.apiBaseUrl}/auth/token/refresh/`,
          { refresh: session.refresh }
        );
        const newAccess = res.data.access;
        updateTokens(newAccess, res.data.refresh);
        processQueue(null, newAccess);
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        logout();
        return Promise.reject(normalizeError(refreshError));
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(normalizeError(error));
  }
);

const _rawGet = apiClient.get.bind(apiClient);
apiClient.get = (url, reqConfig = {}) => {
  if (reqConfig?.signal?.aborted) {
    return Promise.reject({
      message: "Request canceled",
      code: "ERR_CANCELED",
      status: 0,
      isCanceled: true,
    });
  }

  const key = `${getCacheScope()}|${url}|${serializeParams(reqConfig?.params)}`;
  const ttlMs = resolveGetTtlMs(url, reqConfig);

  if (ttlMs > 0) {
    const cached = _getCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve({ ...cached.response });
    }
    if (cached) {
      _getCache.delete(key);
    }
  }

  if (reqConfig?.dedupe !== false && _inFlightGets.has(key)) {
    return _inFlightGets.get(key);
  }

  const requestConfig = reqConfig?.signal
    ? { ...reqConfig, signal: undefined }
    : reqConfig;

  const promise = _rawGet(url, requestConfig)
    .then((response) => {
      if (ttlMs > 0) {
        _getCache.set(key, {
          url: url.startsWith("/") ? url : `/${url}`,
          response,
          expiresAt: Date.now() + ttlMs,
        });
      }
      return response;
    })
    .finally(() => {
      _inFlightGets.delete(key);
    });

  if (reqConfig?.dedupe !== false) {
    _inFlightGets.set(key, promise);
  }
  return promise;
};
