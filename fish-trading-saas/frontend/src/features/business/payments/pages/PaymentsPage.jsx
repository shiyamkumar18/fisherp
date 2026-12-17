import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { 
  CreditCard, Plus, Search, Calendar, User, DollarSign, 
  ArrowUpRight, ArrowDownLeft, FileText, File, AlertCircle, Edit, ListFilter, Activity, CheckCircle
} from "lucide-react";
import Card from "@/components/ui/card";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { fetchPayments, createPayment } from "@/services/paymentService";
import { fetchSuppliers } from "@/services/supplierService";
import { fetchCustomers } from "@/services/customerService";
import { fetchPurchaseBatches } from "@/services/purchaseService";
import { fetchSales } from "@/services/salesService";
import { usePermission } from "@/hooks/usePermission";
import { useToast } from "@/components/shared/toast-provider";
import { formatINR as baseFormatINR } from "@/utils/currency";

const formatINR = (n) => baseFormatINR(n || 0, { maximumFractionDigits: 2 });

const isInboundPayment = (paymentType) => ["sale", "credit", "inbound"].includes(paymentType);
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

export default function PaymentsPage() {
  const navigate = useNavigate();
  const [payments, setPayments] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all"); 
  const [modalOpen, setModalOpen] = useState(false);
  const { push: toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { canEditForm } = usePermission();
  const isEditable = canEditForm("payments");

  // Form states
  const [paymentType, setPaymentType] = useState("inbound"); 
  const [paymentMode, setPaymentMode] = useState("bank_transfer");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [refNo, setRefNo] = useState("");
  const [bankName, setBankName] = useState("");
  const [accNo, setAccNo] = useState("");
  const [notes, setNotes] = useState("");
  const [settleImmediately, setSettleImmediately] = useState(false);
  
  // Linkages
  const [linkedPartyId, setLinkedPartyId] = useState("");
  const [linkedDocId, setLinkedDocId] = useState("");

  const [lookupsLoaded, setLookupsLoaded] = useState(false);
  const [lookupsLoading, setLookupsLoading] = useState(false);

  const loadLookups = async () => {
    setLookupsLoading(true);
    try {
      const [supData, buyData, batData, saleData] = await Promise.all([
        fetchSuppliers(),
        fetchCustomers(),
        fetchPurchaseBatches(),
        fetchSales(),
      ]);
      setSuppliers(supData);
      setBuyers(buyData);
      setBatches(batData);
      setSales(saleData);
      setLookupsLoaded(true);
    } catch (e) {
      toast({ message: e?.message || "Failed to load customer/supplier payment options.", variant: "error" });
    } finally {
      setLookupsLoading(false);
    }
  };

  const loadData = async (signal, refreshLookups = false) => {
    setLoading(true);
    try {
      const payData = await fetchPayments({ signal });
      if (!signal?.aborted) setPayments(payData);
      if (refreshLookups && !signal?.aborted) {
        await loadLookups();
      }
    } catch (e) {
      if (!signal?.aborted && !e?.isCanceled && e?.code !== "ERR_CANCELED" && e?.name !== "CanceledError") {
        toast({ message: e?.message || "Failed to load payment transaction assets.", variant: "error" });
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal, false);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenAdd = () => {
    setPaymentType("inbound");
    setPaymentMode("bank_transfer");
    setAmount("");
    setDate(new Date().toISOString().split("T")[0]);
    setRefNo("");
    setBankName("");
    setAccNo("");
    setNotes("");
    setSettleImmediately(false);
    setLinkedPartyId("");
    setLinkedDocId("");
    setModalOpen(true);
    if (!lookupsLoaded) {
      loadLookups();
    }
  };

  const handleTypeChange = (type) => {
    setPaymentType(type);
    setLinkedPartyId("");
    setLinkedDocId("");
    setAmount("");
  };

  // Smart Linkage Logic
  const pendingDocs = useMemo(() => {
    if (!linkedPartyId) return [];
    if (paymentType === "inbound") {
      return sales.filter(s => s.buyer === Number(linkedPartyId) && parseFloat(s.pending_amount) > 0);
    } else {
      return batches.filter(b => b.supplier === Number(linkedPartyId) && parseFloat(b.pending_amount) > 0);
    }
  }, [linkedPartyId, paymentType, sales, batches]);

  useEffect(() => {
    if (pendingDocs.length === 1) {
      setLinkedDocId(String(pendingDocs[0].id));
      setAmount(String(round2(pendingDocs[0].pending_amount)));
    }
  }, [pendingDocs]);

  const numericAmount = round2(amount);
  const requiresReference = !["cash", "credit"].includes(paymentMode);
  const activeDueTotal = useMemo(() => {
    if (linkedDocId) {
      const selectedDoc = pendingDocs.find((d) => String(d.id) === linkedDocId);
      return round2(selectedDoc?.pending_amount || 0);
    }
    return round2(pendingDocs.reduce((sum, d) => sum + (Number(d.pending_amount) || 0), 0));
  }, [linkedDocId, pendingDocs]);
  const exceedsSelectedDoc = Boolean(
    linkedDocId &&
    numericAmount > round2(pendingDocs.find((d) => String(d.id) === linkedDocId)?.pending_amount ?? Infinity)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!linkedPartyId) {
      toast({ message: "Please select a party.", variant: "error" });
      return;
    }
    if (!numericAmount || numericAmount <= 0) {
      toast({ message: "Amount must be greater than zero.", variant: "error" });
      return;
    }
    if (!date) {
      toast({ message: "Value date is required.", variant: "error" });
      return;
    }

    // Validation: amount exceeds due
    if (exceedsSelectedDoc) {
      toast({ message: "Amount cannot exceed the outstanding balance.", variant: "error" });
      return;
    }

    // Validation: refNo required for non-cash/non-credit
    if (requiresReference && !refNo.trim()) {
      toast({ message: "Reference ID is required for bank transfer, UPI, card, or cheque transactions.", variant: "error" });
      return;
    }

    setIsSubmitting(true);

    const payload = {
      payment_type: paymentType === "inbound" ? "sale" : "purchase",
      payment_mode: paymentMode,
      amount: numericAmount,
      date,
      reference_number: refNo.trim() || null,
      bank_name: bankName.trim() || null,
      account_number: accNo.trim() || null,
      notes: notes.trim() || null,
      status: settleImmediately ? "paid" : "draft",
    };

    if (paymentType === "inbound") {
      payload.buyer = Number(linkedPartyId);
      if (linkedDocId) payload.sale = Number(linkedDocId);
    } else {
      payload.supplier = Number(linkedPartyId);
      if (linkedDocId) payload.purchase_batch = Number(linkedDocId);
    }

    try {
      await createPayment(payload);
      toast({
        message: settleImmediately
          ? "Payment recorded and settled successfully!"
          : "Payment draft created successfully! Awaiting processing.",
      });
      setModalOpen(false);
      loadData(undefined, true);
    } catch (e) {
      toast({ message: e?.message || "Failed to record payment.", variant: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filters
  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      const matchesSearch = 
        p.reference_number?.toLowerCase().includes(search.toLowerCase()) ||
        p.buyer_name?.toLowerCase().includes(search.toLowerCase()) ||
        p.supplier_name?.toLowerCase().includes(search.toLowerCase()) ||
        p.sale_invoice_number?.toLowerCase().includes(search.toLowerCase()) ||
        p.purchase_batch_number?.toLowerCase().includes(search.toLowerCase());
        
      if (activeTab === "inbound") return matchesSearch && isInboundPayment(p.payment_type);
      if (activeTab === "outbound") return matchesSearch && !isInboundPayment(p.payment_type);
      return matchesSearch;
    });
  }, [payments, search, activeTab]);

  const { totalInbound, totalOutbound, netCashFlow } = useMemo(() => {
    let inbound = 0;
    let outbound = 0;
    for (const p of payments) {
      if (p.status !== 'paid') continue;
      const amt = Number(p.amount) || 0;
      if (isInboundPayment(p.payment_type)) inbound += amt;
      else outbound += amt;
    }
    return {
      totalInbound: round2(inbound),
      totalOutbound: round2(outbound),
      netCashFlow: round2(inbound - outbound),
    };
  }, [payments]);

  const renderStatusBadge = (status) => {
    const maps = {
      'draft': 'bg-surface text-textSecondary border-border',
      'pending_approval': 'bg-warning/10 text-warning border-warning/20',
      'approved': 'bg-primary/10 text-primary border-primary/20',
      'paid': 'bg-success/10 text-success border-success/20',
      'partially_paid': 'bg-success/10 text-success border-success/20',
      'cancelled': 'bg-danger/10 text-danger border-danger/20',
      'reversed': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${maps[status] || maps['draft']}`}>
        {status.replace('_', ' ')}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-textPrimary">Financial Payments</h2>
          <p className="text-sm text-textSecondary mt-1">Manage accounts receivable, payables, and journal entries.</p>
        </div>
        {isEditable && (
        <Button onClick={handleOpenAdd} className="flex items-center gap-2 px-6 shadow-sm">
          <Plus size={16} />
          Create Payment
        </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-l-4 border-l-success">
          <p className="text-xs font-bold uppercase tracking-wider text-textSecondary mb-1">Total Paid In (Collections)</p>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-extrabold text-success">{formatINR(totalInbound)}</span>
            <ArrowDownLeft className="h-8 w-8 text-success bg-success/10 rounded-full p-1.5" />
          </div>
        </Card>
        <Card className="border-l-4 border-l-danger">
          <p className="text-xs font-bold uppercase tracking-wider text-textSecondary mb-1">Total Paid Out (Payouts)</p>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-extrabold text-danger">{formatINR(totalOutbound)}</span>
            <ArrowUpRight className="h-8 w-8 text-danger bg-danger/10 rounded-full p-1.5" />
          </div>
        </Card>
        <Card className={`border-l-4 ${netCashFlow >= 0 ? "border-l-primary" : "border-l-warning"}`}>
          <p className="text-xs font-bold uppercase tracking-wider text-textSecondary mb-1">Net Cash Position</p>
          <div className="flex items-center justify-between">
            <span className={`text-2xl font-extrabold ${netCashFlow >= 0 ? "text-primary" : "text-warning"}`}>
              {formatINR(netCashFlow)}
            </span>
          </div>
        </Card>
      </div>

      <Card hoverEffect={false} className="overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 border-b border-border bg-surface/30">
          <div className="flex bg-border/40 p-1 rounded-lg gap-1">
            {['all', 'inbound', 'outbound'].map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-1.5 text-xs font-bold rounded-md capitalize transition-all ${
                  activeTab === tab ? "bg-card shadow-sm text-primary" : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                {tab === 'inbound' ? 'Collections' : tab === 'outbound' ? 'Payouts' : 'All Payments'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-4 sm:mt-0 max-w-xs w-full bg-card border border-border rounded-lg px-3 py-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all">
            <Search size={16} className="text-textSecondary" />
            <input
              type="text"
              placeholder="Search reference, party..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent text-sm outline-none placeholder:text-textSecondary/70"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-textSecondary font-medium">Loading ledger records...</p>
          </div>
        ) : filteredPayments.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center px-4">
            <div className="bg-surface p-4 rounded-full mb-4">
              <FileText className="h-8 w-8 text-textSecondary/50" />
            </div>
            <h3 className="text-lg font-bold text-textPrimary mb-1">No payments found</h3>
            <p className="text-sm text-textSecondary max-w-sm">No transaction records match your current filters. Adjust your search or create a new payment.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-surface/50 border-b border-border text-xs font-bold text-textSecondary uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-4">Transaction Details</th>
                  <th className="px-5 py-4">Party & Linkage</th>
                  <th className="px-5 py-4 text-right">Amount</th>
                  <th className="px-5 py-4 text-right">Unallocated</th>
                  <th className="px-5 py-4 text-center">Status</th>
                  <th className="px-5 py-4 text-center">Reconciliation</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-surface/30 transition-colors group">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${isInboundPayment(p.payment_type) ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>
                          {isInboundPayment(p.payment_type) ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                        </div>
                        <div>
                          <p className="font-bold text-textPrimary flex items-center gap-2">
                            {p.reference_number || `PAY-${p.id.toString().padStart(5, '0')}`}
                          </p>
                          <p className="text-xs text-textSecondary mt-0.5 flex items-center gap-1">
                            <Calendar size={12} /> {p.date} • {p.payment_mode_display}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-bold text-textPrimary">{p.buyer_name || p.supplier_name}</p>
                      {p.sale_invoice_number && (
                        <p className="text-[11px] text-textSecondary mt-0.5 px-2 py-0.5 bg-surface inline-block rounded border border-border">
                          Inv: {p.sale_invoice_number}
                        </p>
                      )}
                      {p.purchase_batch_number && (
                        <p className="text-[11px] text-textSecondary mt-0.5 px-2 py-0.5 bg-surface inline-block rounded border border-border">
                          Batch: {p.purchase_batch_number}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right font-extrabold text-base">
                      {formatINR(p.amount)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <span className={`text-sm font-semibold ${parseFloat(p.unallocated_balance) > 0 ? 'text-warning' : 'text-textSecondary'}`}>
                        {formatINR(p.unallocated_balance)}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-center">
                      {renderStatusBadge(p.status)}
                    </td>
                    <td className="px-5 py-4 text-center">
                      {p.reconciliation_status === 'matched' ? (
                        <span className="text-success text-xs font-bold flex items-center justify-center gap-1">
                          <CheckCircle size={14} /> Matched
                        </span>
                      ) : (
                        <span className="text-textSecondary text-xs font-semibold">Pending</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="text-xs py-1 h-8 transition-opacity"
                        onClick={() => navigate(`/dashboard/payments/${p.id}`)}
                      >
                        View Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Premium Create Payment Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="w-full sm:max-w-[1100px] h-[90vh] sm:h-[85vh] p-0 flex flex-col sm:flex-row overflow-hidden sm:overflow-hidden rounded-2xl shadow-2xl border border-border bg-modal">
          
          {/* Left Side 65%: Form */}
          <form onSubmit={handleSubmit} className="w-full sm:w-[65%] flex flex-col min-h-0 flex-1 bg-card">
            <DialogHeader className="px-6 sm:px-8 py-5 border-b border-border/60 bg-card sticky top-0 z-10 mb-0">
              <DialogTitle className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-3 text-textPrimary">
                <div className="p-2.5 bg-primary/10 text-primary rounded-xl">
                  <CreditCard size={22} strokeWidth={2.5} />
                </div>
                Log Financial Transaction
              </DialogTitle>
              <p className="text-sm font-medium text-textSecondary mt-1.5 pl-12">Draft a new collection or payout, allocate to pending invoices, and process securely.</p>
            </DialogHeader>
            
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-8 custom-scrollbar">
              
              {/* Type Toggle - Premium Segmented Control */}
              <div className="space-y-3">
                <div className="flex bg-surface border border-border p-1.5 rounded-2xl max-w-md w-full relative">
                  <button
                    type="button"
                    onClick={() => handleTypeChange("inbound")}
                    className={`flex-1 py-2.5 px-3 text-sm font-bold rounded-xl transition-all ${paymentType === "inbound" ? "bg-card text-primary border border-primary/30 shadow-sm" : "text-textSecondary hover:text-textPrimary"}`}
                  >
                    <ArrowDownLeft size={18} className="inline mr-1.5 opacity-80" strokeWidth={2.5} /> Inbound Collection
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTypeChange("outbound")}
                    className={`flex-1 py-2.5 px-3 text-sm font-bold rounded-xl transition-all ${paymentType === "outbound" ? "bg-card text-danger border border-danger/30 shadow-sm" : "text-textSecondary hover:text-textPrimary"}`}
                  >
                    <ArrowUpRight size={18} className="inline mr-1.5 opacity-80" strokeWidth={2.5} /> Outbound Payout
                  </button>
                </div>
                <p className="text-xs font-semibold text-textSecondary pl-1">
                  {paymentType === "inbound" ? "Inbound: Collect customer money" : "Outbound: Supplier payout"}
                </p>
              </div>

              {/* Step 1: Party Linkage */}
              <div className="space-y-5">
                <h3 className="text-sm font-black text-textPrimary uppercase tracking-widest flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/15 border border-primary/30 text-primary flex items-center justify-center text-[10px]">1</span> 
                  Select Counterparty
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pl-0 sm:pl-8">
                  <div className="space-y-2 relative group">
                    <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">
                      {paymentType === 'inbound' ? 'Customer' : 'Supplier'} <span className="text-danger">*</span>
                    </label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 text-textSecondary/70 group-focus-within:text-primary transition-colors" size={18} />
                      <select 
                        aria-label={paymentType === 'inbound' ? 'Customer' : 'Supplier'}
                        value={linkedPartyId}
                        onChange={(e) => {
                          setLinkedPartyId(e.target.value);
                          setLinkedDocId("");
                          setAmount("");
                        }}
                        className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-8 text-sm font-bold text-textPrimary outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all appearance-none cursor-pointer"
                      >
                        <option value="">
                          {lookupsLoading
                            ? `Loading ${paymentType === 'inbound' ? 'customers' : 'suppliers'}...`
                            : (paymentType === 'inbound' ? buyers : suppliers).length === 0
                              ? `No ${paymentType === 'inbound' ? 'customers' : 'suppliers'} found`
                              : "-- Choose Profile --"}
                        </option>
                        {(paymentType === 'inbound' ? buyers : suppliers).map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                      <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-textSecondary/70 text-xs">▼</div>
                    </div>
                    {!lookupsLoading && (paymentType === 'inbound' ? buyers : suppliers).length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalOpen(false);
                          navigate(paymentType === 'inbound' ? '/dashboard/customers' : '/dashboard/suppliers');
                        }}
                        className="text-xs font-semibold text-primary hover:underline mt-1"
                      >
                        + Add {paymentType === 'inbound' ? 'Customer' : 'Supplier'}
                      </button>
                    )}
                  </div>
                  
                  {linkedPartyId && (
                    <div className="space-y-2 relative group animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Smart Document Link</label>
                      <div className="relative">
                        <File className="absolute left-4 top-1/2 -translate-y-1/2 text-textSecondary/70 group-focus-within:text-primary transition-colors" size={18} />
                        <select 
                          aria-label="Smart Document Link"
                          value={linkedDocId}
                          onChange={(e) => {
                            setLinkedDocId(e.target.value);
                            if (e.target.value) {
                              const doc = pendingDocs.find(d => String(d.id) === e.target.value);
                              if (doc) setAmount(String(round2(doc.pending_amount)));
                            }
                          }}
                          className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-8 text-sm font-bold text-textPrimary outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all appearance-none cursor-pointer"
                        >
                          <option value="">-- Leave Unallocated (Advance) --</option>
                          {pendingDocs.map(d => (
                            <option key={d.id} value={d.id}>
                              {paymentType === 'inbound' ? `Inv: ${d.invoice_number}` : `Batch: ${d.batch_number}`} - Pending {formatINR(d.pending_amount)}
                            </option>
                          ))}
                        </select>
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-textSecondary/70 text-xs">▼</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Step 2: Financial Details */}
              <div className="space-y-5">
                <h3 className="text-sm font-black text-textPrimary uppercase tracking-widest flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/15 border border-primary/30 text-primary flex items-center justify-center text-[10px]">2</span> 
                  Payment Specifics
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-5 pl-0 sm:pl-8">
                  <div className="space-y-3 group md:col-span-2">
                    <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Amount (INR) <span className="text-danger">*</span></label>
                    <div className="relative max-w-md">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-textSecondary/70 font-extrabold text-xl group-focus-within:text-primary">₹</span>
                      <Input 
                        aria-label="Amount (INR)"
                        className={`h-14 pl-10 bg-surface border-border font-black text-2xl text-textPrimary focus:border-primary focus:ring-2 focus:ring-primary/15 rounded-xl transition-all ${exceedsSelectedDoc ? 'border-danger focus:border-danger focus:ring-danger/20 text-danger' : ''}`} 
                        type="number" step="0.01" min="0.01" value={amount} placeholder="0.00" onChange={(e) => setAmount(e.target.value)} required 
                      />
                    </div>
                    {exceedsSelectedDoc && (
                      <p className="text-xs font-bold text-danger flex items-center gap-1"><AlertCircle size={14}/> Amount exceeds the outstanding balance.</p>
                    )}
                    {linkedPartyId && activeDueTotal > 0 && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setAmount(String(activeDueTotal))} className="px-3 py-1 bg-hover hover:bg-border text-textPrimary text-xs font-bold rounded-lg transition-colors">Full Due</button>
                        <button type="button" onClick={() => setAmount(String(round2(activeDueTotal / 2)))} className="px-3 py-1 bg-hover hover:bg-border text-textPrimary text-xs font-bold rounded-lg transition-colors">50%</button>
                      </div>
                    )}
                  </div>
                  
                  <div className="space-y-3 group md:col-span-2">
                    <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Method <span className="text-danger">*</span></label>
                    <div className="flex flex-wrap gap-2.5">
                      {[
                        { id: 'bank_transfer', label: 'Bank Transfer' },
                        { id: 'cash', label: 'Cash' },
                        { id: 'upi', label: 'UPI' },
                        { id: 'cheque', label: 'Cheque' },
                        { id: 'card', label: 'Card' },
                        { id: 'credit', label: 'Credit' }
                      ].map(method => (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => setPaymentMode(method.id)}
                          className={`px-4 py-2 rounded-xl border text-sm font-bold transition-all ${paymentMode === method.id ? 'bg-primary/15 border-primary text-primary ring-1 ring-primary' : 'bg-surface border-border text-textSecondary hover:border-primary/40 hover:text-textPrimary'}`}
                        >
                          {method.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 group">
                    <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Value Date <span className="text-danger">*</span></label>
                    <Input aria-label="Value Date" className="h-12 bg-surface border-border font-bold text-textPrimary focus:border-primary focus:ring-2 focus:ring-primary/15 rounded-xl transition-all px-4" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                  </div>
                  
                  <div className="space-y-2 group">
                    <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Reference ID {requiresReference && <span className="text-danger">*</span>}</label>
                    <Input 
                      aria-label="Reference ID"
                      className={`h-12 bg-surface border-border font-bold text-textPrimary placeholder:font-medium placeholder:text-textSecondary/70 focus:border-primary focus:ring-2 focus:ring-primary/15 rounded-xl transition-all px-4 ${requiresReference && !refNo.trim() ? 'border-warning/60 focus:border-warning' : ''}`} 
                      value={refNo} 
                      onChange={(e) => setRefNo(e.target.value)} 
                      placeholder="UTR, Cheque #, Txn ID..." 
                    />
                    {requiresReference && !refNo.trim() && (
                      <p className="text-xs font-bold text-warning flex items-center gap-1"><AlertCircle size={14}/> Required for this payment method.</p>
                    )}
                  </div>

                  {(paymentMode === 'bank_transfer' || paymentMode === 'cheque') && (
                    <>
                      <div className="space-y-2 group">
                        <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Bank Name</label>
                        <Input
                          aria-label="Bank Name"
                          className="h-12 bg-surface border-border font-medium text-textPrimary rounded-xl px-4"
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          placeholder="e.g. HDFC Bank, SBI..."
                        />
                      </div>
                      <div className="space-y-2 group">
                        <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Account / Cheque Info</label>
                        <Input
                          aria-label="Account Number"
                          className="h-12 bg-surface border-border font-medium text-textPrimary rounded-xl px-4"
                          value={accNo}
                          onChange={(e) => setAccNo(e.target.value)}
                          placeholder="Last 4 digits or account ref"
                        />
                      </div>
                    </>
                  )}

                  <div className="md:col-span-2">
                    <label className="flex items-center gap-2.5 text-sm font-semibold text-textPrimary cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={settleImmediately}
                        onChange={(e) => setSettleImmediately(e.target.checked)}
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      Post & settle immediately (mark as Paid and update outstanding balances)
                    </label>
                  </div>
                  
                  <div className="space-y-2 md:col-span-2 group">
                    <label className="text-xs font-bold text-textSecondary uppercase tracking-wider ml-1">Internal Notes</label>
                    <textarea 
                      value={notes} 
                      onChange={(e) => setNotes(e.target.value)} 
                      rows="2" 
                      placeholder="Add audit tracking details or billing contexts here..."
                      className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-sm font-medium text-textPrimary outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all resize-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter className="mt-0 px-6 sm:px-8 py-4 border-t border-border bg-surface/60 shrink-0 flex items-center justify-between">
              <span className="text-xs font-bold text-textSecondary/70 hidden sm:flex items-center gap-1"><AlertCircle size={14}/> Fields marked with * are required.</span>
              <div className="flex gap-3 ml-auto">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)} className="px-5 h-11 rounded-xl font-bold border-border text-textSecondary hover:bg-hover transition-colors">
                  Cancel
                </Button>
                <Button 
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 h-11 rounded-xl font-bold bg-primary hover:bg-primaryHover text-ctaText shadow-sm transition-all active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2"><div className="w-4 h-4 border-2 border-ctaText/30 border-t-ctaText rounded-full animate-spin"/> Processing</span>
                  ) : settleImmediately ? "Record & Mark Paid" : "Create Draft Record"}
                </Button>
              </div>
            </DialogFooter>
          </form>
          
          {/* Right Side 35%: Summary Pane */}
          <div className="hidden sm:flex sm:w-[35%] bg-[#0B1725] border-l border-border flex-col text-textPrimary relative overflow-hidden">
            <div className="p-7 border-b border-border/70 shrink-0 relative z-10">
              <h3 className="font-black text-lg flex items-center gap-2.5 text-textPrimary">
                <div className="p-1.5 bg-primary/15 rounded-lg">
                  <Activity size={18} className="text-primary" />
                </div>
                Financial Impact
              </h3>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-6 relative z-10 custom-scrollbar-dark">
              {/* Grand Total Hero */}
              <div className="bg-card/80 border border-border p-5 rounded-2xl shadow-lg relative overflow-hidden">
                <div className="flex justify-between items-start mb-2">
                  <p className="text-xs font-black text-textSecondary uppercase tracking-widest">Total Transaction Value</p>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${paymentType === 'inbound' ? 'bg-primary/15 text-primary' : 'bg-danger/15 text-danger'}`}>
                    {paymentType === 'inbound' ? 'Collection' : 'Payout'}
                  </span>
                </div>
                <p className="text-3xl font-black text-textPrimary tracking-tight">{formatINR(numericAmount)}</p>
                
                {linkedPartyId && (
                  <div className="mt-4 pt-4 border-t border-border/60 flex items-center justify-between">
                    <span className="text-xs font-bold text-textSecondary">Party</span>
                    <span className="text-sm font-bold text-textPrimary truncate max-w-[170px]">
                      {(paymentType === 'inbound' ? buyers : suppliers).find(p => String(p.id) === String(linkedPartyId))?.name || "Unknown"}
                    </span>
                  </div>
                )}
                
                <div className="mt-4 space-y-3 text-sm font-medium">
                  <div className="flex justify-between items-center border-b border-border/60 pb-3">
                    <span className="text-textSecondary flex items-center gap-1.5"><CheckCircle size={14} className="text-success"/> Allocated Amount</span>
                    <span className="font-bold bg-success/15 px-2 py-0.5 rounded text-success">{formatINR(linkedDocId ? numericAmount : 0)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1">
                    <span className="text-textSecondary flex items-center gap-1.5"><AlertCircle size={14} className="text-warning"/> Unallocated (Advance)</span>
                    <span className={`font-bold px-2 py-0.5 rounded ${!linkedDocId && numericAmount > 0 ? 'bg-warning/15 text-warning' : 'text-textSecondary'}`}>{formatINR(linkedDocId ? 0 : numericAmount)}</span>
                  </div>
                </div>
              </div>

              {pendingDocs.length > 0 && (
                <div className="animate-in fade-in slide-in-from-right-4 duration-500 delay-150 fill-mode-both">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-black text-textSecondary uppercase tracking-widest">Pending Liabilities</p>
                    <span className="bg-surface border border-border text-xs px-2 py-0.5 rounded-full font-bold text-textPrimary">{pendingDocs.length} Docs</span>
                  </div>
                  
                  <div className="space-y-3">
                    {pendingDocs.map(d => {
                      const isSelected = linkedDocId === String(d.id);
                      const outstandingBefore = round2(d.pending_amount);
                      const outstandingAfter = isSelected ? Math.max(0, round2(outstandingBefore - numericAmount)) : outstandingBefore;
                      
                      return (
                        <div 
                          key={d.id} 
                          className={`p-4 rounded-xl border text-sm transition-all duration-200 cursor-pointer relative overflow-hidden ${
                            isSelected 
                              ? 'bg-primary/15 border-primary/50' 
                              : 'bg-card/60 border-border hover:border-primary/30'
                          }`} 
                          onClick={() => { setLinkedDocId(String(d.id)); setAmount(String(outstandingBefore)); }}
                        >
                          <div className="flex justify-between items-center mb-2.5">
                            <span className="font-black tracking-tight text-textPrimary">{paymentType === 'inbound' ? `Inv: ${d.invoice_number}` : `Batch: ${d.batch_number}`}</span>
                            <span className="text-[10px] font-bold text-textSecondary uppercase bg-surface px-2 py-0.5 rounded">{d.date}</span>
                          </div>
                          
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-textSecondary">Current Due</span>
                              <span className="text-danger font-bold tracking-tight">{formatINR(outstandingBefore)}</span>
                            </div>
                            {isSelected && (
                              <div className="flex items-center justify-between pt-1 border-t border-border/60 mt-1">
                                <span className="text-xs font-medium text-textSecondary">After Payment</span>
                                <span className="text-success font-black tracking-tight">{formatINR(outstandingAfter)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  
                  {/* Risk & Summary Footer */}
                  {linkedDocId && (
                    <div className="mt-5 bg-card/80 p-4 rounded-xl border border-border">
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs font-bold text-textSecondary">Coverage</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                          (numericAmount / (round2(pendingDocs.find(d => String(d.id) === linkedDocId)?.pending_amount) || 1)) >= 1 
                            ? 'bg-success/15 text-success' 
                            : 'bg-warning/15 text-warning'
                        }`}>
                          {(numericAmount / (round2(pendingDocs.find(d => String(d.id) === linkedDocId)?.pending_amount) || 1)) >= 1 ? 'Full Settlement' : 'Partial Settlement'}
                        </span>
                      </div>
                      <p className="text-[11px] text-textSecondary font-medium">Payment covers {Math.min(100, Math.round((numericAmount / (round2(pendingDocs.find(d => String(d.id) === linkedDocId)?.pending_amount) || 1)) * 100))}% of the selected document's outstanding balance.</p>
                    </div>
                  )}
                </div>
              )}
              
              {!linkedPartyId && (
                <div className="h-60 flex flex-col items-center justify-center text-center opacity-70">
                  <div className="w-14 h-14 rounded-full bg-card border border-border flex items-center justify-center mb-3">
                    <User size={22} className="text-textSecondary" />
                  </div>
                  <p className="text-sm font-bold text-textPrimary mb-1">No Party Selected</p>
                  <p className="text-xs font-medium text-textSecondary max-w-[220px]">Select a customer or supplier to view their outstanding balances.</p>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
