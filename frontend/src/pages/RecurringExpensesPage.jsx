import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import ConfirmDialog from '../components/ConfirmDialog';
import GroupIcon from '../components/GroupIcon';
import { DashboardSkeleton } from '../components/Skeleton';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import { fetchGroups } from '../services/groupService';
import {
  createRecurringExpense,
  deleteRecurringExpense,
  fetchRecurringExpenses,
  stopRecurringExpense,
  updateRecurringExpense,
} from '../services/recurringService';
import { EXPENSE_CATEGORIES } from '../utils/categories';
import { formatPaise, paiseToDecimalString, parseRupeesToPaise } from '../utils/money';

const STATUS_BADGES = {
  ACTIVE:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300',
  PAUSED:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
  STOPPED:
    'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
};

function toDateInput(raw) {
  const d = raw ? new Date(raw) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString().split('T')[0] : d.toISOString().split('T')[0];
}

export default function RecurringExpensesPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [rules, setRules] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create / Edit Recurring Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [groupId, setGroupId] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Utilities & Bills');
  const [amountInput, setAmountInput] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [frequency, setFrequency] = useState('monthly');
  const [startDate, setStartDate] = useState(() => toDateInput());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deletingRule, setDeletingRule] = useState(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ruleList, groupList] = await Promise.all([
        fetchRecurringExpenses(),
        fetchGroups(),
      ]);
      setRules(ruleList);
      setGroups(groupList);
    } catch (err) {
      setError(err.message || 'Unable to load recurring expenses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreateModal() {
    setEditingRule(null);
    setFormError('');
    const firstGrp = groups[0] || null;
    setGroupId(firstGrp?.id || '');
    setDescription('');
    setCategory('Utilities & Bills');
    setAmountInput('');
    setPaidBy(
      firstGrp?.members?.find((m) => m.id === user?.id)?.id || firstGrp?.members?.[0]?.id || ''
    );
    setFrequency('monthly');
    setStartDate(toDateInput());
    setModalOpen(true);
  }

  function openEditModal(rule) {
    setEditingRule(rule);
    setFormError('');
    setGroupId(rule.group?.id || '');
    setDescription(rule.description || '');
    setCategory(rule.category || 'Utilities & Bills');
    setAmountInput(paiseToDecimalString(rule.amount));
    setPaidBy(rule.paidBy?.id || '');
    setFrequency(rule.frequency || 'monthly');
    setStartDate(toDateInput(rule.nextRunAt));
    setModalOpen(true);
  }

  function handleGroupSelect(nextGroupId) {
    setGroupId(nextGroupId);
    const grp = groups.find((g) => g.id === nextGroupId);
    setPaidBy(grp?.members?.find((m) => m.id === user?.id)?.id || grp?.members?.[0]?.id || '');
  }

  async function handleSaveRule(e) {
    e.preventDefault();
    setFormError('');

    const selectedGroup = groups.find((g) => g.id === groupId);
    if (!selectedGroup) {
      setFormError('Select a group first.');
      return;
    }
    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setFormError('Description is required.');
      return;
    }
    const { paise, error: amtErr } = parseRupeesToPaise(amountInput);
    if (amtErr) {
      setFormError(amtErr);
      return;
    }

    setSaving(true);
    try {
      if (editingRule) {
        await updateRecurringExpense(editingRule.id, {
          description: trimmedDesc,
          category,
          amount: paise,
          paidBy,
          frequency,
          nextRunAt: startDate,
        });
        toast.success('Recurring expense schedule updated.', 'Schedule updated');
      } else {
        await createRecurringExpense({
          groupId: selectedGroup.id,
          description: trimmedDesc,
          category,
          amount: paise,
          paidBy,
          participantIds: selectedGroup.members.map((m) => m.id),
          splitType: 'equal',
          frequency,
          startDate,
        });
        toast.success('Recurring expense scheduled.', 'Schedule created');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Could not save recurring expense.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(rule) {
    const nextStatus = rule.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await updateRecurringExpense(rule.id, { status: nextStatus });
      toast.info(`Recurring expense ${nextStatus.toLowerCase()}.`);
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Unable to update schedule status.');
    }
  }

  async function handleStop(rule) {
    try {
      await stopRecurringExpense(rule.id);
      toast.info(`Stopped recurring expense "${rule.description}".`);
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Unable to stop schedule.');
    }
  }

  async function handleConfirmDelete() {
    if (!deletingRule) return;
    setDeletingLoading(true);
    try {
      await deleteRecurringExpense(deletingRule.id);
      toast.info('Recurring schedule deleted.');
      setDeletingRule(null);
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to delete schedule.');
    } finally {
      setDeletingLoading(false);
    }
  }

  const activeRules = rules.filter((r) => r.status === 'ACTIVE');
  const activeMonthlyEstimatePaise = activeRules.reduce((sum, r) => {
    if (r.frequency === 'daily') return sum + r.amount * 30;
    if (r.frequency === 'weekly') return sum + r.amount * 4;
    return sum + r.amount;
  }, 0);
  const totalGeneratedCount = rules.reduce((sum, r) => sum + (r.generatedCount || 0), 0);
  const selectedModalGroup = groups.find((g) => g.id === groupId);

  return (
    <AppShell
      title="Recurring Expenses"
      subtitle="Automate rent, utility bills, Wi-Fi, and shared subscriptions with server-side scheduling"
      actions={
        <button
          type="button"
          disabled={loading || groups.length === 0}
          onClick={openCreateModal}
          className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
        >
          + Add Recurring Expense
        </button>
      }
    >
      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Schedules
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {activeRules.length}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Across your shared groups
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Est. Monthly Recurring Spend
              </p>
              <p className="mt-2 text-2xl font-bold text-lavender-600 tabular-nums dark:text-lavender-300">
                {formatPaise(activeMonthlyEstimatePaise)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Normalized from daily/weekly/monthly rules
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Expenses Auto-Generated
              </p>
              <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                {totalGeneratedCount}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Deduplicated per schedule slot
              </p>
            </div>
          </div>

          {/* Upcoming & All Recurring Rules */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Upcoming & Scheduled Bills ({rules.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Backend scheduler automatically posts due expenses and updates balances
                </p>
              </div>
            </div>

            {rules.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center dark:border-slate-800 dark:bg-navy-950/60">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No recurring expenses configured
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Automate monthly rent, Wi-Fi, electricity, or subscriptions for any group.
                </p>
                {groups.length > 0 && (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="mt-4 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white dark:bg-lavender-500"
                  >
                    + Schedule Recurring Expense
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <GroupIcon icon={rule.group?.icon} size="md" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {rule.description}
                          </p>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              STATUS_BADGES[rule.status] || STATUS_BADGES.ACTIVE
                            }`}
                          >
                            {rule.status}
                          </span>
                          <span className="rounded-md bg-lavender-100 px-2 py-0.5 text-[10px] font-semibold capitalize text-lavender-700 dark:bg-lavender-500/20 dark:text-lavender-300">
                            {rule.frequency}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          <Link
                            to={`/groups/${rule.group?.id}`}
                            className="font-medium text-lavender-600 hover:underline dark:text-lavender-300"
                          >
                            {rule.group?.name}
                          </Link>{' '}
                          · Paid by {rule.paidBy?.name} · Next due:{' '}
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {new Date(rule.nextRunAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>{' '}
                          · {rule.generatedCount} generated
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                      <span className="mr-2 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                        {formatPaise(rule.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(rule)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200"
                      >
                        Edit
                      </button>
                      {rule.status !== 'STOPPED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(rule)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200"
                          >
                            {rule.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStop(rule)}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300"
                          >
                            Stop
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeletingRule(rule)}
                        className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:bg-navy-900 dark:text-rose-400"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Schedule Create/Edit Modal matching AddExpenseModal design */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {editingRule ? 'Edit Recurring Expense' : 'New Recurring Expense'}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Automatically logs shared expenses on the selected cadence.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                className="rounded-lg p-1 text-sm text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="mt-5 space-y-4">
              <AlertBanner type="error" message={formError} onDismiss={() => setFormError('')} />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Group
                  </label>
                  <select
                    value={groupId}
                    onChange={(e) => handleGroupSelect(e.target.value)}
                    disabled={Boolean(editingRule) || saving}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Frequency
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value)}
                    disabled={saving}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Monthly Rent, Fiber Internet"
                  disabled={saving}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Amount (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="1200.00"
                    disabled={saving}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {editingRule ? 'Next Run Date' : 'Start Date'}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    disabled={saving}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Paid By
                  </label>
                  <select
                    value={paidBy}
                    onChange={(e) => setPaidBy(e.target.value)}
                    disabled={saving}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  >
                    {(selectedModalGroup?.members || []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.id === user?.id ? '(You)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    disabled={saving}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white dark:bg-lavender-500"
                >
                  {saving && <Spinner size="sm" className="border-white/40 border-t-white" />}
                  <span>{saving ? 'Saving...' : editingRule ? 'Update Schedule' : 'Create Schedule'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deletingRule)}
        title="Delete Recurring Expense?"
        description={`Remove "${deletingRule?.description}" schedule? Already generated expenses in the group ledger will stay intact.`}
        confirmLabel="Delete Schedule"
        variant="danger"
        loading={deletingLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingRule(null)}
      />
    </AppShell>
  );
}

