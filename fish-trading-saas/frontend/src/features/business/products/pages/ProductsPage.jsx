import React, { useEffect, useState, useMemo } from "react";
import {
  Package, Plus, Search, Tag, Settings,
  Layers, Info, AlertTriangle, Trash2, CheckCircle, HelpCircle,
  TrendingUp, Download, X, SlidersHorizontal, Image as ImageIcon,
  Archive, Copy, MoreHorizontal, Activity, ArrowRight, Eye
} from "lucide-react";
import Card from "@/components/ui/card";
import Input from "@/components/ui/input";
import Button from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  fetchFishTypes,
  fetchFishDetail,
  createFishType,
  updateFishType,
  deleteProduct,
  fetchFishCategories,
  createFishCategory,
} from "@/services/productService";
import { useToast } from "@/components/shared/toast-provider";
import { usePermission } from "@/hooks/usePermission";
import { DataTable } from "@/components/shared/data-table";
import { formatINR } from "@/utils/currency";

const UNIT_OPTIONS = [
  { value: "kg", label: "Kilogram (KG)" },
  { value: "box", label: "Box" },
  { value: "piece", label: "Piece" },
  { value: "bucket", label: "Bucket" },
  { value: "tonne", label: "Tonne" },
];

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

export default function ProductsPage() {
  const [fishCatalog, setFishCatalog] = useState([]);
  const [fishCategories, setFishCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const { push: toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const { canEditForm, canDelete } = usePermission();
  const isEditable = canEditForm("catalog");

  // Form states
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("active");
  const [unitType, setUnitType] = useState("box");
  const [boxWeight, setBoxWeight] = useState("20");
  const [minPrice, setMinPrice] = useState("");
  const [avgPrice, setAvgPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  // Quick Category creation state inside modal
  const [showQuickCategory, setShowQuickCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryType, setNewCategoryType] = useState("saltwater");
  const [creatingCategory, setCreatingCategory] = useState(false);

  // Advanced Filters
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    category: "all",
    status: "all",
    unit: "all",
    weight: "all"
  });
  const [sort, setSort] = useState({ key: "name", direction: "asc" });
  const [page, setPage] = useState(1);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const loadCatalog = async () => {
    setLoading(true);
    setError("");
    try {
      const [data, cats] = await Promise.all([
        fetchFishTypes(),
        fetchFishCategories().catch(() => []),
      ]);
      setFishCatalog(data);
      setFishCategories(cats);
    } catch (e) {
      setError(e.message);
      toast({ message: e?.message || "Failed to load product catalog.", variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  const resetForm = (defaultCategoryId = "") => {
    setEditingProductId(null);
    setName("");
    setCategory(defaultCategoryId);
    setStatus("active");
    setUnitType("box");
    setBoxWeight("20");
    setMinPrice("");
    setAvgPrice("");
    setMaxPrice("");
    setShowQuickCategory(false);
    setNewCategoryName("");
    setNewCategoryType("saltwater");
  };

  const handleOpenAdd = () => {
    const firstCatId = fishCategories[0]?.id ? String(fishCategories[0].id) : "";
    resetForm(firstCatId);
    setShowQuickCategory(fishCategories.length === 0);
    setModalOpen(true);
  };

  const populateFormFromProduct = (product, asDuplicate = false) => {
    setEditingProductId(asDuplicate ? null : product.id);
    setName(asDuplicate ? `${product.name} (Copy)` : (product.name || ""));
    setCategory(product.category ? String(product.category) : (fishCategories[0]?.id ? String(fishCategories[0].id) : ""));
    setStatus(product.is_active === false ? "inactive" : "active");
    setUnitType(product.unit_type || "box");
    setBoxWeight(product.box_weight_kg ? String(product.box_weight_kg) : "20");
    setMinPrice(product.min_price_per_kg != null && Number(product.min_price_per_kg) > 0 ? String(product.min_price_per_kg) : "");
    setAvgPrice(product.avg_price_per_kg != null && Number(product.avg_price_per_kg) > 0 ? String(product.avg_price_per_kg) : "");
    setMaxPrice(product.max_price_per_kg != null && Number(product.max_price_per_kg) > 0 ? String(product.max_price_per_kg) : "");
    setShowQuickCategory(false);
    setModalOpen(true);
  };

  const handleOpenEdit = async (row) => {
    try {
      const full = await fetchFishDetail(row.id);
      populateFormFromProduct({ ...row, ...full }, false);
    } catch {
      populateFormFromProduct(row, false);
    }
  };

  const handleOpenDuplicate = async (row) => {
    try {
      const full = await fetchFishDetail(row.id);
      populateFormFromProduct({ ...row, ...full }, true);
    } catch {
      populateFormFromProduct(row, true);
    }
  };

  const handleViewDetails = async (row) => {
    setSelectedProduct(row);
    try {
      const full = await fetchFishDetail(row.id);
      setSelectedProduct((prev) => (prev?.id === row.id ? { ...row, ...full } : prev));
    } catch {
      // Keep summary fields if detail lookup fails
    }
  };

  const handleQuickCreateCategory = async () => {
    if (!newCategoryName.trim()) {
      toast({ message: "Category name is required.", variant: "error" });
      return;
    }
    setCreatingCategory(true);
    try {
      const created = await createFishCategory({
        name: newCategoryName.trim(),
        category_type: newCategoryType,
        is_active: true,
      });
      setFishCategories((prev) => [...prev, created]);
      setCategory(String(created.id));
      setNewCategoryName("");
      setShowQuickCategory(false);
      toast({ message: `Category "${created.name}" added.` });
    } catch (err) {
      toast({ message: err?.message || "Failed to create category.", variant: "error" });
    } finally {
      setCreatingCategory(false);
    }
  };

  const submitProduct = async (overrideActive = null) => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast({ message: "Product name is required.", variant: "error" });
      return;
    }
    if (!category) {
      toast({ message: "Please select a category.", variant: "error" });
      return;
    }
    const parsedBoxWeight = round2(boxWeight);
    if (unitType === "box" && parsedBoxWeight <= 0) {
      toast({ message: "Box weight must be greater than zero.", variant: "error" });
      return;
    }

    const parsedMin = minPrice === "" ? 0 : round2(minPrice);
    const parsedAvg = avgPrice === "" ? 0 : round2(avgPrice);
    const parsedMax = maxPrice === "" ? 0 : round2(maxPrice);
    if (parsedMin < 0 || parsedAvg < 0 || parsedMax < 0) {
      toast({ message: "Prices cannot be negative.", variant: "error" });
      return;
    }
    if (parsedMax > 0 && parsedMin > parsedMax) {
      toast({ message: "Minimum price cannot exceed maximum price.", variant: "error" });
      return;
    }

    const isActive = overrideActive !== null ? overrideActive : status === "active";
    const payload = {
      name: trimmedName,
      category: Number(category),
      unit_type: unitType,
      box_weight_kg: unitType === "box" ? parsedBoxWeight : null,
      min_price_per_kg: parsedMin,
      avg_price_per_kg: parsedAvg,
      max_price_per_kg: parsedMax,
      is_active: isActive,
    };

    setIsSubmitting(true);
    try {
      if (editingProductId) {
        await updateFishType(editingProductId, payload);
        toast({ message: "Product updated successfully!" });
      } else {
        await createFishType(payload);
        toast({ message: isActive ? "Product registered in catalog successfully!" : "Product saved as inactive." });
      }
      setModalOpen(false);
      setSelectedProduct(null);
      loadCatalog();
    } catch (err) {
      toast({ message: err?.message || "Error saving product.", variant: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await submitProduct(null);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to remove this product from the catalog?")) return;
    setIsDeleting(true);
    try {
      await deleteProduct(id);
      toast({ message: "Product de-registered from catalog." });
      loadCatalog();
    } catch (e) {
      toast({ message: e?.message || "Failed to delete product.", variant: "error" });
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    let result = fishCatalog.filter(item => {
      const matchSearch = item.name?.toLowerCase().includes(search.toLowerCase()) ||
        item.category_name?.toLowerCase().includes(search.toLowerCase()) ||
        item.unit_type?.toLowerCase().includes(search.toLowerCase());

      const matchCat = filters.category === 'all' || String(item.category) === filters.category;
      const matchStatus =
        filters.status === 'all' ||
        (filters.status === 'active' && item.is_active !== false) ||
        (filters.status === 'inactive' && item.is_active === false);
      const matchUnit = filters.unit === 'all' || item.unit_type?.toLowerCase() === filters.unit.toLowerCase();

      let matchWeight = true;
      const itemWeight = Number(item.box_weight_kg) || 0;
      if (filters.weight !== 'all') {
        if (filters.weight === '0-10') matchWeight = itemWeight > 0 && itemWeight <= 10;
        else if (filters.weight === '10-20') matchWeight = itemWeight > 10 && itemWeight <= 20;
        else if (filters.weight === '20+') matchWeight = itemWeight > 20;
      }

      return matchSearch && matchCat && matchStatus && matchUnit && matchWeight;
    });

    return result.sort((a, b) => {
      let valA = a[sort.key] ?? '';
      let valB = b[sort.key] ?? '';
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA < valB) return sort.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sort.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [fishCatalog, search, filters, sort]);

  const pagedCatalog = useMemo(() => {
    return filteredCatalog.slice((page - 1) * 25, page * 25);
  }, [filteredCatalog, page]);

  // Derived KPIs
  const totalSpecies = fishCatalog.length;
  const boxItems = fishCatalog.filter(f => f.unit_type === "box" && Number(f.box_weight_kg) > 0);
  const boxUnitsCount = boxItems.length;
  const avgPackSize = boxItems.length > 0
    ? (boxItems.reduce((sum, f) => sum + (Number(f.box_weight_kg) || 0), 0) / boxItems.length).toFixed(1)
    : "0.0";

  // Data Table Columns
  const columns = [
    {
      key: "name",
      title: "Species Name",
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-hover flex items-center justify-center shrink-0 border border-border">
            <ImageIcon size={18} className="text-textSecondary/70" />
          </div>
          <div className="flex flex-col">
            <button onClick={() => handleViewDetails(row)} className="font-black text-primary hover:text-primaryHover transition-colors text-left text-[13px]">
              {row.name}
            </button>
            <span className="text-[10px] font-bold text-textSecondary uppercase tracking-wider">{row.category_name || "General"}</span>
          </div>
        </div>
      )
    },
    {
      key: "category_name",
      title: "Category",
      sortable: true,
      render: (row) => (
        <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider border bg-primary/10 text-primary border-primary/20">
          {row.category_name || "General"}
        </span>
      )
    },
    {
      key: "unit_type",
      title: "Trading Unit",
      sortable: true,
      render: (row) => (
        <span className="inline-flex items-center rounded px-2 py-1 bg-hover border border-border text-xs font-bold text-textSecondary capitalize">
          {row.unit_type_display || row.unit_type}
        </span>
      )
    },
    {
      key: "box_weight_kg",
      title: "Standard Weight",
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-bold text-textPrimary">{row.unit_type === "box" && row.box_weight_kg ? `${row.box_weight_kg} KG` : "—"}</span>
        </div>
      )
    },
    {
      key: "status",
      title: "Status",
      sortable: false,
      render: (row) => (
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider border ${row.is_active !== false ? "bg-success/10 text-success border-success/20" : "bg-surface text-textSecondary border-border"}`}>
          <div className={`w-1.5 h-1.5 rounded-full ${row.is_active !== false ? "bg-success" : "bg-textSecondary"}`}></div> {row.is_active !== false ? "Active" : "Inactive"}
        </span>
      )
    },
    {
      key: "actions",
      title: "",
      sortable: false,
      render: (row) => (
        <div className="flex items-center justify-end gap-1 transition-opacity">
          <Button variant="ghost" size="iconSm" className="text-textSecondary hover:text-primary hover:bg-primary/10" onClick={() => handleViewDetails(row)} title="View Details">
            <Eye size={16} />
          </Button>
          {isEditable && (
            <Button variant="ghost" size="iconSm" className="text-textSecondary hover:text-success hover:bg-success/10" onClick={() => handleOpenEdit(row)} title="Edit">
              <Settings size={16} />
            </Button>
          )}
          {canDelete("catalog") && (
            <Button variant="ghost" size="iconSm" className="text-textSecondary hover:text-danger hover:bg-danger/10" onClick={() => handleDelete(row.id)} title="Archive" disabled={isDeleting}>
              <Archive size={16} />
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Products Catalog</h2>
          <p className="text-xs text-textSecondary">Configure fish species taxonomy and unit weights for trading batches.</p>
        </div>
        {isEditable && (
          <Button onClick={handleOpenAdd} className="flex items-center gap-2">
            <Plus size={16} />
            Register Species
          </Button>
        )}
      </div>

      {/* KPI summaries */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <p className="text-xs font-black uppercase tracking-widest text-textSecondary/70 mb-1">Catalog Species</p>
          <div className="flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-3xl font-black text-textPrimary tracking-tight">{totalSpecies}</span>
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <Package size={20} />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-textSecondary">
              <span className="text-success flex items-center"><TrendingUp size={14} className="mr-0.5" /> 2</span>
              <span>added this month</span>
            </div>
          </div>
        </Card>

        <Card className="relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <p className="text-xs font-black uppercase tracking-widest text-textSecondary/70 mb-1">Box Weight Units</p>
          <div className="flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-3xl font-black text-textPrimary tracking-tight">{boxUnitsCount}</span>
              <div className="w-10 h-10 rounded-full bg-cyan-50 flex items-center justify-center text-cyan-600">
                <Layers size={20} />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-textSecondary">
              <span>Most used:</span>
              <span className="text-cyan-600">20KG Box</span>
            </div>
          </div>
        </Card>

        <Card className="relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <p className="text-xs font-black uppercase tracking-widest text-textSecondary/70 mb-1">Average Pack Size</p>
          <div className="flex flex-col">
            <div className="flex items-center justify-between">
              <span className="text-3xl font-black text-textPrimary tracking-tight">{avgPackSize} KG</span>
              <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center text-purple-600">
                <Activity size={20} />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-textSecondary">
              <span>Most traded:</span>
              <span className="text-purple-600">Vanjaram</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Advanced Search & Filters */}
      <div className="bg-card rounded-2xl shadow-sm border border-border p-4 flex flex-col md:flex-row gap-4 items-center justify-between relative z-20">
        <div className="relative w-full md:max-w-md group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-textSecondary/70 group-focus-within:text-primary transition-colors" size={18} />
          <input
            type="text"
            placeholder="Search fish name, category, trading unit..."
            className="w-full h-12 pl-12 pr-10 bg-card border border-border rounded-xl font-medium text-sm text-textPrimary focus:bg-card focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all placeholder:text-textSecondary/70"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-textSecondary/70 hover:text-textSecondary">
              <X size={16} />
            </button>
          )}
        </div>

        <div className="flex gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0 hide-scrollbar">
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            className={`gap-2 font-bold whitespace-nowrap border-border h-12 rounded-xl transition-colors ${showFilters ? 'bg-primary/10 text-primaryHover border-indigo-200' : 'text-textSecondary hover:bg-card'}`}
          >
            <SlidersHorizontal size={16} /> Filters
          </Button>
        </div>
      </div>

      {/* Expanded Filter Bar */}
      {showFilters && (
        <div className="bg-card rounded-2xl shadow-sm border border-border p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 animate-in fade-in slide-in-from-top-2 duration-200 relative z-10">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-textSecondary uppercase tracking-wider">Category</label>
            <select
              value={filters.category} onChange={e => setFilters({ ...filters, category: e.target.value })}
              className="w-full h-10 px-3 bg-card border border-border rounded-lg text-sm font-semibold text-textPrimary outline-none focus:border-primary"
            >
              <option value="all">All Categories</option>
              {fishCategories.map(cat => (
                <option key={cat.id} value={String(cat.id)}>{cat.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-textSecondary uppercase tracking-wider">Status</label>
            <select
              value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}
              className="w-full h-10 px-3 bg-card border border-border rounded-lg text-sm font-semibold text-textPrimary outline-none focus:border-primary"
            >
              <option value="all">Any Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-textSecondary uppercase tracking-wider">Trading Unit</label>
            <select
              value={filters.unit} onChange={e => setFilters({ ...filters, unit: e.target.value })}
              className="w-full h-10 px-3 bg-card border border-border rounded-lg text-sm font-semibold text-textPrimary outline-none focus:border-primary"
            >
              <option value="all">All Units</option>
              {UNIT_OPTIONS.map(u => (
                <option key={u.value} value={u.value}>{u.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-textSecondary uppercase tracking-wider">Weight Range</label>
            <select
              value={filters.weight} onChange={e => setFilters({ ...filters, weight: e.target.value })}
              className="w-full h-10 px-3 bg-card border border-border rounded-lg text-sm font-semibold text-textPrimary outline-none focus:border-primary"
            >
              <option value="all">Any Weight</option>
              <option value="0-10">0–10 KG</option>
              <option value="10-20">10–20 KG</option>
              <option value="20+">20+ KG</option>
            </select>
          </div>
        </div>
      )}

      <Card hoverEffect={false} className="overflow-hidden">
        {error ? (
          <div className="flex items-center gap-2 text-danger bg-danger/5 border border-danger/10 p-4 rounded-xl mb-4">
            <AlertTriangle size={18} />
            <p className="font-bold">{error}</p>
          </div>
        ) : null}

        <DataTable
          columns={columns}
          data={pagedCatalog}
          sort={sort}
          onSort={(key) => setSort(s => ({ key, direction: s.key === key && s.direction === 'asc' ? 'desc' : 'asc' }))}
          page={page}
          total={filteredCatalog.length}
          pageSize={25}
          onPageChange={setPage}
          loading={loading}
          renderMobileCard={(row) => (
            <div className="bg-card rounded-2xl border border-border shadow-sm p-4 flex gap-4">
              <div className="w-16 h-16 rounded-xl bg-hover flex items-center justify-center shrink-0 border border-border">
                <ImageIcon size={24} className="text-textSecondary/70" />
              </div>
              <div className="flex-1">
                <h3 className="font-black text-textPrimary text-lg leading-tight mb-1">{row.name}</h3>
                <p className="text-xs font-bold text-textSecondary uppercase tracking-wider mb-3">{row.category_name || "General"} · {row.box_weight_kg ? `${row.box_weight_kg} KG` : "—"}</p>
                <div className="flex justify-between items-center">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider border ${row.is_active !== false ? "bg-success/10 text-success border-success/20" : "bg-surface text-textSecondary border-border"}`}>
                    <div className={`w-1.5 h-1.5 rounded-full ${row.is_active !== false ? "bg-success" : "bg-textSecondary"}`}></div> {row.is_active !== false ? "Active" : "Inactive"}
                  </span>
                  <Button variant="outline" size="sm" className="h-8 text-xs font-bold" onClick={() => handleViewDetails(row)}>Details</Button>
                </div>
              </div>
            </div>
          )}
        />
      </Card>

      {/* Product Details Drawer */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-bg/60 backdrop-blur-sm transition-opacity"
            onClick={() => setSelectedProduct(null)}
          ></div>

          {/* Drawer Panel */}
          <div className="relative w-full max-w-md h-full bg-card border-l border-border shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
            {/* Header */}
            <div className="flex items-start justify-between p-6 border-b border-border bg-card">
              <div className="flex gap-4">
                <div className="w-14 h-14 rounded-2xl bg-surface flex items-center justify-center shrink-0 border border-border shadow-sm">
                  <Package size={24} className="text-primary" />
                </div>
                <div>
                  <p className="text-xs font-black text-primary uppercase tracking-widest mb-1">{selectedProduct.category_name || "General"}</p>
                  <h2 className="text-2xl font-black text-textPrimary leading-tight mb-1">{selectedProduct.name}</h2>
                  <p className="text-xs font-bold text-textSecondary uppercase tracking-wider">{selectedProduct.is_active !== false ? "Active Species" : "Inactive"}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedProduct(null)}
                className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center text-textSecondary hover:bg-hover hover:text-textPrimary transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-surface rounded-xl p-4 border border-border">
                  <p className="text-[10px] font-bold text-textSecondary uppercase tracking-wider mb-1">Trading Unit</p>
                  <p className="font-bold text-textPrimary text-sm capitalize">{selectedProduct.unit_type_display || selectedProduct.unit_type}</p>
                </div>
                <div className="bg-surface rounded-xl p-4 border border-border">
                  <p className="text-[10px] font-bold text-textSecondary uppercase tracking-wider mb-1">Standard Box Weight</p>
                  <p className="font-bold text-textPrimary text-sm flex items-center gap-1.5">
                    {selectedProduct.unit_type === "box" && selectedProduct.box_weight_kg ? `${selectedProduct.box_weight_kg} KG` : "—"}
                  </p>
                </div>
              </div>

              {/* Price Benchmarks */}
              <div>
                <h3 className="text-xs font-black text-textPrimary uppercase tracking-widest mb-3 flex items-center gap-2">
                  <Activity size={14} className="text-primary" /> Price Benchmark (INR / Kg)
                </h3>
                <div className="bg-surface rounded-2xl p-5 border border-border space-y-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-textSecondary font-medium">Average Price / Kg</span>
                    <span className="font-black text-primary text-lg">
                      {Number(selectedProduct.avg_price_per_kg) > 0 ? formatINR(selectedProduct.avg_price_per_kg) : "Not set"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm pt-2 border-t border-border/60">
                    <span className="text-textSecondary font-medium">Min — Max Range</span>
                    <span className="font-bold text-textPrimary">
                      {Number(selectedProduct.min_price_per_kg) > 0 || Number(selectedProduct.max_price_per_kg) > 0
                        ? `${formatINR(selectedProduct.min_price_per_kg || 0)} – ${formatINR(selectedProduct.max_price_per_kg || 0)}`
                        : "Not set"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Actions */}
            {isEditable && (
              <div className="p-6 border-t border-border bg-card grid grid-cols-2 gap-3">
                <Button onClick={() => handleOpenEdit(selectedProduct)} className="w-full font-bold h-11 rounded-xl bg-primary hover:bg-primaryHover text-ctaText gap-2">
                  <Settings size={16} /> Configure
                </Button>
                <Button variant="outline" onClick={() => handleOpenDuplicate(selectedProduct)} className="w-full font-bold h-11 rounded-xl border-border text-textPrimary hover:bg-hover gap-2">
                  <Copy size={16} /> Duplicate
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="w-full sm:max-w-[1100px] h-[90vh] sm:h-auto sm:max-h-[90vh] sm:rounded-xl overflow-hidden flex flex-col p-0 bg-card border border-border">
          <DialogHeader className="px-6 py-4 border-b border-border bg-card z-10 mb-0 shrink-0">
            <DialogTitle className="text-xl font-extrabold flex items-center gap-2 text-textPrimary">
              <Package size={20} className="text-primary" />
              {editingProductId ? "Edit Product Species" : "Register Product Species"}
            </DialogTitle>
          </DialogHeader>

          <form noValidate onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                {/* Column 1: Classification */}
                <div className="space-y-6">
                  <Card className="p-5 border-border bg-surface/60">
                    <h3 className="text-sm font-black text-textPrimary uppercase tracking-widest flex items-center gap-2 mb-5">
                      <Tag size={16} className="text-primary" /> Basic Information
                    </h3>
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="product-name" className="text-[10px] font-extrabold text-textSecondary uppercase tracking-wider">Fish Name *</label>
                        <Input id="product-name" disabled={!isEditable} className="h-10 bg-surface border-border focus:border-primary" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Seer Fish (Vanjaram)" required />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label htmlFor="product-category" className="text-[10px] font-extrabold text-textSecondary uppercase tracking-wider">Category *</label>
                          {isEditable && (
                            <button
                              type="button"
                              onClick={() => setShowQuickCategory(v => !v)}
                              className="text-[11px] font-bold text-primary hover:underline"
                            >
                              {showQuickCategory ? "Cancel" : "+ New Category"}
                            </button>
                          )}
                        </div>
                        <select
                          id="product-category"
                          disabled={!isEditable}
                          value={category} onChange={(e) => setCategory(e.target.value)}
                          className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-textPrimary outline-none focus:border-primary transition-all font-semibold"
                        >
                          <option value="">{fishCategories.length === 0 ? "No categories found — create one" : "Select category..."}</option>
                          {fishCategories.map(cat => (
                            <option key={cat.id} value={String(cat.id)}>{cat.name} ({cat.category_type_display || cat.category_type})</option>
                          ))}
                        </select>
                      </div>

                      {showQuickCategory && (
                        <div className="p-3 rounded-xl border border-primary/30 bg-card space-y-2.5">
                          <p className="text-[10px] font-black text-primary uppercase tracking-wider">Quick Add Category</p>
                          <Input
                            placeholder="Category name (e.g. Sea Fish)"
                            className="h-9 bg-surface border-border text-xs"
                            value={newCategoryName}
                            onChange={(e) => setNewCategoryName(e.target.value)}
                          />
                          <div className="flex gap-2">
                            <select
                              value={newCategoryType}
                              onChange={(e) => setNewCategoryType(e.target.value)}
                              className="h-9 flex-1 rounded-lg border border-border bg-surface px-2.5 text-xs text-textPrimary outline-none focus:border-primary"
                            >
                              <option value="saltwater">Saltwater</option>
                              <option value="freshwater">Freshwater</option>
                            </select>
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleQuickCreateCategory}
                              loading={creatingCategory}
                              className="h-9 bg-primary text-ctaText text-xs font-bold px-3"
                            >
                              Add
                            </Button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label htmlFor="product-status" className="text-[10px] font-extrabold text-textSecondary uppercase tracking-wider">Status</label>
                        <select
                          id="product-status"
                          disabled={!isEditable}
                          value={status} onChange={(e) => setStatus(e.target.value)}
                          className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-textPrimary outline-none focus:border-primary transition-all font-semibold"
                        >
                          <option value="active">Active</option>
                          <option value="inactive">Inactive</option>
                        </select>
                      </div>

                      {!editingProductId && fishCatalog.some(f => f.name?.toLowerCase() === name.trim().toLowerCase()) && name.trim() !== "" && (
                        <div className="flex items-center gap-2 p-3 bg-warning/10 border border-warning/30 rounded-lg text-warning text-xs font-bold">
                          <AlertTriangle size={14} /> Warning: Species name already exists.
                        </div>
                      )}
                    </div>
                  </Card>
                </div>

                {/* Column 2: Trade & Pricing */}
                <div className="space-y-6">
                  <Card className="p-5 border-border bg-surface/60">
                    <h3 className="text-sm font-black text-textPrimary uppercase tracking-widest flex items-center gap-2 mb-5">
                      <Layers size={16} className="text-primary" /> Trade Configuration
                    </h3>
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label htmlFor="product-unit" className="text-[10px] font-extrabold text-textSecondary uppercase tracking-wider">Trading Unit *</label>
                          <select
                            id="product-unit"
                            disabled={!isEditable}
                            value={unitType} onChange={(e) => setUnitType(e.target.value)}
                            className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-textPrimary outline-none focus:border-primary transition-all font-semibold"
                          >
                            {UNIT_OPTIONS.map(u => (
                              <option key={u.value} value={u.value}>{u.label}</option>
                            ))}
                          </select>
                        </div>

                        {unitType === "box" && (
                          <div className="space-y-1.5">
                            <label htmlFor="product-box-weight" className="text-[10px] font-extrabold text-primary uppercase tracking-wider">Box Weight (KG) *</label>
                            <Input id="product-box-weight" disabled={!isEditable} type="number" step="0.01" min="0.01" className="h-10 bg-surface border-border focus:border-primary text-textPrimary font-bold" value={boxWeight} onChange={(e) => setBoxWeight(e.target.value)} required />
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>

                  <Card className="p-5 border-border bg-surface/60">
                    <h3 className="text-sm font-black text-textPrimary uppercase tracking-widest flex items-center gap-2 mb-5">
                      <Activity size={16} className="text-primary" /> Historical Price Guide (INR/Kg)
                    </h3>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <label htmlFor="product-min-price" className="text-[10px] font-extrabold text-textSecondary uppercase tracking-wider">Min ₹/Kg</label>
                        <Input id="product-min-price" disabled={!isEditable} type="number" step="0.01" min="0" placeholder="0.00" className="h-10 bg-surface border-border focus:border-primary" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="product-avg-price" className="text-[10px] font-extrabold text-textSecondary uppercase tracking-wider">Avg ₹/Kg</label>
                        <Input id="product-avg-price" disabled={!isEditable} type="number" step="0.01" min="0" placeholder="0.00" className="h-10 bg-surface border-border focus:border-primary" value={avgPrice} onChange={(e) => setAvgPrice(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="product-max-price" className="text-[10px] font-extrabold text-textSecondary uppercase tracking-wider">Max ₹/Kg</label>
                        <Input id="product-max-price" disabled={!isEditable} type="number" step="0.01" min="0" placeholder="0.00" className="h-10 bg-surface border-border focus:border-primary" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
                      </div>
                    </div>
                  </Card>
                </div>

                {/* Column 3: Live Preview Panel */}
                <div className="space-y-6">
                  <div className="sticky top-0 bg-[#0B1725] border border-border rounded-2xl p-6 text-textPrimary shadow-xl">
                    <h3 className="text-xs font-black text-textSecondary uppercase tracking-widest flex items-center gap-2 mb-6">
                      <Eye size={14} className="text-primary" /> Live Preview
                    </h3>

                    <div className="flex items-center gap-4 mb-6">
                      <div className="w-14 h-14 rounded-xl bg-surface flex items-center justify-center shrink-0 border border-border">
                        <Package size={22} className="text-primary" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-xl font-black text-textPrimary leading-tight truncate">{name || "Fish Name"}</h2>
                        <p className="text-xs font-bold text-textSecondary uppercase tracking-wider mt-0.5">
                          {fishCategories.find(c => String(c.id) === String(category))?.name || "Select Category"}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="bg-card/80 rounded-xl p-4 border border-border space-y-2.5">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] font-bold text-textSecondary uppercase tracking-wider">Status</span>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider ${status === 'active' ? 'text-success' : 'text-textSecondary'}`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${status === 'active' ? 'bg-success' : 'bg-textSecondary'}`}></div> {status}
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] font-bold text-textSecondary uppercase tracking-wider">Trading Unit</span>
                          <span className="text-xs font-black text-textPrimary capitalize">{unitType} {unitType === 'box' && `(${boxWeight || 0} KG)`}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] font-bold text-textSecondary uppercase tracking-wider">Avg Price / Kg</span>
                          <span className="text-xs font-black text-primary">{Number(avgPrice) > 0 ? formatINR(avgPrice) : "—"}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </div>

            <DialogFooter className="mt-0 px-6 py-4 border-t border-border bg-surface/60 shrink-0">
              <div className="flex w-full justify-between items-center">
                <Button type="button" variant="ghost" onClick={() => setModalOpen(false)} className="text-textSecondary hover:text-textPrimary font-bold">
                  {isEditable ? "Cancel" : "Close"}
                </Button>
                {isEditable && (
                  <div className="flex gap-3">
                    {!editingProductId && (
                      <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => submitProduct(false)} className="font-bold border-border text-textPrimary hover:bg-hover">
                        Save Inactive
                      </Button>
                    )}
                    <Button type="submit" loading={isSubmitting} className="font-bold bg-primary hover:bg-primaryHover text-ctaText px-8">
                      {editingProductId ? "Save Changes" : "Register Species"}
                    </Button>
                  </div>
                )}
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

    </div>
  );
}
