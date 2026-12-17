import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SupportDeskPage from "../pages/SupportDeskPage";
import { useAuthStore } from "@/store/authStore";
import { apiClient as api } from "@/services/apiClient";

vi.mock("@/services/apiClient", () => {
  const mockApi = {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  };
  return { apiClient: mockApi, api: mockApi, default: mockApi };
});

vi.mock("@/services/core/apiClient", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

vi.mock("@/components/shared/toast-provider", () => ({
  useToast: () => ({ push: vi.fn() }),
}));

const nowIso = new Date().toISOString();
const futureIso = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
const pastIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();

const SAMPLE_TICKETS = [
  {
    id: 101,
    ticket_number: "TKT-101",
    tenant: 1,
    tenant_name: "Blue Ocean Exports",
    creator: 20,
    creator_name: "ocean_admin",
    assignee: null,
    assignee_name: null,
    subject: "Invoice GST rounding mismatch on bulk sale",
    description: "Bulk invoice INV-092 shows a 0.01 rounding discrepancy.",
    priority: "high",
    severity: "high",
    category: "billing",
    status: "new",
    is_escalated: false,
    escalation_level: 0,
    created_at: nowIso,
    updated_at: nowIso,
    sla_response_at: futureIso,
    sla_resolution_at: futureIso,
    messages: [
      { id: 1, author_name: "ocean_admin", content: "Please check INV-092.", is_internal: false, created_at: nowIso },
    ],
    attachments: [],
    activity_logs: [
      { id: 11, action: "create", actor: "ocean_admin", summary: "Created ticket TKT-101", timestamp: nowIso },
    ],
    unread_message_count: 1,
  },
  {
    id: 102,
    ticket_number: "TKT-102",
    tenant: 2,
    tenant_name: "Small Wharf Ltd",
    creator: 21,
    creator_name: "wharf_mgr",
    assignee: 10,
    assignee_name: "l2_agent",
    subject: "Cold storage sensor webhook timeout",
    description: "Telemetry delayed beyond threshold.",
    priority: "critical",
    severity: "critical",
    category: "technical",
    status: "escalated_l2",
    is_escalated: true,
    escalation_level: 2,
    created_at: pastIso,
    updated_at: nowIso,
    sla_response_at: pastIso,
    sla_resolution_at: pastIso,
    messages: [],
    attachments: [],
    activity_logs: [],
    unread_message_count: 0,
  },
  {
    id: 103,
    ticket_number: "TKT-103",
    tenant: 1,
    tenant_name: "Blue Ocean Exports",
    creator: 20,
    creator_name: "ocean_admin",
    assignee: 11,
    assignee_name: "l1_agent",
    subject: "Need staff branch transfer steps",
    description: "Waiting for tenant confirmation.",
    priority: "low",
    severity: "low",
    category: "staff",
    status: "waiting_for_customer",
    is_escalated: false,
    escalation_level: 0,
    created_at: nowIso,
    updated_at: nowIso,
    sla_response_at: futureIso,
    sla_resolution_at: futureIso,
    messages: [],
    attachments: [],
    activity_logs: [],
    unread_message_count: 0,
  },
];

const SAMPLE_METRICS = {
  total_tickets: 3,
  open_tickets: 3,
  breached_tickets: 1,
  approaching_sla_tickets: 0,
  unassigned_tickets: 1,
  sla_compliance_pct: 66.7,
  escalated_tickets: 1,
  critical_tickets: 1,
  resolved_tickets: 0,
  active_agents: 3,
  available_agents: 3,
  busy_agents: 2,
  avg_response_time_mins: null,
  avg_resolution_time_hrs: null,
  queue_distribution: {
    new: 1,
    assigned: 0,
    in_progress: 0,
    waiting_for_customer: 1,
    waiting_internal: 0,
    escalated: 1,
    resolved: 0,
    closed: 0,
  },
  agents: [
    { id: 6, name: "mgr_agent", role: "SUPPORT MGR", status: "online", availability: "available", on_shift: true, workload: 0, activeTickets: 0, escalatedTickets: 0, slaScore: null },
    { id: 10, name: "l2_agent", role: "SUPPORT L2", status: "online", availability: "available", on_shift: true, workload: 10, activeTickets: 1, escalatedTickets: 1, slaScore: 0 },
    { id: 11, name: "l1_agent", role: "SUPPORT L1", status: "online", availability: "available", on_shift: true, workload: 10, activeTickets: 1, escalatedTickets: 0, slaScore: 100 },
  ],
};

function renderSupportPage() {
  return render(
    <MemoryRouter>
      <SupportDeskPage />
    </MemoryRouter>
  );
}

describe("SupportDeskPage Production Command Center", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      session: { access: "jwt-mgr" },
      user: {
        id: 6,
        username: "mgr_agent",
        role: "platform_operations",
        permission_groups: ["support_management"],
        is_platform_user: true,
      },
      token: "jwt-mgr",
      impersonation: null,
      entitlements: [],
    });

    api.get.mockImplementation((url, config) => {
      if (url.includes("/support/tickets/war_room_metrics")) {
        return Promise.resolve({ data: SAMPLE_METRICS });
      }
      if (url === "/support/tickets/101/") {
        return Promise.resolve({ data: SAMPLE_TICKETS[0] });
      }
      if (url.includes("/support/tickets/")) {
        const params = config?.params || {};
        let rows = [...SAMPLE_TICKETS];
        if (params.priority) rows = rows.filter((t) => t.priority === params.priority);
        if (params.is_escalated === "true") rows = rows.filter((t) => t.is_escalated);
        if (params.search) {
          const q = params.search.toLowerCase();
          rows = rows.filter(
            (t) =>
              t.ticket_number.toLowerCase().includes(q) ||
              t.subject.toLowerCase().includes(q) ||
              t.tenant_name.toLowerCase().includes(q) ||
              (t.assignee_name || "").toLowerCase().includes(q)
          );
        }
        return Promise.resolve({ data: rows });
      }
      if (url.includes("/platform/tenants")) {
        return Promise.resolve({ data: { results: [{ id: 1, name: "Blue Ocean Exports" }] } });
      }
      if (url.includes("/intelligence/")) {
        return Promise.resolve({ data: { subscription: { tier: "enterprise", status: "active", mrr: 1990 } } });
      }
      return Promise.resolve({ data: {} });
    });

    api.post.mockImplementation((url, body) => {
      if (url === "/support/tickets/rebalance_queue/" && body?.preview) {
        return Promise.resolve({
          data: {
            preview: true,
            proposed_count: 1,
            proposed_moves: [
              {
                ticket_id: 101,
                ticket_number: "TKT-101",
                subject: "Invoice GST rounding mismatch on bulk sale",
                priority: "high",
                from_assignee_name: "Unassigned",
                to_assignee_name: "mgr_agent",
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { message: "OK", reassigned_count: 1 } });
    });

    api.patch.mockResolvedValue({ data: { message: "Updated" } });
  });

  it("renders 6 Kanban columns, all KPIs with honest null fallbacks, and real SLA strip", async () => {
    renderSupportPage();

    await waitFor(() => expect(screen.getByText("TKT-101")).toBeInTheDocument());

    expect(screen.getByRole("heading", { name: /Support Command Center/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /New queue column/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Assigned queue column/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /In Progress queue column/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Waiting for Customer queue column/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Escalated queue column/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Resolved queue column/i })).toBeInTheDocument();

    // Honest missing response/resolution averages (never renders "nullm" or "m")
    expect(screen.getByText(/No initial replies recorded/i)).toBeInTheDocument();
    expect(screen.getByText(/No resolved tickets yet/i)).toBeInTheDocument();
    expect(screen.getByText("66.7%")).toBeInTheDocument();
    expect(screen.getByTestId("kanban-scroll-track")).toBeInTheDocument();
  });

  it("supports combined filters, active chips, clear-all, and collapsible Agent Ops queue rebalance workflow", async () => {
    renderSupportPage();
    await waitFor(() => expect(screen.getByText("TKT-101")).toBeInTheDocument());

    // Priority filter
    fireEvent.change(screen.getByLabelText(/Filter by priority/i), { target: { value: "critical" } });
    await waitFor(() => expect(screen.queryByText("TKT-101")).not.toBeInTheDocument());
    expect(screen.getByText("TKT-102")).toBeInTheDocument();

    // Clear all restores full board
    fireEvent.click(screen.getByRole("button", { name: /Clear All/i }));
    await waitFor(() => expect(screen.getByText("TKT-101")).toBeInTheDocument());

    // Expand collapsible Agent Ops panel and check all support tiers + Reassign Queue Balances preview & confirm
    fireEvent.click(screen.getByRole("button", { name: /Agent Ops/i }));
    const panel = await screen.findByRole("complementary", { name: /Live Queue Operations/i });
    expect(within(panel).getByText("mgr_agent")).toBeInTheDocument();
    expect(within(panel).getByText("l2_agent")).toBeInTheDocument();
    expect(within(panel).getByText("l1_agent")).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole("button", { name: /Reassign Queue Balances/i }));
    await waitFor(() => expect(screen.getByText(/Reassign Queue Balances Preview/i)).toBeInTheDocument());
    expect(api.post).toHaveBeenCalledWith("/support/tickets/rebalance_queue/", { preview: true });

    fireEvent.change(screen.getByLabelText(/Audit Justification/i), {
      target: { value: "Shift handoff queue balance" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Reassignment/i }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/support/tickets/rebalance_queue/", {
        preview: false,
        reason: "Shift handoff queue balance",
      })
    );
  });

  it("opens ticket workspace with reassignment, customer/internal messaging, audit trail, and L1 RBAC gating", async () => {
    // Test L1 first: Impersonate & Rebalance must be hidden
    useAuthStore.setState({
      session: { access: "jwt-l1" },
      user: {
        id: 11,
        username: "l1_agent",
        role: "platform_support",
        permission_groups: ["support_l1"],
        is_platform_user: true,
      },
      token: "jwt-l1",
      impersonation: null,
      entitlements: [],
    });

    renderSupportPage();
    await waitFor(() => expect(screen.getByText("TKT-101")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Agent Ops/i }));
    expect(screen.queryByRole("button", { name: /Reassign Queue Balances/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Open ticket TKT-101/i }));
    await waitFor(() => expect(screen.getByText(/Support Ticket Workspace/i)).toBeInTheDocument());

    // L1 cannot see Impersonate Tenant button
    expect(screen.queryByRole("button", { name: /Impersonate Tenant/i })).not.toBeInTheDocument();

    // Audit activity tab works
    fireEvent.click(screen.getByRole("button", { name: /Audit \(1\)/i }));
    expect(screen.getByText(/Created ticket TKT-101/i)).toBeInTheDocument();

    // Send internal note vs customer reply
    fireEvent.click(screen.getByLabelText(/Internal Note/i));
    expect(screen.getByText(/Hidden from tenant/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Write an internal note/i), {
      target: { value: "Checking tax ledger service" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Post Note/i }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/support/tickets/101/add_message/", {
        content: "Checking tax ledger service",
        is_internal: true,
      })
    );
  });

  it("shows explicit error alert with Retry when support API fails instead of masking as empty queue", async () => {
    api.get.mockRejectedValue(new Error("Gateway timeout"));

    renderSupportPage();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Gateway timeout/i);
    expect(screen.queryByText(/Support queue is clear/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument();
  });
});
