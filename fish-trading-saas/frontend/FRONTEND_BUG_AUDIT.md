# FisherP Frontend Bug Audit

## Scope and method

The audit inventoried the 334 files under `src/` and traced the implemented frontend routes, authentication/API handling, dashboard and finance views, notifications, forms, and support workflows. It focused on reproducible integration defects and production-facing UI behavior rather than treating every source file as independently line-reviewed. The fixes preserve the React/Vite frontend and existing Django API contracts; no new API behavior or mock integrations were added.

## Summary

- **13 findings:** 5 high, 7 medium, 1 low.
- **12 findings addressed** in the frontend.
- **1 unresolved integration issue:** the frontend attempts token refresh, but no matching backend refresh route was found.
- No critical findings.

## Findings and fixes

| # | Severity | File(s) | Root cause and fix |
|---|---|---|---|
| 1 | Medium | `vite.config.js` | Direct navigation/refresh on login, registration, and dashboard paths did not consistently serve the SPA. Updated Vite route handling so these paths load the app and its router. |
| 2 | Medium | `src/components/shared/notifications/NotificationBell.jsx` | Notification requests used incorrect URL/pagination assumptions. Corrected the endpoint construction and response handling; notification rows now support keyboard activation and the toggle exposes its state. Replaced an inert “View All” button with non-interactive text. |
| 3 | Medium | `src/features/platform/profile/pages/ProfilePage.jsx`, `src/features/platform/settings/pages/SettingsPage.jsx`, `src/components/shared/audit/ActivityTimeline.jsx` | Profile, settings, and audit views did not consistently use the existing backend endpoints/response shape. Updated these integrations to use the available API contracts. |
| 4 | High | `src/features/business/dashboard/pages/HomePortal.jsx` | Simple Mode used a stale token key and made requests outside the shared authenticated client, so requests could fail despite a valid session. Routed market-price, suggestion, and queue replay requests through the configured API client and preserved the configured API base path. |
| 5 | Medium | `src/services/apiClient.js`, `src/features/platform/auth/pages/RegisterPage.jsx` | API error normalization discarded backend field errors, preventing useful inline registration feedback. Preserved `errors` through normalization and mapped backend field errors to form fields. |
| 6 | High | `src/components/dashboard/tenant/BusinessDashboard.jsx` | Random sales/profit values and fabricated demand badges were presented as operational data. Removed the invented values and display only API-backed data. |
| 7 | Medium | `src/services/dashboardService.js`, `src/components/dashboard/tenant/BusinessDashboard.jsx` | Dashboard mapping expected different top-fish keys and did not correctly consume the backend's profit/weight fields. Mapped the actual response fields, including `batch__fish__name`, `total_profit`, and `weight_sold`. |
| 8 | High | `src/components/dashboard/platform/PlatformOperatorDashboard.jsx` | The UI displayed fabricated tenant, revenue, agent, system-health, and traffic figures not supplied by the backend. Removed those figures and show available API values or an explicit unavailable state. |
| 9 | High | `src/features/platform/admin/pages/RevenueIntelligencePage.jsx`, `src/features/platform/admin/components/revenue/*` | Revenue panels included unsupported metrics, filters, tenant fallbacks, or success-shaped actions. Removed fabricated values and unsupported UI claims, used returned API data, avoided guessed tenant identifiers, and made export use the displayed data. Backend-dependent actions remain subject to the backend limitations listed below. |
| 10 | High | `src/features/platform/admin/components/war_room/AttachmentUploader.jsx` | File selection simulated upload, progress, and scan success without a verified upload endpoint. Removed the false success behavior and state that selected files remain local. |
| 11 | Medium | `src/features/platform/admin/components/war_room/IssueComposer.jsx` | Issue creation presented a generated AI summary despite having no connected AI endpoint. Removed the fake result and use the provided SLA estimate instead. |
| 12 | Medium | `src/layouts/app-layout.jsx` | The sidebar and backdrop were hidden at mobile breakpoints, preventing mobile navigation. Enabled the off-canvas sidebar and backdrop on small screens and added accessible menu labels/state. |
| 13 | Low (unresolved) | `src/services/apiClient.js` and backend API contract | On 401, the client tries `/auth/token/refresh/`, but no corresponding backend refresh route was found. Refresh therefore cannot be confirmed and expired sessions fall back to logout. This requires backend contract confirmation; no backend changes were made as part of this frontend audit. |

## Verification

| Area | Status | Details |
|---|---|---|
| Frontend build | **Passed** | `docker compose exec -T frontend npm run build` completed successfully; Vite transformed 2,311 modules. The build emitted a stale Browserslist database notice. |
| ESLint | **Not available** | `npm run lint` fails because `package.json` has no `lint` script. |
| Unit tests | **Not available** | `npm test` invokes the repository placeholder (`Error: no test specified`) and exits with status 1. |
| Routing | **Passed (targeted)** | In browser, `/login` and `/register` loaded directly; an unauthenticated visit to `/dashboard` redirected to `/login`. |
| Responsive UI | **Passed (limited)** | At 390px width, login and registration pages had no horizontal overflow (`scrollWidth` equaled viewport width); registration displayed its form and labels. Authenticated sidebar behavior was not browser-tested in this pass. |
| Authentication | **Partially verified** | Prior development login testing was completed during the earlier login repair. This audit pass verified the unauthenticated protected-route redirect but did not repeat credential-based login or expired-token refresh. |
| API integration | **Partially verified** | API mappings and request handling were traced against the existing code/backend response fields. Authenticated end-to-end flows were not rerun in this pass. |
| Regression / whitespace | **Passed (limited)** | `git diff --check -- fish-trading-saas/frontend` passed; Git printed expected line-ending conversion warnings. |

## Remaining issues and coverage limits

- Confirm whether token refresh is supported and, if so, provide the backend route and response contract. Until then, automatic refresh is not verified.
- The backend does not provide several platform dashboard and revenue aggregates shown in the previous UI. Those values are no longer fabricated; the relevant sections can only show data the API supplies.
- No verified support-attachment upload route or AI issue-summary endpoint was found. Attachments are local-only and AI summarization is not offered.
- Offline queue replay now uses authenticated requests, but the queue has no active enqueueing UI caller, so offline-write behavior remains unimplemented/unverified.
- Automated lint and unit-test suites are absent. The project was not validated against every route or viewport, and authenticated mobile navigation and live authenticated API flows were not retested in this pass.
- The audit inventoried `src/` and traced the principal integration surfaces; it was not a manual line-by-line review of all 334 files. No claim is made that every possible frontend defect was found.

## Readiness assessment

**Partially functional.** The production build and targeted unauthenticated routing/mobile form checks pass, and several misleading or broken integrations have been corrected. Missing automated tests/linting, incomplete backend contracts, and unverified authenticated workflows mean deployment readiness has not been established.
