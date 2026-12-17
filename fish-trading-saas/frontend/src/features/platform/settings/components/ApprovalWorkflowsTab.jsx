import React, { useState } from "react";
import { Check, Edit2, Plus, Power, Shield, Trash2, X } from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import { formatINR } from "@/utils/currency";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const WORKFLOW_MODULES = [
  { value: "purchase", label: "Purchase" },
  { value: "sales", label: "Sales" },
  { value: "payment", label: "Payment" },
  { value: "inventory", label: "Inventory" },
];

const WORKFLOW_ACTIONS = [
  { value: "create", label: "Create" },
  { value: "edit", label: "Edit" },
  { value: "delete", label: "Delete" },
  { value: "approve", label: "Approve" },
];

const APPROVER_ROLES = [
  { value: "tenant_admin", label: "Tenant Admin" },
  { value: "branch_manager", label: "Branch Manager" },
  { value: "finance_manager", label: "Finance Manager" },
  { value: "accountant", label: "Accountant" },
  { value: "purchase_manager", label: "Purchase Manager" },
  { value: "supervisor", label: "Supervisor" },
];

export default function ApprovalWorkflowsTab({
  workflows = [],
  records = [],
  canEdit = false,
  onCreateWorkflow,
  onUpdateWorkflow,
  onDeleteWorkflow,
  onApproveRecord,
  onRejectRecord,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    module: "purchase",
    action: "create",
    threshold_amount: "",
    required_roles: ["tenant_admin"],
    is_active: true,
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [decisionTarget, setDecisionTarget] = useState(null); // { record, type: 'approve' | 'reject' }
  const [decisionComment, setDecisionComment] = useState("");

  const openCreate = () => {
    setEditing(null);
    setForm({
      module: "purchase",
      action: "create",
      threshold_amount: "",
      required_roles: ["tenant_admin"],
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (wf) => {
    setEditing(wf);
    setForm({
      module: wf.module || "purchase",
      action: wf.action || "create",
      threshold_amount: wf.threshold_amount ?? "",
      required_roles: Array.isArray(wf.required_roles) ? wf.required_roles : [],
      is_active: wf.is_active !== false,
    });
    setModalOpen(true);
  };

  const toggleRole = (roleKey) => {
    setForm((prev) => {
      const exists = prev.required_roles.includes(roleKey);
      return {
        ...prev,
        required_roles: exists
          ? prev.required_roles.filter((r) => r !== roleKey)
          : [...prev.required_roles, roleKey],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        module: form.module,
        action: form.action,
        threshold_amount: form.threshold_amount === "" ? null : Number(form.threshold_amount),
        required_roles: form.required_roles,
        is_active: form.is_active,
      };
      if (editing) {
        await onUpdateWorkflow(editing.id, payload);
      } else {
        await onCreateWorkflow(payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDecision = async () => {
    if (!decisionTarget) return;
    const { record, type } = decisionTarget;
    setDecisionTarget(null);
    if (type === "approve") {
      await onApproveRecord(record.id, decisionComment);
    } else {
      await onRejectRecord(record.id, decisionComment);
    }
    setDecisionComment("");
  };

  const pendingRecords = records.filter((r) => r.status === "pending");

  return (
    <div className="space-y-6">
      {/* Workflows Table */}
      <Card className="p-6 space-y-5" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Shield size={18} className="text-gold" />
              Approval Workflows
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Define multi-role approval thresholds before high-value purchases, sales, or settlements finalize.
            </p>
          </div>
          {canEdit && (
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus size={14} />
              Add Workflow Rule
            </Button>
          )}
        </div>

        {workflows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-bgSecondary/20 p-10 text-center space-y-2">
            <Shield size={24} className="mx-auto text-textSecondary/60" />
            <p className="text-sm font-semibold text-textPrimary">No approval workflows configured</p>
            <p className="text-xs text-textSecondary">
              Create a rule to enforce supervisor sign-off on transactions above your chosen threshold.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-tableHeader border-b border-border text-[11px] uppercase tracking-wider text-textSecondary">
                  <tr>
                    <th className="py-3 px-4 font-bold">Module & Action</th>
                    <th className="py-3 px-4 font-bold">Threshold Amount</th>
                    <th className="py-3 px-4 font-bold">Assigned Approvers</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {workflows.map((wf) => (
                    <tr key={wf.id} className="hover:bg-hover/40 transition-colors">
                      <td className="py-3.5 px-4 font-bold capitalize text-textPrimary">
                        {wf.module} — <span className="text-textSecondary font-medium">{wf.action}</span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-textPrimary">
                        {wf.threshold_amount != null
                          ? formatINR(wf.threshold_amount)
                          : "All transactions"}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {(wf.required_roles || []).length === 0 ? (
                            <span className="text-xs text-textSecondary">Any Tenant Admin</span>
                          ) : (
                            wf.required_roles.map((r) => (
                              <Badge key={r} status="default">
                                {String(r).replace(/_/g, " ")}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge status={wf.is_active ? "success" : "default"}>
                          {wf.is_active ? "Active" : "Paused"}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-1">
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(wf)}
                              aria-label={`Edit ${wf.module} workflow`}
                              className="p-2 rounded-lg text-textSecondary hover:text-gold hover:bg-goldSoft transition-colors"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateWorkflow(wf.id, { is_active: !wf.is_active })}
                              aria-label={wf.is_active ? "Pause workflow" : "Enable workflow"}
                              className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition-colors"
                            >
                              <Power size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(wf)}
                              aria-label={`Delete ${wf.module} workflow`}
                              className="p-2 rounded-lg text-textSecondary hover:text-danger hover:bg-danger/10 transition-colors"
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden space-y-3">
              {workflows.map((wf) => (
                <div key={wf.id} className="rounded-xl border border-border bg-bgSecondary/30 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm capitalize text-textPrimary">
                      {wf.module} ({wf.action})
                    </span>
                    <Badge status={wf.is_active ? "success" : "default"}>
                      {wf.is_active ? "Active" : "Paused"}
                    </Badge>
                  </div>
                  <p className="text-xs text-textSecondary">
                    Threshold:{" "}
                    {wf.threshold_amount != null ? formatINR(wf.threshold_amount) : "All transactions"}
                  </p>
                  {canEdit && (
                    <div className="flex justify-end gap-2 pt-2 border-t border-border">
                      <Button type="button" variant="outline" size="sm" onClick={() => openEdit(wf)}>
                        Edit
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* Approval Queue */}
      <Card className="p-6 space-y-4" hoverEffect={false}>
        <div className="flex items-center justify-between border-b border-border pb-3.5">
          <div>
            <h4 className="text-base font-bold text-textPrimary">Approval Requests Queue</h4>
            <p className="text-xs text-textSecondary mt-0.5">
              Pending workflow requests cannot be bypassed until approved or rejected.
            </p>
          </div>
          <Badge status={pendingRecords.length > 0 ? "pending" : "default"}>
            {pendingRecords.length} Pending
          </Badge>
        </div>

        {records.length === 0 ? (
          <p className="text-xs text-textSecondary py-4 text-center">
            No approval records have been logged in this workspace.
          </p>
        ) : (
          <div className="space-y-2.5">
            {records.slice(0, 10).map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-bgSecondary/30 px-4 py-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      status={
                        rec.status === "approved"
                          ? "success"
                          : rec.status === "rejected"
                          ? "danger"
                          : "pending"
                      }
                    >
                      {rec.status}
                    </Badge>
                    <span className="font-bold text-textPrimary">
                      {rec.content_type} #{rec.object_id}
                    </span>
                    <span className="text-textSecondary">by {rec.requester_name || "Staff"}</span>
                  </div>
                  {rec.comments && <p className="text-textSecondary">{rec.comments}</p>}
                </div>

                {canEdit && rec.status === "pending" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setDecisionTarget({ record: rec, type: "approve" })}
                    >
                      <Check size={13} />
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => setDecisionTarget({ record: rec, type: "reject" })}
                    >
                      <X size={13} />
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Create / Edit Workflow Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Approval Workflow" : "Create Approval Workflow"}</DialogTitle>
            <DialogDescription>
              Specify the module, action, optional currency threshold, and authorized approver roles.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="wf-module" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Module
                </label>
                <select
                  id="wf-module"
                  value={form.module}
                  onChange={(e) => setForm((p) => ({ ...p, module: e.target.value }))}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  {WORKFLOW_MODULES.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="wf-action" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Action
                </label>
                <select
                  id="wf-action"
                  value={form.action}
                  onChange={(e) => setForm((p) => ({ ...p, action: e.target.value }))}
                  className="w-full h-11 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary"
                >
                  {WORKFLOW_ACTIONS.map((a) => (
                    <option key={a.value} value={a.value}>{a.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="wf-thresh" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Threshold Amount (Optional)
              </label>
              <Input
                id="wf-thresh"
                type="number"
                min={0}
                step="0.01"
                value={form.threshold_amount}
                onChange={(e) => setForm((p) => ({ ...p, threshold_amount: e.target.value }))}
                placeholder="Leave blank to apply to all amounts"
              />
            </div>

            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Required Approver Roles
              </span>
              <div className="grid grid-cols-2 gap-2">
                {APPROVER_ROLES.map((r) => (
                  <label
                    key={r.value}
                    className="flex items-center gap-2 rounded-lg border border-border bg-bgSecondary/30 px-3 py-2 text-xs text-textPrimary cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={form.required_roles.includes(r.value)}
                      onChange={() => toggleRole(r.value)}
                      className="h-4 w-4 accent-primary"
                    />
                    {r.label}
                  </label>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-textPrimary cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
              Workflow rule is active
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing ? "Save Rule" : "Create Rule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Approve / Reject Modal */}
      <Dialog
        open={Boolean(decisionTarget)}
        onOpenChange={() => {
          setDecisionTarget(null);
          setDecisionComment("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.type === "approve" ? "Approve Request?" : "Reject Request?"}
            </DialogTitle>
            <DialogDescription>
              {decisionTarget?.record?.content_type} #{decisionTarget?.record?.object_id}
            </DialogDescription>
          </DialogHeader>
          <div>
            <label htmlFor="wf-decision-comment" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
              Review Notes (Optional)
            </label>
            <Input
              id="wf-decision-comment"
              value={decisionComment}
              onChange={(e) => setDecisionComment(e.target.value)}
              placeholder="Add reason or remarks"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDecisionTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={decisionTarget?.type === "reject" ? "danger" : "primary"}
              onClick={handleConfirmDecision}
            >
              {decisionTarget?.type === "approve" ? "Confirm Approval" : "Confirm Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Workflow Rule?"
        description="Workflows with pending approval requests cannot be deleted."
        confirmLabel="Delete"
        onConfirm={async () => {
          const t = deleteTarget;
          setDeleteTarget(null);
          if (t) await onDeleteWorkflow(t.id);
        }}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </div>
  );
}
