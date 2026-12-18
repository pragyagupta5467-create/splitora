import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import { CardGridSkeleton } from '../components/Skeleton';
import { fetchActivityTimeline } from '../services/analyticsService';
import { fetchGroups } from '../services/groupService';
import { getCategoryStyle } from '../utils/categories';
import { formatPaise } from '../utils/money';

export default function ActivityPage() {
  const [activities, setActivities] = useState([]);
  const [groups, setGroups] = useState([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTimeline = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [actRes, grpList] = await Promise.all([
        fetchActivityTimeline({ type: typeFilter, groupId: groupFilter }),
        fetchGroups(),
      ]);
      setActivities(actRes.activities || []);
      setGroups(grpList);
    } catch (err) {
      setError(err.message || 'Failed to load activity timeline.');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, groupFilter]);

  useEffect(() => {
    loadTimeline();
  }, [loadTimeline]);

  return (
    <AppShell
      title="Activity Timeline"
      subtitle="Chronological audit log of every shared expense and settlement"
    >
      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: '', label: 'All activity' },
            { id: 'expense', label: 'Expenses' },
            { id: 'settlement', label: 'Settlements' },
            { id: 'group_created', label: 'Groups' },
          ].map((tab) => (
            <button
              key={tab.id || 'all'}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                typeFilter === tab.id
                  ? 'bg-navy-900 text-white dark:bg-lavender-500'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-navy-900 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          aria-label="Filter by group"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-lavender-500 focus:outline-none dark:border-slate-800 dark:bg-navy-900 dark:text-slate-200"
        >
          <option value="">All groups</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : activities.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-navy-900">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            No matching activity yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Expenses and settlements from your groups will show up here chronologically.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
          <ol className="relative space-y-5 border-l border-slate-200 pl-6 dark:border-slate-800">
            {activities.map((item) => {
              const isExpense = item.type === 'expense';
              const isGroupCreated = item.type === 'group_created';
              const catStyle = getCategoryStyle(item.category);
              return (
                <li key={`${item.type}-${item.id}`} className="relative">
                  <span
                    className={`absolute -left-[31px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white dark:ring-navy-900 ${
                      isExpense
                        ? 'bg-lavender-500'
                        : isGroupCreated
                          ? 'bg-navy-900 dark:bg-lavender-300'
                          : 'bg-emerald-500'
                    }`}
                  />
                  <div className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-navy-950/50 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </span>
                        {isExpense ? (
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${catStyle.pill}`}
                          >
                            {item.category}
                          </span>
                        ) : isGroupCreated ? (
                          <span className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Group Created
                          </span>
                        ) : (
                          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Settlement
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {isExpense
                          ? `${item.actor.name} paid`
                          : isGroupCreated
                            ? `${item.actor.name} created (${item.memberCount} members)`
                            : `${item.fromUser.name} paid ${item.toUser.name}`}{' '}
                        in{' '}
                        <Link
                          to={`/groups/${item.groupId}`}
                          className="font-medium text-lavender-600 hover:underline dark:text-lavender-300"
                        >
                          {item.groupName}
                        </Link>{' '}
                        ·{' '}
                        {new Date(item.createdAt).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      {!isGroupCreated && (
                        <p className="text-base font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatPaise(item.amountPaise)}
                        </p>
                      )}
                      {isExpense && item.mySharePaise > 0 && (
                        <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          Your share: {formatPaise(item.mySharePaise)}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </AppShell>
  );
}

