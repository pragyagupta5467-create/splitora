import { Link } from 'react-router-dom';
import { formatPaise } from '../utils/money';
import GroupIcon from './GroupIcon';
import UserAvatar from './UserAvatar';

export default function GroupCard({ group }) {
  const balance = group.myBalancePaise || 0;
  const isPositive = balance > 0;
  const isNegative = balance < 0;

  const balanceBadge = isPositive
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
    : isNegative
      ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300'
      : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';

  const balanceLabel = isPositive
    ? `You get ${formatPaise(balance)}`
    : isNegative
      ? `You owe ${formatPaise(Math.abs(balance))}`
      : 'Settled up';

  return (
    <Link
      to={`/groups/${group.id}`}
      className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-lavender-300 hover:shadow-elevated dark:border-slate-800 dark:bg-navy-900 dark:hover:border-lavender-500/50"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <GroupIcon icon={group.icon} size="md" />
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold text-slate-900 group-hover:text-lavender-600 dark:text-white dark:group-hover:text-lavender-300">
                {group.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {group.members.length} members · {group.expenseCount}{' '}
                {group.expenseCount === 1 ? 'expense' : 'expenses'}
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[11px] font-medium text-slate-400">Total spend</p>
            <p className="text-sm font-bold text-slate-900 tabular-nums dark:text-white">
              {formatPaise(group.totalSpentPaise || 0)}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {group.members.map((member) => (
            <div
              key={member.id}
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-0.5 pl-1 pr-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
            >
              <UserAvatar name={member.name} size="sm" />
              <span className="font-medium">{member.name.split(' ')[0]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 dark:border-slate-800">
        <span
          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${balanceBadge}`}
        >
          {balanceLabel}
        </span>
        <span className="text-xs font-semibold text-lavender-600 transition group-hover:translate-x-0.5 dark:text-lavender-300">
          Open ledger →
        </span>
      </div>
    </Link>
  );
}
