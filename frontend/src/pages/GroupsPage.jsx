import { useCallback, useEffect, useMemo, useState } from 'react';
import AddExpenseModal from '../components/AddExpenseModal';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import CreateGroupModal from '../components/CreateGroupModal';
import GroupCard from '../components/GroupCard';
import PayNowModal from '../components/PayNowModal';
import { CardGridSkeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import { fetchAllUsers } from '../services/authService';
import { addGroupExpense, createGroup, fetchGroups } from '../services/groupService';
import { formatPaise } from '../utils/money';

const FILTERS = [
  { id: 'all', label: 'All groups' },
  { id: 'owed', label: 'Owed to me' },
  { id: 'owe', label: 'I owe' },
  { id: 'settled', label: 'Settled' },
];

export default function GroupsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [groups, setGroups] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedPayRequest, setSelectedPayRequest] = useState(null);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [groupList, userList] = await Promise.all([fetchGroups(), fetchAllUsers()]);
      setGroups(groupList);
      setUsers(userList);
    } catch (err) {
      setError(err.message || 'Failed to load groups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  async function handleRefreshUsers() {
    const userList = await fetchAllUsers();
    setUsers(userList);
  }

  async function handleCreateGroup(payload) {
    const newGroup = await createGroup(payload);
    setGroups((prev) => [newGroup, ...prev]);
    toast.success(`Group "${newGroup.name}" is ready to split bills.`, 'Group created');
  }

  async function handleSaveExpense(groupId, payload) {
    const result = await addGroupExpense(groupId, payload);
    toast.success(
      `Saved "${result.expense.description}" (${formatPaise(result.expense.amount)})`,
      'Expense added'
    );
    await loadGroups();
    return result;
  }

  function handlePayRequest(reqItem) {
    setSelectedPayRequest(reqItem);
    setPayModalOpen(true);
  }

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((group) => {
      const matchesQuery =
        !q ||
        group.name.toLowerCase().includes(q) ||
        group.members.some((m) => m.name.toLowerCase().includes(q));

      if (!matchesQuery) return false;

      const bal = group.myBalancePaise || 0;
      if (filter === 'owed') return bal > 0;
      if (filter === 'owe') return bal < 0;
      if (filter === 'settled') return bal === 0;
      return true;
    });
  }, [groups, search, filter]);

  return (
    <AppShell
      title="Groups"
      subtitle="Search your shared groups, check balances, or create a new group"
      actions={
        <>
          <button
            type="button"
            onClick={() => setExpenseModalOpen(true)}
            disabled={loading}
            className="rounded-xl bg-lavender-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-lavender-500 disabled:opacity-60"
          >
            + Add Expense
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            disabled={loading}
            className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            + Create Group
          </button>
        </>
      }
    >
      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {/* Search & Filter Toolbar */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by group or member..."
            aria-label="Search groups"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 dark:border-slate-800 dark:bg-navy-900 dark:text-white"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === item.id
                  ? 'bg-navy-900 text-white dark:bg-lavender-500'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-navy-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-navy-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">No groups yet</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            Create your first group to start splitting bills equally and tracking balances.
          </p>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="mt-5 inline-flex items-center rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-lavender-500 dark:hover:bg-lavender-600"
          >
            + Create your first group
          </button>
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-navy-900">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No groups match your filter
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
            className="mt-3 text-xs font-semibold text-lavender-600 hover:underline dark:text-lavender-300"
          >
            Reset search & filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredGroups.map((group) => (
            <GroupCard key={group.id} group={group} />
          ))}
        </div>
      )}

      <CreateGroupModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        users={users}
        currentUser={user}
        onCreateGroup={handleCreateGroup}
        onRefreshUsers={handleRefreshUsers}
      />

      <AddExpenseModal
        isOpen={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        groups={groups}
        currentUserId={user?.id}
        onSaveExpense={handleSaveExpense}
        onRecurringCreated={async (rule) => {
          toast.success(`Scheduled "${rule.description}" (${rule.frequency}).`, 'Recurring added');
          await loadGroups();
        }}
        onPayRequest={handlePayRequest}
      />

      <PayNowModal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        paymentRequest={selectedPayRequest}
        onPaymentStateChanged={loadGroups}
      />
    </AppShell>
  );
}
