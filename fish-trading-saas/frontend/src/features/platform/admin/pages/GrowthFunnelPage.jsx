import React, { useEffect, useState } from "react";
import { api } from "@/services/core/apiClient";
import { 
  TrendingUp, Users, UserPlus, Target, DollarSign, Activity, AlertTriangle,
  ArrowUpRight, ArrowRight, Zap, MoreHorizontal, Mail, ShieldAlert,
  TerminalSquare, KanbanSquare, CheckCircle2, RefreshCw
} from "lucide-react";
import { useToast } from "@/components/shared/toast-provider";
import clsx from "clsx";
import { formatINR } from "@/utils/currency";
import { safeObjectAccess } from "@/utils/security/safeAccess";

export default function GrowthFunnelPage() {
  const [kpis, setKpis] = useState(null);
  const [funnelData, setFunnelData] = useState(null);
  const [kanban, setKanban] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [plans, setPlans] = useState([]);
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const { push: toast } = useToast();

  const loadData = async () => {
    setLoading(true);
    try {
      const [kRes, fRes, knRes, tRes, pRes, aRes] = await Promise.allSettled([
        api.get("/platform/growth/kpis/"),
        api.get("/platform/growth/funnel/"),
        api.get("/platform/growth/kanban/"),
        api.get("/platform/growth/tenants/"),
        api.get("/platform/growth/plans/"),
        api.get("/platform/growth/actions/"),
      ]);
      if (kRes.status === "fulfilled") setKpis(kRes.value.data?.kpis || null);
      if (fRes.status === "fulfilled") setFunnelData(fRes.value.data || null);
      if (knRes.status === "fulfilled") setKanban(knRes.value.data?.board || null);
      if (tRes.status === "fulfilled") setTenants(tRes.value.data?.results || []);
      if (pRes.status === "fulfilled") setPlans(pRes.value.data?.results || []);
      if (aRes.status === "fulfilled") setActions(aRes.value.data?.actions || []);
      if ([kRes, fRes, knRes, tRes].every((r) => r.status === "rejected")) {
        toast({ message: "Failed to load growth telemetry", variant: "error" });
      }
    } catch (error) {
      console.error(error);
      toast({ message: "Failed to load growth telemetry", variant: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAction = async (actionStr, id = null) => {
    try {
      await api.post(`/platform/growth/tenants/`, { action: actionStr, tenant_id: id });
      toast({ message: `Action '${actionStr}' executed successfully.` });
    } catch (err) {
      toast({ message: `Failed to execute action`, variant: "error" });
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex justify-center items-center h-full">
        <Activity className="animate-spin text-adminAccentStrong w-8 h-8" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 max-w-[1600px] mx-auto custom-scrollbar">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-adminBorder">
        <div>
          <h1 className="text-2xl font-bold text-adminText tracking-tight flex items-center gap-2">
            Growth Intelligence
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 uppercase tracking-wider border border-emerald-500/20">
              Live
            </span>
          </h1>
          <p className="text-adminMuted text-sm mt-1">Tenant acquisition, lifecycle pipeline, and MRR intelligence.</p>
        </div>
        <div className="flex items-center gap-4">
          <button onClick={loadData} className="px-3 py-2 bg-adminElevated text-adminText rounded-lg text-sm font-medium hover:bg-adminHover flex items-center gap-2 border border-adminBorder transition-colors">
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {/* Executive KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KPICard title="Total MRR" value={kpis?.mrr?.value} sub={kpis?.mrr?.sub} trend={kpis?.mrr?.trend} icon={DollarSign} color="emerald" />
        <KPICard title="Active Tenants" value={kpis?.active_paying?.value} sub={kpis?.active_paying?.sub} trend={kpis?.active_paying?.trend} icon={Users} color="indigo" />
        <KPICard title="New Signups" value={kpis?.new_signups?.value} sub={kpis?.new_signups?.sub} trend={kpis?.new_signups?.trend} icon={UserPlus} color="purple" />
        <KPICard title="Total Accounts" value={kpis?.total_tenants?.value} sub={kpis?.total_tenants?.sub} trend={kpis?.total_tenants?.trend} icon={Target} color="blue" />
        <KPICard title="Churn Risk" value={kpis?.churn_risk?.value} sub={kpis?.churn_risk?.sub} trend={kpis?.churn_risk?.trend} icon={AlertTriangle} color="rose" alert={kpis?.churn_risk?.value > 5} />
      </div>

      {/* Visual Funnel & MRR Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Activation Funnel */}
        <div className="bg-adminCard border border-adminBorder rounded-2xl p-6">
          <h3 className="text-sm font-bold text-adminText uppercase tracking-wider mb-6 flex items-center gap-2">
            <TrendingUp size={16} className="text-adminAccentStrong" /> SaaS Activation Funnel
          </h3>
          <div className="space-y-4">
            {funnelData?.funnel?.map((stage, i) => {
              const max = Math.max(...funnelData.funnel.map(s => s.value), 1);
              const pct = (stage.value / max) * 100;
              return (
                <div key={stage.stage} className="relative">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-bold text-adminText">{stage.stage}</span>
                    <span className="text-adminMuted font-mono">{stage.value} <span className="text-adminMuted">({stage.conversion})</span></span>
                  </div>
                  <div className="h-4 bg-adminElevated rounded-full overflow-hidden w-full relative">
                    <div 
                      className="h-full rounded-full transition-all duration-1000"
                      style={{ width: `${pct}%`, backgroundColor: stage.color }}
                    />
                  </div>
                  {i < funnelData.funnel.length - 1 && (
                    <div className="flex justify-center -my-2 relative z-10">
                      <div className="bg-adminCard border border-adminBorder rounded-full p-0.5">
                        <ArrowRight size={10} className="text-adminMuted rotate-90" />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* MRR Trend */}
        <div className="lg:col-span-2 bg-adminCard border border-adminBorder rounded-2xl p-6">
          <h3 className="text-sm font-bold text-adminText uppercase tracking-wider mb-6">MRR Growth Trend (6 Mo)</h3>
          <div className="h-[250px] w-full flex items-end justify-between px-2 pt-4">
            {funnelData?.mrr_trend?.map((d, i) => (
              <div key={i} className="flex-1 flex flex-col justify-end items-center px-1">
                <div className="w-full bg-emerald-500/40 border-t border-emerald-500/50 rounded-t" style={{ height: `${Math.min(100, (d.mrr / 50000) * 100)}%` }}></div>
                <span className="text-[10px] text-adminMuted mt-2 font-mono">{d.month}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tenant Lifecycle Kanban */}
      <div>
        <h3 className="text-sm font-bold text-adminText uppercase tracking-wider mb-4 flex items-center gap-2">
          <KanbanSquare size={16} className="text-adminAccentStrong" /> Tenant Lifecycle Pipeline
        </h3>
        <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
          <KanbanColumn title="Lead" data={kanban?.lead} color="slate" />
          <KanbanColumn title="Onboarding (Trial)" data={kanban?.onboarding} color="blue" />
          <KanbanColumn title="Active (Paid)" data={kanban?.active} color="emerald" />
          <KanbanColumn title="At Risk" data={kanban?.at_risk} color="amber" />
          <KanbanColumn title="Churned" data={kanban?.churned} color="rose" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Growth Actions Center & Plan Performance */}
        <div className="space-y-6">
          <div className="bg-adminCard border border-adminAccent/30 rounded-2xl p-5 shadow-[0_0_15px_rgba(99,102,241,0.05)]">
            <h3 className="text-sm font-bold text-adminAccentStrong uppercase tracking-wider mb-4 flex items-center gap-2">
              <Zap size={16} /> Recommended Actions
            </h3>
            <div className="space-y-3">
              {actions?.map((act, i) => (
                <div key={i} className="bg-adminElevated border border-adminBorder p-3 rounded-lg flex justify-between items-center group">
                  <div>
                    <div className="text-xs font-bold text-adminText">{act.title}</div>
                    <div className={clsx("text-[10px] font-bold uppercase tracking-widest mt-1", act.priority === 'High' ? "text-rose-400" : act.priority === 'Medium' ? "text-amber-400" : "text-emerald-400")}>{act.priority} Priority</div>
                  </div>
                  <button onClick={() => handleAction(act.action)} className="opacity-100 sm:opacity-85 sm:group-hover:opacity-100 px-2 py-1 bg-adminAccentStrong text-adminCtaText font-bold rounded text-[10px] font-bold transition-all">
                    {act.action}
                  </button>
                </div>
              ))}
              {actions?.length === 0 && (
                <div className="text-sm text-adminMuted text-center py-4">No immediate actions recommended.</div>
              )}
            </div>
          </div>

          <div className="bg-adminCard border border-adminBorder rounded-2xl p-5">
            <h3 className="text-sm font-bold text-adminText uppercase tracking-wider mb-4">Plan Intelligence</h3>
            <div className="space-y-3">
              {plans?.map((plan, i) => (
                <div key={i} className="flex justify-between items-center p-3 border border-adminBorder bg-adminCard rounded-lg">
                  <div>
                    <div className="font-bold text-adminText">{plan.plan}</div>
                    <div className="text-[10px] text-adminMuted font-mono">{plan.tenants} Tenants • ${plan.mrr} MRR</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-emerald-400">+{plan.growth}% Gr</div>
                    <div className="text-xs font-bold text-rose-400">-{plan.churn}% Ch</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actionable Tenant Table */}
        <div className="lg:col-span-2 bg-adminCard border border-adminBorder rounded-2xl overflow-hidden shadow-2xl flex flex-col h-[600px]">
          <div className="p-5 border-b border-adminBorder bg-adminElevated shrink-0 flex justify-between items-center">
            <div>
              <h3 className="text-base font-bold text-adminText flex items-center gap-2">
                <Target size={18} className="text-adminAccentStrong" /> Tenant Intelligence
              </h3>
              <p className="text-xs text-adminMuted mt-1">Deep analysis of tenant health and risk.</p>
            </div>
            <div className="flex gap-2">
               <input type="text" placeholder="Search tenants..." className="bg-adminElevated border border-adminBorder rounded-md px-3 py-1.5 text-xs text-adminText focus:outline-none focus:border-adminAccentStrong" />
            </div>
          </div>
          
          <div className="overflow-y-auto custom-scrollbar flex-1">
            <table className="w-full text-sm text-left">
              <thead className="text-[10px] text-adminMuted uppercase font-bold tracking-widest bg-adminElevated border-b border-adminBorder sticky top-0 z-10">
                <tr>
                  <th className="px-5 py-3">Tenant</th>
                  <th className="px-5 py-3">Plan / MRR</th>
                  <th className="px-5 py-3">Health Score</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-adminBorder">
                {tenants?.map((t) => (
                  <tr key={t.id} className="hover:bg-adminCard transition-colors group">
                    <td className="px-5 py-4">
                      <div className="font-bold text-adminText">{t.name}</div>
                      <div className="text-[10px] text-adminMuted mt-0.5">{t.users} Users • Active {t.last_active}</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="text-xs font-bold text-adminText">{t.plan}</div>
                      <div className="text-[10px] font-mono text-emerald-400">{formatINR(t.mrr)}</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <span className={clsx("w-2 h-2 rounded-full", t.risk_level === 'Critical' ? "bg-rose-500 animate-pulse" : t.risk_level === 'Warning' ? "bg-amber-500" : "bg-emerald-500")}></span>
                        <span className={clsx(
                          "text-xs font-bold px-2 py-0.5 rounded border",
                          t.risk_level === 'Critical' ? "text-rose-400 bg-rose-500/10 border-rose-500/20" : 
                          t.risk_level === 'Warning' ? "text-amber-400 bg-amber-500/10 border-amber-500/20" : 
                          "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                        )}>{t.risk_level}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right relative">
                      <div className="flex justify-end gap-2 opacity-100 sm:opacity-85 sm:group-hover:opacity-100 transition-opacity">
                        <button onClick={() => handleAction('impersonate', t.id)} title="Impersonate" className="p-1.5 bg-adminElevated hover:bg-adminAccent hover:text-adminText text-adminMuted rounded transition-colors">
                          <TerminalSquare size={14} />
                        </button>
                        <button onClick={() => handleAction('email', t.id)} title="Email" className="p-1.5 bg-adminElevated hover:bg-adminAccent hover:text-adminText text-adminMuted rounded transition-colors">
                          <Mail size={14} />
                        </button>
                        <button onClick={() => handleAction('suspend', t.id)} title="Suspend" className="p-1.5 bg-adminElevated hover:bg-rose-500 hover:text-adminText text-adminMuted rounded transition-colors">
                          <ShieldAlert size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {tenants?.length === 0 && (
                  <tr>
                    <td colSpan="4" className="px-5 py-12 text-center text-adminMuted">
                      No tenant data available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}


// Sub-components

function KPICard({ title, value, sub, icon: Icon, color, trend, alert }) {
  const colorMap = {
    emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    indigo: "text-adminAccentStrong bg-adminAccentSoft border-adminAccent/30",
    amber: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    purple: "text-adminAccentStrong bg-adminAccentSoft border-adminAccent/35",
    blue: "text-blue-400 bg-blue-500/10 border-blue-500/20",
    rose: "text-rose-400 bg-rose-500/10 border-rose-500/20",
  };
  const textColorMap = {
    emerald: "text-emerald-400", indigo: "text-adminAccentStrong", amber: "text-amber-400",
    purple: "text-adminAccentStrong", blue: "text-adminInfo", rose: "text-adminDanger",
  };
  const safeColorClass = safeObjectAccess(colorMap, color, "text-adminMuted bg-slate-500/10 border-slate-500/20");
  const textColor = safeObjectAccess(textColorMap, color, "text-adminMuted");

  return (
    <div className={clsx("bg-adminCard border border-adminBorder rounded-2xl p-5 relative overflow-hidden group", alert && "border-rose-500/30 shadow-[0_0_15px_rgba(244,63,94,0.1)]")}>
      {alert && <div className="absolute top-0 right-0 w-12 h-12 bg-rose-500/10 rounded-bl-full border-b border-l border-rose-500/10 -mr-2 -mt-2"></div>}
      <div className="flex justify-between items-start mb-4">
        <div className={clsx("p-2 rounded-xl border", safeColorClass)}>
          <Icon size={16} />
        </div>
        {trend !== undefined && (
          <span className={clsx("text-xs font-bold flex items-center", trend >= 0 ? "text-emerald-400" : "text-rose-400")}>
            <ArrowUpRight size={12} className={trend < 0 ? "rotate-90" : ""} /> {Math.abs(trend)}%
          </span>
        )}
      </div>
      <div>
        <div className={clsx("text-2xl font-black mb-1", textColor)}>{value ?? '--'}</div>
        <div className="text-xs font-bold text-adminMuted uppercase tracking-wider">{title}</div>
        {sub && <div className="text-[10px] text-adminMuted mt-2 font-medium">{sub}</div>}
      </div>
    </div>
  );
}

function KanbanColumn({ title, data, color }) {
  const colorMap = {
    slate: "border-slate-500/20 text-adminMuted bg-slate-500/10",
    blue: "border-blue-500/20 text-blue-400 bg-blue-500/10",
    emerald: "border-emerald-500/20 text-emerald-400 bg-emerald-500/10",
    amber: "border-amber-500/20 text-amber-400 bg-amber-500/10",
    rose: "border-rose-500/20 text-rose-400 bg-rose-500/10",
  };
  const safeColorClass = safeObjectAccess(colorMap, color, "border-slate-500/20 text-adminMuted bg-slate-500/10");

  return (
    <div className="w-[280px] shrink-0 flex flex-col h-[400px] bg-adminCard border border-adminBorder rounded-xl">
      <div className="p-3 border-b border-adminBorder flex justify-between items-center bg-adminElevated rounded-t-xl">
        <div className="text-xs font-bold text-adminText uppercase tracking-wider">{title}</div>
        <div className={clsx("text-[10px] font-bold px-2 py-0.5 rounded border", safeColorClass)}>
          {data?.length || 0}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-3">
        {data?.map(item => (
          <div key={item.id} className="bg-adminElevated border border-adminBorder p-3 rounded-lg hover:border-adminBorder transition-colors cursor-pointer group">
            <div className="font-bold text-adminText text-sm mb-1 truncate">{item.name}</div>
            <div className="flex justify-between text-[10px] text-adminMuted font-mono mb-3">
              <span>{item.plan}</span>
              <span className="text-emerald-400">{formatINR(item.mrr)}</span>
            </div>
            <div className="text-[10px] text-adminMuted border-t border-adminBorder pt-2 flex justify-between items-center">
              <span>{item.signup_date}</span>
              <ArrowRight size={10} className="opacity-100 sm:opacity-85 sm:group-hover:opacity-100 transition-opacity text-adminAccentStrong" />
            </div>
          </div>
        ))}
        {(!data || data.length === 0) && (
          <div className="h-full flex flex-col items-center justify-center text-adminMuted space-y-2 py-8">
            <CheckCircle2 size={16} />
            <span className="text-xs">Empty</span>
          </div>
        )}
      </div>
    </div>
  )
}
