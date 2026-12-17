import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";
import http from "http";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// When run from /tmp/vite-workspace via start-dev.sh, VITE_ROOT points to
// the actual project frontend. Otherwise fall back to this file's directory.
const PROJECT_FRONTEND =
  process.env.VITE_ROOT || path.resolve(__dirname, ".");
const SPA_ENTRY_ROUTES = new Set([
  "/login",
  "/login/",
  "/register",
  "/register/",
]);

// External node_modules — symlinked by start-dev.sh into /tmp/vite-workspace
const M = "/tmp/vite-workspace/node_modules";
const DJANGO_URL = process.env.VITE_DJANGO_URL;
const djangoTarget = DJANGO_URL ? new URL(DJANGO_URL) : null;

// Optional Unix socket path for non-Compose local development.
const DJANGO_SOCK = process.env.DJANGO_SOCK || "/tmp/fisherp-django.sock";

const keepAliveAgent = djangoTarget
  ? new http.Agent({ keepAlive: true, maxSockets: 32, keepAliveMsecs: 15000 })
  : undefined;

/**
 * Proxy Django routes over Docker's service network, or use the development
 * Unix socket when VITE_DJANGO_URL is not configured.
 */
function djangoUnixSocketProxy() {
  return {
    name: "django-unix-socket-proxy",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const requestUrl = req.url || "/";
        const pathname = requestUrl.split("?", 1)[0];
        if (req.method === "GET" && SPA_ENTRY_ROUTES.has(pathname)) {
          const queryIndex = requestUrl.indexOf("?");
          req.url = queryIndex === -1 ? "/" : `/${requestUrl.slice(queryIndex)}`;
          return next();
        }

        const proxied =
          requestUrl.startsWith("/api") ||
          requestUrl.startsWith("/api-auth/") ||
          requestUrl.startsWith("/django-admin/") ||
          requestUrl.startsWith("/platform-admin/") ||
          requestUrl.startsWith("/accounts/") ||
          requestUrl.startsWith("/health/") ||
          requestUrl.startsWith("/static/django") ||
          requestUrl === "/login/" ||
          requestUrl === "/register/" ||
          requestUrl === "/platform/login/" ||
          /^\/[^/]+\/(login|register)\/(?:\?|$)/.test(requestUrl);

        if (!proxied) return next();

        const options = {
          ...(djangoTarget
            ? {
                hostname: djangoTarget.hostname,
                port: djangoTarget.port || 80,
                agent: keepAliveAgent,
              }
            : { socketPath: DJANGO_SOCK }),
          path: req.url,
          method: req.method,
          headers: {
            ...req.headers,
            "x-forwarded-host": req.headers.host || "",
            "x-forwarded-proto": "http",
            host: djangoTarget?.host || "localhost",
          },
        };
        const proxyReq = http.request(options, (proxyRes) => {
          res.writeHead(proxyRes.statusCode, proxyRes.headers);
          proxyRes.pipe(res, { end: true });
        });
        proxyReq.on("error", (err) => {
          console.error("[proxy] Django socket error:", err.message);
          if (!res.headersSent) {
            res.writeHead(502, { "Content-Type": "application/json" });
            res.end(
              JSON.stringify({
                error: "Backend unavailable",
                detail: `Cannot connect to Django: ${err.message}`,
                hint: "Check that the web service is healthy with: docker compose ps",
              })
            );
          }
        });
        req.pipe(proxyReq, { end: true });
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // root = project frontend so Vite serves source files correctly
  root: PROJECT_FRONTEND,

  // Write Vite's internal cache to /tmp — always writable
  cacheDir: "/tmp/vite-cache",

  plugins: [react(), djangoUnixSocketProxy()],

  resolve: {
    alias: {
      // @ alias → project src
      "@": path.resolve(PROJECT_FRONTEND, "src"),
      ...(process.env.VITE_ROOT
        ? {
            // External packages are symlinked by the workspace start script.
            react: `${M}/react`,
            "react-dom": `${M}/react-dom`,
            "react-router-dom": `${M}/react-router-dom`,
            axios: `${M}/axios`,
            zustand: `${M}/zustand`,
            "framer-motion": `${M}/framer-motion`,
            "lucide-react": `${M}/lucide-react`,
            clsx: `${M}/clsx`,
            "tailwind-merge": `${M}/tailwind-merge`,
            "class-variance-authority": `${M}/class-variance-authority`,
          }
        : {}),
    },
    preserveSymlinks: true,
  },

  // Explicitly tell Vite to optimize these dependencies since they live in /tmp/vite-workspace
  optimizeDeps: {
    entries: ["src/main.jsx"],
    include: [
      "react",
      "react-dom/client",
      "react-router-dom",
      "axios",
      "zustand",
      "framer-motion",
      "lucide-react",
      "clsx",
      "tailwind-merge",
      "class-variance-authority"
    ],
  },

  base: "/",

  build: {
    outDir: path.resolve(PROJECT_FRONTEND, "dist"),
    emptyOutDir: true,
  },

  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    watch:
      process.env.VITE_POLLING === "true"
        ? {
            usePolling: true,
            interval: 1000,
            ignored: ["**/node_modules/**", "**/node_modules_moved/**"],
          }
        : undefined,
  },
}));
