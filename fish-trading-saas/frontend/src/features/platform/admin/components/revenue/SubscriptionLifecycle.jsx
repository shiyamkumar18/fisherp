import { Activity } from 'lucide-react';
import clsx from 'clsx';

export function SubscriptionLifecycle({ lifecycle = {} }) {
  const list = [
    { id: 'active', title: 'Active', dot: 'bg-adminSuccess' },
    { id: 'trials', title: 'Trial', dot: 'bg-adminInfo' },
    { id: 'expiring_soon', title: 'Expiring Soon (7d)', dot: 'bg-adminWarning' },
    { id: 'payment_failed', title: 'Payment Failed', dot: 'bg-adminDanger' },
    { id: 'cancelled', title: 'Cancelled / Churned', dot: 'bg-adminMuted' },
    { id: 'paused', title: 'Paused', dot: 'bg-adminMuted' },
    { id: 'grace_period', title: 'Grace Period', dot: 'bg-adminWarning' },
  ].filter((step) => Object.prototype.hasOwnProperty.call(lifecycle, step.id));

  return (
    <section aria-label="Subscription Status Counts" className="bg-adminCard border border-adminBorder rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-adminText uppercase tracking-wider flex items-center gap-1.5">
            <Activity size={14} className="text-adminAccentStrong" /> Subscription Status Counts
          </h3>
          <span className="text-[11px] text-adminMuted block mt-0.5">
            Current lifecycle counts from backend subscription records.
          </span>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-adminBorder p-5 text-center text-xs text-adminMuted">
          Subscription status breakdown is unavailable for this role or workspace.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {list.map((step) => {
            const value = Number(lifecycle[step.id]) || 0;
            return (
              <div
                key={step.id}
                className="flex flex-col justify-between p-4 rounded-xl border bg-adminInput border-adminBorder min-h-[96px]"
              >
                <div className="flex items-center gap-2">
                  <span className={clsx('w-2 h-2 rounded-full shrink-0', step.dot)} />
                  <span className="text-[11px] font-bold text-adminMuted uppercase tracking-wider truncate">
                    {step.title}
                  </span>
                </div>
                <span className="text-2xl font-extrabold text-adminText tabular-nums mt-2">{value}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
