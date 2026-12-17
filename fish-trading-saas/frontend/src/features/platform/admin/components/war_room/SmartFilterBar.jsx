import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, RotateCcw, Search, ShieldAlert, Tag, UserCheck, X } from "lucide-react";

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "new", label: "New" },
  { value: "assigned", label: "Assigned" },
  { value: "in_progress", label: "In Progress" },
  { value: "waiting_for_customer", label: "Waiting for Customer" },
  { value: "waiting_internal", label: "Waiting Internal" },
  { value: "escalated", label: "Escalated (All)" },
  { value: "escalated_l1", label: "Escalated L1" },
  { value: "escalated_l2", label: "Escalated L2" },
  { value: "escalated_l3", label: "Escalated L3" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

const PRIORITY_OPTIONS = [
  { value: "", label: "All Priorities" },
  { value: "critical", label: "Urgent (Critical)" },
  { value: "high", label: "High" },
  { value: "medium", label: "Normal (Medium)" },
  { value: "low", label: "Low" },
];

const CATEGORY_OPTIONS = [
  { value: "", label: "All Categories" },
  { value: "technical", label: "Technical Issue" },
  { value: "billing", label: "Billing" },
  { value: "trading", label: "Trading" },
  { value: "voice", label: "Voice Assistant" },
  { value: "staff", label: "Staff & Permissions" },
  { value: "branch", label: "Branch Operations" },
  { value: "feature", label: "Feature Request" },
  { value: "bug", label: "Bug Report" },
  { value: "security", label: "Security Issue" },
];

export function SmartFilterBar({ filters, setFilters, agents = [], totalShown = 0, totalLoaded = 0 }) {
  const [localSearch, setLocalSearch] = useState(filters?.search || "");
  const searchInputRef = useRef(null);

  // Sync external clear-all reset into local controlled input
  useEffect(() => {
    setLocalSearch(filters?.search || "");
  }, [filters?.search]);

  // Debounce typing and only update filters when value actually changed
  useEffect(() => {
    const trimmed = localSearch;
    if (trimmed === (filters?.search || "")) return;
    const timer = setTimeout(() => {
      setFilters((prev) => ({ ...prev, search: trimmed }));
    }, 350);
    return () => clearTimeout(timer);
  }, [localSearch, filters?.search, setFilters]);

  // Keyboard shortcut Ctrl+K / Cmd+K focuses the filter search field
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        // Defer to global header search only if outside support search; allow focus inside support page
        if (document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const hasActiveFilters = Boolean(
    filters?.search ||
      filters?.status ||
      filters?.priority ||
      filters?.category ||
      filters?.assignee ||
      filters?.is_escalated === "true" ||
      filters?.sla_breached === "true"
  );

  const handleClearAll = () => {
    setLocalSearch("");
    setFilters({
      search: "",
      status: "",
      priority: "",
      category: "",
      assignee: "",
      is_escalated: "",
      sla_breached: "",
    });
  };

  const activeChips = [];
  if (filters?.search) activeChips.push({ key: "search", label: `Search: "${filters.search}"` });
  if (filters?.status) activeChips.push({ key: "status", label: `Status: ${filters.status.replace(/_/g, " ")}` });
  if (filters?.priority) activeChips.push({ key: "priority", label: `Priority: ${filters.priority}` });
  if (filters?.category) activeChips.push({ key: "category", label: `Category: ${filters.category}` });
  if (filters?.assignee) {
    const agentMatch = agents.find((a) => String(a.id) === String(filters.assignee));
    const assigneeLabel =
      filters.assignee === "unassigned"
        ? "Unassigned"
        : filters.assignee === "me"
        ? "Assigned to Me"
        : agentMatch?.name || `Agent #${filters.assignee}`;
    activeChips.push({ key: "assignee", label: `Assignee: ${assigneeLabel}` });
  }
  if (filters?.is_escalated === "true") activeChips.push({ key: "is_escalated", label: "Escalated Only" });
  if (filters?.sla_breached === "true") activeChips.push({ key: "sla_breached", label: "SLA Breached" });

  return (
    <section
      aria-label="Ticket filters"
      className="rounded-xl border border-adminBorder bg-adminCard px-4 py-3 space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Unified Search */}
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-adminMuted pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="Search tickets by ID, subject, tenant, or agent"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search ID, subject, tenant, or agent..."
            className="w-full h-9 rounded-lg border border-adminBorder bg-adminInput pl-9 pr-8 text-xs text-adminText placeholder:text-adminMuted focus:outline-none focus:border-adminAccentStrong"
          />
          {localSearch && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => {
                setLocalSearch("");
                updateFilter("search", "");
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-adminMuted hover:text-adminText p-0.5 rounded"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Status Select */}
        <select
          aria-label="Filter by status"
          value={filters?.status || ""}
          onChange={(e) => updateFilter("status", e.target.value)}
          className={clsx(
            "h-9 rounded-lg border bg-adminInput px-2.5 text-xs font-medium text-adminText focus:outline-none focus:border-adminAccentStrong cursor-pointer",
            filters?.status ? "border-adminAccentStrong text-adminAccentStrong" : "border-adminBorder"
          )}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-adminCard text-adminText">
              {opt.label}
            </option>
          ))}
        </select>

        {/* Priority Select */}
        <select
          aria-label="Filter by priority"
          value={filters?.priority || ""}
          onChange={(e) => updateFilter("priority", e.target.value)}
          className={clsx(
            "h-9 rounded-lg border bg-adminInput px-2.5 text-xs font-medium text-adminText focus:outline-none focus:border-adminAccentStrong cursor-pointer",
            filters?.priority ? "border-adminAccentStrong text-adminAccentStrong" : "border-adminBorder"
          )}
        >
          {PRIORITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-adminCard text-adminText">
              {opt.label}
            </option>
          ))}
        </select>

        {/* Category Select */}
        <div className="relative flex items-center">
          <Tag size={12} className="absolute left-2.5 text-adminMuted pointer-events-none" />
          <select
            aria-label="Filter by category"
            value={filters?.category || ""}
            onChange={(e) => updateFilter("category", e.target.value)}
            className={clsx(
              "h-9 rounded-lg border bg-adminInput pl-7 pr-2.5 text-xs font-medium text-adminText focus:outline-none focus:border-adminAccentStrong cursor-pointer",
              filters?.category ? "border-adminAccentStrong text-adminAccentStrong" : "border-adminBorder"
            )}
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-adminCard text-adminText">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Assignee Select */}
        <div className="relative flex items-center">
          <UserCheck size={12} className="absolute left-2.5 text-adminMuted pointer-events-none" />
          <select
            aria-label="Filter by assignee"
            value={filters?.assignee || ""}
            onChange={(e) => updateFilter("assignee", e.target.value)}
            className={clsx(
              "h-9 rounded-lg border bg-adminInput pl-7 pr-2.5 text-xs font-medium text-adminText focus:outline-none focus:border-adminAccentStrong cursor-pointer",
              filters?.assignee ? "border-adminAccentStrong text-adminAccentStrong" : "border-adminBorder"
            )}
          >
            <option value="" className="bg-adminCard text-adminText">All Assignees</option>
            <option value="unassigned" className="bg-adminCard text-adminText">Unassigned</option>
            <option value="me" className="bg-adminCard text-adminText">Assigned to Me</option>
            {agents.map((a) => (
              <option key={a.id} value={String(a.id)} className="bg-adminCard text-adminText">
                {a.name} ({a.role})
              </option>
            ))}
          </select>
        </div>

        {/* Toggle Chips */}
        <button
          type="button"
          aria-pressed={filters?.is_escalated === "true"}
          onClick={() => updateFilter("is_escalated", filters?.is_escalated === "true" ? "" : "true")}
          className={clsx(
            "h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
            filters?.is_escalated === "true"
              ? "border-adminWarning/50 bg-adminWarning/15 text-adminWarning"
              : "border-adminBorder bg-adminInput text-adminMuted hover:text-adminText hover:bg-adminElevated"
          )}
        >
          <ShieldAlert size={13} />
          <span>Escalated Only</span>
        </button>

        <button
          type="button"
          aria-pressed={filters?.sla_breached === "true"}
          onClick={() => updateFilter("sla_breached", filters?.sla_breached === "true" ? "" : "true")}
          className={clsx(
            "h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
            filters?.sla_breached === "true"
              ? "border-adminDanger/50 bg-adminDanger/15 text-adminDanger"
              : "border-adminBorder bg-adminInput text-adminMuted hover:text-adminText hover:bg-adminElevated"
          )}
        >
          <AlertTriangle size={13} />
          <span>SLA Breached</span>
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearAll}
            className="h-9 px-3 rounded-lg border border-adminBorder bg-adminElevated hover:bg-adminHover text-xs font-semibold text-adminText inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>Clear All</span>
          </button>
        )}
      </div>

      {/* Active filter indicators & count */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-adminMuted pt-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>
            Showing <strong className="text-adminText font-mono">{totalShown}</strong> ticket{totalShown === 1 ? "" : "s"}
            {hasActiveFilters && totalLoaded > totalShown ? ` (filtered from ${totalLoaded})` : ""}
          </span>
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                if (chip.key === "search") setLocalSearch("");
                updateFilter(chip.key, "");
              }}
              className="inline-flex items-center gap-1 rounded-md border border-adminAccent/35 bg-adminAccentSoft px-2 py-0.5 text-[10px] font-semibold text-adminAccentStrong hover:bg-adminAccent/20 transition-colors cursor-pointer"
            >
              <span>{chip.label}</span>
              <X size={10} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
