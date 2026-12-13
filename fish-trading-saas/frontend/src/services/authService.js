/**
 * ============================================================
 * HOW TO RUN THE APPLICATION
 * ============================================================
 *
 * --- Option 1: Docker Compose (Recommended) ---
 *   cd /workspaces/fisherp
 *   docker compose up -d --build        # Start all services
 *   docker compose ps                   # Check status
 *   docker compose logs -f web          # View Django logs
 *   docker compose down                 # Stop all services
 *
 * --- Option 2: Manual Backend ---
 *   cd /workspaces/fisherp/fish-trading-saas/backend
 *   export DJANGO_SETTINGS_MODULE=config.settings
 *   export DB_NAME=fisherp_dev DB_USER=fisherp_user DB_PASSWORD=fisherp_pass
 *   export DB_HOST=localhost DB_PORT=5432
 *   export REDIS_URL=redis://localhost:6379/0
 *   export SECRET_KEY="dev-only-insecure-key-change-in-production"
 *   export DEBUG=True ALLOWED_HOSTS="localhost,127.0.0.1"
 *   pip install -r requirements.txt
 *   python manage.py migrate
 *   python manage.py runserver 0.0.0.0:8000
 *
 * --- Frontend Dev Server ---
 *   cd /workspaces/fisherp/fish-trading-saas/frontend
 *   npm install                         # First time only
 *   npx vite --host 0.0.0.0 --port 5173
 *
 * --- URLs ---
 *   Backend API:  http://localhost:8000
 *   Frontend:     http://localhost:5173
 * ============================================================
 */

import { apiClient } from "@/services/apiClient";

const toSession = (data) => ({
  access: data.access,
  refresh: data.refresh,
  user: {
    id: data.user_id || data.user?.id,
    email: data.email || data.user?.email,
    username: data.username || data.user?.username,
    role: data.role === "platform_maintainer"
      ? "platform_operator"
      : data.role || data.user?.role || "customer",
    company_name: data.company_name || data.user?.company?.name || null,
    tenant_slug: data.tenant_slug || data.user?.company?.slug || null,
  },
});

export const loginUser = async ({ email, password, company_name }) => {
  // The unified endpoint expects 'email' or 'username' in the body
  const body = { email, password };
  if (company_name) {
    body.company_name = company_name;
  }
  
  const response = await apiClient.post("/auth/login/", body);
  const data = response.data;

  if (data.requires_2fa) {
    return {
      requiresTwoFactor: true,
      challengeToken: data.challenge_token,
    };
  }

  return toSession(data);
};

export const verifyTwoFactorLogin = async (challengeToken, code) => {
  const response = await apiClient.post("/auth/2fa/login/verify/", {
    challenge_token: challengeToken,
    code,
  });
  return toSession(response.data);
};

export const logoutUser = async (refresh) => {
  if (!refresh) return;

  try {
    await apiClient.post("/auth/logout/", { refresh });
  } catch {
    // Ignore logout API failures and clear local session regardless.
  }
};
