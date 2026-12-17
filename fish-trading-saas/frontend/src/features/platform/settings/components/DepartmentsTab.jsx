import React, { useMemo, useState } from "react";
import { Edit2, Network, Plus, Power, Search, Trash2, Users } from "lucide-react";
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

export default function DepartmentsTab({
  departments = [],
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
  const [form, setForm] = useState({ name: "", description: "", is_active: true });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [staffViewDept, setStaffViewDept] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((dept) => {
      if (statusFilter === "active" && !dept.is_active) return false;
      if (statusFilter === "inactive" && dept.is_active) return false;
      if (!q) return true;
      return (
        String(dept.name || "").toLowerCase().includes(q) ||
        String(dept.description || "").toLowerCase().includes(q)
      );
    });
  }, [departments, search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", description: "", is_active: true });
    setModalOpen(true);
  };

  const openEdit = (dept) => {
    setEditing(dept);
    setForm({
      name: dept.name || "",
      description: dept.description || "",
      is_active: dept.is_active !== false,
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

  const assignedToViewed = useMemo(() => {
    if (!staffViewDept) return [];
    return orgStaff.filter((s) => s.department === staffViewDept.id);
  }, [staffViewDept, orgStaff]);

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-5" hoverEffect={false}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2 text-textPrimary">
              <Network size={18} className="text-gold" />
              Departments
            </h3>
            <p className="text-xs text-textSecondary mt-1">
              Organize auction, procurement, cold storage, and finance teams across your business.
            </p>
          </div>
          {canEdit && (
            <Button type="button" size="sm" onClick={openCreate}>
              <Plus size={14} />
              Add Department
            </Button>
          )}
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-textSecondary pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search departments..."
              className="h-10 pl-9 text-sm"
              aria-label="Search departments"
            />
          </div>
          <select
            aria-label="Filter departments by status"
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
            <Network size={24} className="mx-auto text-textSecondary/60" />
            <p className="text-sm font-semibold text-textPrimary">No departments found</p>
            <p className="text-xs text-textSecondary">
              Create your first department to group staff members by operational function.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-tableHeader border-b border-border text-[11px] uppercase tracking-wider text-textSecondary">
                  <tr>
                    <th className="py-3 px-4 font-bold">Department</th>
                    <th className="py-3 px-4 font-bold">Description</th>
                    <th className="py-3 px-4 font-bold">Assigned Staff</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold">Created</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((dept) => {
                    const count =
                      typeof dept.staff_count === "number"
                        ? dept.staff_count
                        : orgStaff.filter((s) => s.department === dept.id).length;
                    return (
                      <tr key={dept.id} className="hover:bg-hover/40 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-textPrimary">{dept.name}</td>
                        <td className="py-3.5 px-4 text-xs text-textSecondary max-w-xs truncate">
                          {dept.description || "—"}
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => setStaffViewDept(dept)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold hover:underline cursor-pointer"
                          >
                            <Users size={13} />
                            {count} {count === 1 ? "member" : "members"}
                          </button>
                        </td>
                        <td className="py-3.5 px-4">
                          <Badge status={dept.is_active ? "success" : "default"}>
                            {dept.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-textSecondary">
                          {dept.created_at ? new Date(dept.created_at).toLocaleDateString() : "—"}
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-1">
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(dept)}
                                aria-label={`Edit ${dept.name}`}
                                className="p-2 rounded-lg text-textSecondary hover:text-gold hover:bg-goldSoft transition-colors"
                              >
                                <Edit2 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdate(dept.id, { is_active: !dept.is_active })}
                                aria-label={dept.is_active ? `Deactivate ${dept.name}` : `Activate ${dept.name}`}
                                title={dept.is_active ? "Deactivate" : "Activate"}
                                className="p-2 rounded-lg text-textSecondary hover:text-textPrimary hover:bg-hover transition-colors"
                              >
                                <Power size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(dept)}
                                aria-label={`Delete ${dept.name}`}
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

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {filtered.map((dept) => {
                const count =
                  typeof dept.staff_count === "number"
                    ? dept.staff_count
                    : orgStaff.filter((s) => s.department === dept.id).length;
                return (
                  <div key={dept.id} className="rounded-xl border border-border bg-bgSecondary/30 p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-textPrimary">{dept.name}</p>
                        <p className="text-xs text-textSecondary mt-0.5">{dept.description || "No description"}</p>
                      </div>
                      <Badge status={dept.is_active ? "success" : "default"}>
                        {dept.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
                      <button
                        type="button"
                        onClick={() => setStaffViewDept(dept)}
                        className="text-gold font-semibold"
                      >
                        {count} staff assigned
                      </button>
                      {canEdit && (
                        <div className="flex items-center gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => openEdit(dept)}>
                            Edit
                          </Button>
                          <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(dept)}>
                            Delete
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Department" : "Create Department"}</DialogTitle>
            <DialogDescription>
              Define a department name and operational summary for your organization.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="dept-name" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Department Name *
              </label>
              <Input
                id="dept-name"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Harbor Procurement"
              />
            </div>
            <div>
              <label htmlFor="dept-desc" className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-textSecondary">
                Description
              </label>
              <Input
                id="dept-desc"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Scope and responsibilities"
              />
            </div>
            <label className="flex items-center gap-2.5 text-sm text-textPrimary cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                className="h-4 w-4 accent-primary"
              />
              Department is active
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editing ? "Save Department" : "Create Department"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View Assigned Staff Modal */}
      <Dialog open={Boolean(staffViewDept)} onOpenChange={() => setStaffViewDept(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{staffViewDept?.name} — Assigned Staff</DialogTitle>
            <DialogDescription>
              Members currently mapped to this department via organization staff profiles.
            </DialogDescription>
          </DialogHeader>
          {assignedToViewed.length === 0 ? (
            <p className="text-sm text-textSecondary py-4">
              No staff profiles are currently assigned to this department.
            </p>
          ) : (
            <ul className="space-y-2 max-h-60 overflow-y-auto">
              {assignedToViewed.map((item) => (
                <li key={item.id} className="rounded-xl border border-border bg-bgSecondary/40 px-3.5 py-2.5 text-sm flex items-center justify-between">
                  <span className="font-semibold text-textPrimary">
                    {item.user?.username || `Staff #${item.id}`}
                  </span>
                  <Badge status={item.status === "active" ? "success" : "pending"}>
                    {item.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" onClick={() => setStaffViewDept(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Department?"
        description={`Delete "${deleteTarget?.name}"? Departments with assigned staff cannot be deleted until members are reassigned.`}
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
