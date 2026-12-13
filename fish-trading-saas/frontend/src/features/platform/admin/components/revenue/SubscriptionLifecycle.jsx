import { Activity } from 'lucide-react';

export function SubscriptionLifecycle({ lifecycle = {} }) {
  const list = [
    { id: 'active', title: 'Active' },
    { id: 'trials', title: 'Trial' },
    { id: 'expiring_soon', title: 'Expiring Soon' },
    { id: 'cancelled', title: 'Cancelled' },
    { id: 'paused', title: 'Paused' },
    { id: 'grace_period', title: 'Grace Period' },
    { id: 'payment_failed', title: 'Payment Failed' }
  ].filter((step) => Object.prototype.hasOwnProperty.call(lifecycle, step.id));

  return (
    <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-6 space-y-4">
      <div>
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest flex items-center gap-1.5">
          <Activity size={13} className="text-indigo-400" /> Subscription Status Counts
        </h3>
        <span className="text-[10px] text-slate-500 block mt-0.5">Current counts returned by the subscription overview API.</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {list.map((step) => {
          const value = Number(lifecycle[step.id]) || 0;
          return (
            <div key={step.id} className="flex flex-col justify-center p-4 rounded-xl border bg-black/30 border-white/5 h-32">
              <div className="z-10">
                <span className="text-2xl font-black text-white">{value}</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mt-1">{step.title}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
