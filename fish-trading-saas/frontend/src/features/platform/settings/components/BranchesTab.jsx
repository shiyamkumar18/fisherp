import React, { useMemo, useState } from "react";
import { Building2, Edit2, Eye, MapPin, Phone, Plus, Power, Search, Trash2, Users } from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import Badge from "@/components/ui/Badge";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function BranchesTab({
  branches = [],
  orgStaff = [],
  canEdit = false,
  onCreate,
  onUpdate,
  onDelete,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: "",
    code: "",
    address: "",
    contact_phone: "",
    is_active: true,
  });
  const [saving, setSaving] = useState(false);
  const [detailBranch, setDetailBranch] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (statusFilter === "active" && !b.is_active) return false;
      if (statusFilter === "inactive" && b.is_active) return false;
      if (!q) return true;
      return (
        String(b.name || "").toLowerCase().includes(q) ||
        String(b.code || "").toLowerCase().includes(q) ||
        String(b.address || "").toLowerCase().includes(q)
      );
    });
  }, [branches, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", code: "", address: "", contact_phone: "", is_active: true });
    setModalOpen(true);
  };

  const openEdit = (branch) => {
    setEditing(branch);
    setForm({
      name: branch.name || "",
      code: branch.code || "",
      address: branch.address || "",
      contact_phone: branch.contact_phone || "",
      is_active: branch.is_active !== false,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await onUpdate(editing.id, form);
      } else {
        await onCreate(form);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const detailStaff = useMemo(() => {
    if (!detailBranch) return [];
    return orgStaff.filter((s) => s.branch === detailBranch.id);
  }, [detailBranch, orgStaff]);

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-5" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Building2 size={18} className="text-gold" />
              Branches & Locations
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Manage harbor depots, wholesale market counters, and cold-storage hubs.
            </p>
          </div>
          {canEdit && (
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus size={14} />
              Add Branch
            </Button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textSecondary pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by branch name, code, or address..."
              className="h-10 pl-9 text-sm"
              aria-label="Search branches"
            />
          </div>
          <select
            aria-label="Filter branches by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-border bg-input text-sm text-textPrimary sm:w-44"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-bgSecondary/20 p-10 text-center space-y-2">
            <Building2 size={24} className="mx-auto text-textSecondary/60" />
            <p className="text-sm font-semibold text-textPrimary">No branches configured</p>
            <p className="text-xs text-textSecondary">
              Add a branch to track multi-location trading operations and staff assignments.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-tableHeader border-b border-border text-[11px] uppercase tracking-wider text-textSecondary">
                  <tr>
                    <th className="py-3 px-4 font-bold">Branch</th>
                    <th className="py-3 px-4 font-bold">Code</th>
                    <th className="py-3 px-4 font-bold">Contact & Address</th>
                    <th className="py-3 px-4 font-bold">Assigned Staff</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((branch) => {
                    const count =
                      typeof branch.staff_count === "number"
                        ? branch.staff_count
                        : orgStaff.filter((s) => s.branch === branch.id).length;
                    return (
                      <tr key={branch.id} className="hover:bg-hover/40 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-textPrimary">{branch.name}</td>
                        <td className="py-3.5 px-4 font-mono text-xs text-textSecondary">
                          {branch.code || "—"}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-textSecondary max-w-xs">
                          <div className="truncate">{branch.address || "No address"}</div>
                          {branch.contact_phone && (
                            <div className="text-textPrimary mt-0.5">{branch.contact_phone}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => setDetailBranch(branch)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold hover:underline cursor-pointer"
                          >
                            <Users size={13} />
                            {count} {count === 1 ? "member" : "members"}
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge status={branch.is_active ? "success" : "default"}>
                            {branch.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => setDetailBranch(branch)}
                            aria-label={`View ${branch.name}`}
                            className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition-colors"
                          >
                            <Eye size={15} />
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(branch)}
                                aria-label={`Edit ${branch.name}`}
                                className="p-2 rounded-lg text-textSecondary hover:text-gold hover:bg-goldSoft transition-colors"
                              >
                                <Edit2 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdate(branch.id, { is_active: !branch.is_active })}
                                aria-label={branch.is_active ? `Deactivate ${branch.name}` : `Activate ${branch.name}`}
                                className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition-colors"
                              >
                                <Power size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(branch)}
                                aria-label={`Delete ${branch.name}`}
                                className="p-2 rounded-lg text-textSecondary hover:text-danger hover:bg-danger/10 transition-colors"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden space-y-3">
              {filtered.map((branch) => {
                const count =
                  typeof branch.staff_count === "number"
                    ? branch.staff_count
                    : orgStaff.filter((s) => s.branch === branch.id).length;
                return (
                  <div key={branch.id} className="rounded-xl border border-border bg-bgSecondary/30 p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-textPrimary">
                          {branch.name} {branch.code ? `(${branch.code})` : ""}
                        </p>
                        <p className="text-xs text-textSecondary mt-0.5">{branch.address || "No address"}</p>
                      </div>
                      <Badge status={branch.is_active ? "success" : "default"}>
                        {branch.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
                      <span className="text-textSecondary">{count} staff assigned</span>
                      <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setDetailBranch(branch)}>
                          Details
                        </Button>
                        {canEdit && (
                          <Button type="button" variant="outline" size="sm" onClick={() => openEdit(branch)}>
                            Edit
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* Add / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Branch" : "Add Branch"}</DialogTitle>
            <DialogDescription>
              Configure branch name, short code, address, and local contact phone.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="br-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Branch Name *
                </label>
                <Input
                  id="br-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Kasimedu Wharf"
                />
              </div>
              <div>
                <label htmlFor="br-code" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                  Code
                </label>
                <Input
                  id="br-code"
                  value={form.code}
                  onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="KSM-01"
                />
              </div>
            </div>
            <div>
              <label htmlFor="br-phone" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Contact Phone
              </label>
              <Input
                id="br-phone"
                value={form.contact_phone}
                onChange={(e) => setForm((p) => ({ ...p, contact_phone: e.target.value }))}
                placeholder="Branch phone number"
              />
            </div>
            <div>
              <label htmlFor="br-address" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Address
              </label>
              <Input
                id="br-address"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="Harbor pier or cold storage location"
              />
            </div>
            <label className="flex items-center gap-2.5 text-sm text-textPrimary cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
              Branch is active
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing ? "Save Branch" : "Create Branch"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Branch Details Modal */}
      <Dialog open={Boolean(detailBranch)} onOpenChange={() => setDetailBranch(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{detailBranch?.name}</DialogTitle>
            <DialogDescription>
              {detailBranch?.code ? `Branch Code: ${detailBranch.code}` : "Branch location summary"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-2 text-textSecondary">
              <MapPin size={15} className="text-gold shrink-0 mt-0.5" />
              <span>{detailBranch?.address || "No address recorded"}</span>
            </div>
            <div className="flex items-center gap-2 text-textSecondary">
              <Phone size={15} className="text-gold shrink-0" />
              <span>{detailBranch?.contact_phone || "No contact phone"}</span>
            </div>
            <div className="border-t border-border pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-textSecondary mb-2">
                Assigned Staff ({detailStaff.length})
              </p>
              {detailStaff.length === 0 ? (
                <p className="text-xs text-textSecondary">No staff profiles assigned yet.</p>
              ) : (
                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                  {detailStaff.map((s) => (
                    <li key={s.id} className="flex items-center justify-between text-xs bg-bgSecondary/40 px-3 py-2 rounded-lg">
                      <span className="font-semibold text-textPrimary">{s.user?.username || `Staff #${s.id}`}</span>
                      <Badge status={s.status === "active" ? "success" : "pending"}>{s.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setDetailBranch(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Branch?"
        description={`Delete "${deleteTarget?.name}"? Branches with assigned staff cannot be deleted until staff are reassigned.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) await onDelete(target.id);
        }}
        onCancel={() => setDeleteTarget(null)}
        danger
      />
    </div>
  );
}
