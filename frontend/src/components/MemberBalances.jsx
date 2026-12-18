import { formatPaise } from '../utils/money';
import UserAvatar from './UserAvatar';

export default function MemberBalances({ balances, currentUserId }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Member Balances</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Balance = Total Paid − Total Share Owed (with settlements applied)
        </p>
      </div>

      <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
        {balances.map((entry) => {
          const isPositive = entry.balancePaise > 0;
          const isNegative = entry.balancePaise < 0;
          const isCurrentUser = entry.user.id === currentUserId;

          const badgeClasses = isPositive
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
            : isNegative
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300'
              : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';

          const statusText = isPositive
            ? `Gets back ${formatPaise(entry.balancePaise)}`
            : isNegative
              ? `Owes ${formatPaise(Math.abs(entry.balancePaise))}`
              : 'Settled up';

          return (
            <div
              key={entry.user.id}
              className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <UserAvatar name={entry.user.name} />
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {entry.user.name}
                    {isCurrentUser && (
                      <span className="ml-1.5 text-xs font-normal text-lavender-600 dark:text-lavender-300">
                        (You)
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    Paid {formatPaise(entry.totalPaidPaise)} · Share{' '}
                    {formatPaise(entry.totalSharePaise)}
                  </p>
                </div>
              </div>

              <span
                className={`inline-flex w-fit items-center rounded-lg border px-3 py-1 text-xs font-semibold tabular-nums ${badgeClasses}`}
              >
                {statusText}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
