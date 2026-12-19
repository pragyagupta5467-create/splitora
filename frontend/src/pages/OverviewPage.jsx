import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AddExpenseModal from '../components/AddExpenseModal';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import { CategoryBreakdownChart, MonthlySpendingChart } from '../components/Charts';
import CreateGroupModal from '../components/CreateGroupModal';
import GroupCard from '../components/GroupCard';
import PayNowModal from '../components/PayNowModal';
import { DashboardSkeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import { fetchDashboardOverview } from '../services/analyticsService';
import { fetchAllUsers } from '../services/authService';
import { addGroupExpense, createGroup } from '../services/groupService';
import { getCategoryStyle } from '../utils/categories';
import { formatPaise } from '../utils/money';

export default function OverviewPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedPayRequest, setSelectedPayRequest] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashData, userList] = await Promise.all([
        fetchDashboardOverview(),
        fetchAllUsers(),
      ]);
      setOverview(dashData);
      setUsers(userList);
    } catch (err) {
      setError(err.message || 'Unable to load financial overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleRefreshUsers() {
    const userList = await fetchAllUsers();
    setUsers(userList);
  }

  async function handleCreateGroup(payload) {
    const created = await createGroup(payload);
    toast.success(`Group "${created.name}" created`, 'Group added');
    await loadData();
  }

  async function handleSaveExpense(groupId, payload) {
    const result = await addGroupExpense(groupId, payload);
    toast.success(
      `Saved "${result.expense.description}" (${formatPaise(result.expense.amount)})`,
      'Expense added'
    );
    await loadData();
    return result;
  }

  function handlePayRequest(reqItem) {
    setSelectedPayRequest(reqItem);
    setPayModalOpen(true);
  }

  const summary = overview?.summary || {
    totalGroupExpensesPaise: 0,
    totalPaidByMePaise: 0,
    amountIOwePaise: 0,
    amountOwedToMePaise: 0,
    netBalancePaise: 0,
    groupCount: 0,
    expenseCount: 0,
  };

  return (
    <AppShell
      title={`Welcome back, ${user?.name?.split(' ')[0] || 'Member'}`}
      subtitle="Real-time financial overview across your shared groups"
      actions={
        <>
          <button
            type="button"
            onClick={() => setExpenseModalOpen(true)}
            disabled={loading}
            className="rounded-xl bg-lavender-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-lavender-500 disabled:opacity-60"
          >
            + Add Expense
          </button>
          <button
            type="button"
            onClick={() => setGroupModalOpen(true)}
            disabled={loading}
            className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            + Create Group
          </button>
          <Link
            to="/settlements"
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Settle Balances
          </Link>
        </>
      }
    >
      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Group Expenses
              </p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
                {formatPaise(summary.totalGroupExpensesPaise)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Across {summary.groupCount} {summary.groupCount === 1 ? 'group' : 'groups'} ·{' '}
                {summary.expenseCount} expenses
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Paid by Me
              </p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-lavender-600 tabular-nums dark:text-lavender-300">
                {formatPaise(summary.totalPaidByMePaise)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Direct payments logged
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200/70 bg-white p-5 shadow-card dark:border-rose-900/40 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Amount I Owe</p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-rose-600 tabular-nums dark:text-rose-400">
                {formatPaise(summary.amountIOwePaise)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Payable across groups
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/70 bg-white p-5 shadow-card dark:border-emerald-900/40 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Amount Others Owe Me
              </p>
              <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400">
                {formatPaise(summary.amountOwedToMePaise)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Receivable across groups
              </p>
            </div>
          </section>

          {/* Charts Row */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Monthly Spending
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Group total vs your paid contributions
                  </p>
                </div>
                <Link
                  to="/analytics"
                  className="text-xs font-semibold text-lavender-600 hover:text-lavender-700 dark:text-lavender-300"
                >
                  Deep dive →
                </Link>
              </div>
              <MonthlySpendingChart data={overview?.monthlySpending || []} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-5">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Category Breakdown
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Distribution across recorded expenses
                </p>
              </div>
              <CategoryBreakdownChart items={overview?.categoryBreakdown || []} />
            </div>
          </section>

          {/* Groups + Recent Transactions */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  My Groups
                </h2>
                <Link
                  to="/groups"
                  className="text-xs font-semibold text-lavender-600 hover:text-lavender-700 dark:text-lavender-300"
                >
                  View all →
                </Link>
              </div>

              {(overview?.myGroups || []).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-navy-900">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    No groups yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Create a group with registered members to start splitting bills.
                  </p>
                  <button
                    type="button"
                    onClick={() => setGroupModalOpen(true)}
                    className="mt-4 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white dark:bg-lavender-500"
                  >
                    + Create your first group
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {overview.myGroups.slice(0, 4).map((grp) => (
                    <GroupCard key={grp.id} group={grp} />
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Recent Transactions
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Latest expenses & settlements
                  </p>
                </div>
                <Link
                  to="/activity"
                  className="text-xs font-semibold text-lavender-600 hover:text-lavender-700 dark:text-lavender-300"
                >
                  Timeline →
                </Link>
              </div>

              {(overview?.recentTransactions || []).length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center dark:border-slate-800 dark:bg-navy-950/60">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    No transactions recorded
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Click "+ Add Expense" above to log your first shared expense.
                  </p>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.recentTransactions.map((tx) => {
                    const catStyle = getCategoryStyle(tx.category);
                    return (
                      <li key={`${tx.type}-${tx.id}`} className="py-3 first:pt-1 last:pb-1">
                        <Link
                          to={`/groups/${tx.groupId}`}
                          className="flex items-center justify-between gap-3 rounded-lg transition hover:opacity-80"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                              {tx.title}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <span>{tx.groupName}</span>
                              <span>·</span>
                              {tx.type === 'expense' ? (
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${catStyle.pill}`}
                                >
                                  {tx.category}
                                </span>
                              ) : (
                                <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                                  Settlement
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                              {formatPaise(tx.amountPaise)}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {tx.type === 'expense'
                                ? tx.isPaidByMe
                                  ? 'You paid'
                                  : `${tx.actor.name.split(' ')[0]} paid`
                                : `${tx.fromUser.name.split(' ')[0]} → ${tx.toUser.name.split(' ')[0]}`}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}

      <CreateGroupModal
        isOpen={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        users={users}
        currentUser={user}
        onCreateGroup={handleCreateGroup}
        onRefreshUsers={handleRefreshUsers}
      />

      <AddExpenseModal
        isOpen={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        groups={overview?.myGroups || []}
        currentUserId={user?.id}
        onSaveExpense={handleSaveExpense}
        onRecurringCreated={async (rule) => {
          toast.success(`Scheduled "${rule.description}" (${rule.frequency}).`, 'Recurring added');
          await loadData();
        }}
        onPayRequest={handlePayRequest}
      />

      <PayNowModal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        paymentRequest={selectedPayRequest}
        onPaymentStateChanged={loadData}
      />
    </AppShell>
  );
}
