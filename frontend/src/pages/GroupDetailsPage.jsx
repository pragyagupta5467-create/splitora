import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AddExpenseModal from '../components/AddExpenseModal';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import ConfirmDialog from '../components/ConfirmDialog';
import ExpenseList from '../components/ExpenseList';
import GroupIcon from '../components/GroupIcon';
import InviteMembersModal from '../components/InviteMembersModal';
import MemberBalances from '../components/MemberBalances';
import PayNowModal from '../components/PayNowModal';
import PaymentStatusBadge from '../components/PaymentStatusBadge';
import SettleUpModal from '../components/SettleUpModal';
import { DashboardSkeleton } from '../components/Skeleton';
import UserAvatar from '../components/UserAvatar';
import WhoPaysWhom from '../components/WhoPaysWhom';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import {
  addGroupExpense,
  deleteGroupExpense,
  downloadGroupExpensesCsv,
  fetchGroupDetails,
  recordGroupSettlement,
  updateGroupExpense,
} from '../services/groupService';
import { createRequestFromSettlement } from '../services/paymentService';
import { fetchRecurringExpenses } from '../services/recurringService';
import { formatPaise } from '../utils/money';

export default function GroupDetailsPage() {
  const { id: groupId } = useParams();
  const { user } = useAuth();
  const toast = useToast();

  const [details, setDetails] = useState(null);
  const [recurringRules, setRecurringRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [deletingExpense, setDeletingExpense] = useState(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState(null);

  const [payNowOpen, setPayNowOpen] = useState(false);
  const [selectedPayRequest, setSelectedPayRequest] = useState(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const loadGroupDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [data, recurringList] = await Promise.all([
        fetchGroupDetails(groupId),
        fetchRecurringExpenses(groupId).catch(() => []),
      ]);
      setDetails(data);
      setRecurringRules(recurringList);
    } catch (err) {
      setError(err.message || 'Unable to load group details.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    loadGroupDetails();
  }, [loadGroupDetails]);

  async function handleAddExpense(targetGroupId, payload) {
    const result = await addGroupExpense(targetGroupId, payload);
    const refreshed = await fetchGroupDetails(targetGroupId);
    setDetails(refreshed);
    toast.success(
      `Added "${result.expense.description}" (${formatPaise(result.expense.amount)}) and generated payment requests.`,
      'Expense saved'
    );
    return result;
  }

  async function handleUpdateExpense(targetGroupId, expenseId, payload) {
    const result = await updateGroupExpense(targetGroupId, expenseId, payload);
    const refreshed = await fetchGroupDetails(targetGroupId);
    setDetails(refreshed);
    toast.success(
      `Updated "${result.expense.description}" (${formatPaise(result.expense.amount)}).`,
      'Expense updated'
    );
    return result;
  }

  async function handleConfirmDeleteExpense() {
    if (!deletingExpense) return;
    setDeletingLoading(true);
    try {
      await deleteGroupExpense(groupId, deletingExpense.id);
      const refreshed = await fetchGroupDetails(groupId);
      setDetails(refreshed);
      toast.info(`Deleted "${deletingExpense.description}" and recalculated balances.`);
      setDeletingExpense(null);
    } catch (err) {
      toast.error(err.message || 'Unable to delete expense.');
    } finally {
      setDeletingLoading(false);
    }
  }

  async function handleRecurringCreated(rule) {
    toast.success(`Scheduled "${rule.description}" (${rule.frequency}).`, 'Recurring added');
    await loadGroupDetails();
  }

  async function handleRecordSettlement(payload) {
    const created = await recordGroupSettlement(groupId, payload);
    const refreshed = await fetchGroupDetails(groupId);
    setDetails(refreshed);
    toast.success(
      `${created.fromUser.name} paid ${created.toUser.name} ${formatPaise(created.amount)}`,
      'Settlement recorded'
    );
  }

  function handleQuickSettle(transfer) {
    setSelectedTransfer(transfer);
    setSettleModalOpen(true);
  }

  function handleOpenEmptySettle() {
    setSelectedTransfer(null);
    setSettleModalOpen(true);
  }

  async function handlePaySmartSettlement(transfer) {
    try {
      const paymentRequest = await createRequestFromSettlement({
        groupId,
        toUser: transfer.to.id,
        amount: transfer.amountPaise,
      });
      setSelectedPayRequest(paymentRequest);
      setPayNowOpen(true);
    } catch (err) {
      toast.error(err.message || 'Could not create UPI payment request.');
    }
  }

  function handleOpenPayRequest(reqItem) {
    setSelectedPayRequest(reqItem);
    setPayNowOpen(true);
  }

  async function handleExportCsv() {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      const { blob, filename } = await downloadGroupExpensesCsv(groupId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded ${filename}`, 'Export complete');
    } catch (err) {
      toast.error(err.message || 'Could not export expenses CSV.');
    } finally {
      setExportingCsv(false);
    }
  }

  const myBalanceEntry = details?.balances?.find((b) => b.user.id === user?.id);
  const myBalance = myBalanceEntry?.balancePaise || 0;
  const paymentRequests = details?.paymentRequests || [];

  return (
    <AppShell
      title={details?.group?.name || 'Group Ledger'}
      subtitle={
        details
          ? `${details.group.members.length} members · ${details.group.expenseCount} recorded expenses`
          : 'Group financial overview and split ledger'
      }
      actions={
        details && (
          <>
            <button
              type="button"
              disabled={exportingCsv}
              onClick={handleExportCsv}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {exportingCsv ? 'Exporting...' : 'Export CSV'}
            </button>
            <button
              type="button"
              onClick={() => setInviteModalOpen(true)}
              className="rounded-xl border border-lavender-200 bg-lavender-50 px-3.5 py-2 text-xs font-semibold text-lavender-700 transition hover:bg-lavender-100 dark:border-lavender-700/60 dark:bg-lavender-950/50 dark:text-lavender-300"
            >
              Invite Members
            </button>
            <button
              type="button"
              onClick={handleOpenEmptySettle}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              Record Settlement
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setAddExpenseOpen(true);
              }}
              className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-lavender-500 dark:hover:bg-lavender-600"
            >
              + Add Expense
            </button>
          </>
        )
      }
    >
      <div className="mb-5 flex items-center justify-between">
        <Link
          to="/groups"
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          ← Back to Groups
        </Link>
      </div>

      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : !details ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-navy-900">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            Unable to display group
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {error || 'You may not have permission to access this group.'}
          </p>
          <Link
            to="/groups"
            className="mt-5 inline-flex rounded-xl bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-lavender-500"
          >
            Return to groups
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Group Financial Overview Banner */}
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Group Spend
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {formatPaise(details.group.totalSpentPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Paid by You</p>
              <p className="mt-1.5 text-2xl font-bold text-lavender-600 tabular-nums dark:text-lavender-300">
                {formatPaise(myBalanceEntry?.totalPaidPaise || 0)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Your Net Balance
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums ${
                  myBalance > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : myBalance < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {myBalance > 0
                  ? `+${formatPaise(myBalance)}`
                  : myBalance < 0
                    ? `-${formatPaise(Math.abs(myBalance))}`
                    : '₹0.00'}
              </p>
            </div>
          </div>

          {/* Members Strip */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs dark:border-slate-800 dark:bg-navy-900 dark:text-slate-100">
              <GroupIcon icon={details.group.icon} size="sm" />
              <span>{details.group.name}</span>
            </div>
            {details.group.members.map((member) => (
              <div
                key={member.id}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-3 text-xs text-slate-700 shadow-xs dark:border-slate-800 dark:bg-navy-900 dark:text-slate-200"
              >
                <UserAvatar name={member.name} size="sm" />
                <span className="font-medium">
                  {member.name}
                  {member.id === user?.id ? ' (You)' : ''}
                </span>
              </div>
            ))}
          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-5">
              <MemberBalances balances={details.balances} currentUserId={user?.id} />
              <WhoPaysWhom
                transfers={details.whoPaysWhom}
                currentUserId={user?.id}
                onQuickSettle={handleQuickSettle}
                onPayWithUpi={handlePaySmartSettlement}
              />

              {/* Auto-generated Payment Requests */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      UPI Payment Requests
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Auto-generated from group expenses
                    </p>
                  </div>
                  <Link
                    to="/payments"
                    className="text-xs font-semibold text-lavender-600 hover:underline dark:text-lavender-300"
                  >
                    All payments →
                  </Link>
                </div>

                {paymentRequests.length === 0 ? (
                  <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-400">
                    Add an expense to automatically generate payment requests for each debtor.
                  </p>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {paymentRequests.map((reqItem) => {
                      const canPay =
                        reqItem.fromUser?.id === user?.id &&
                        reqItem.status !== 'PAID' &&
                        reqItem.status !== 'CANCELLED';

                      return (
                        <div
                          key={reqItem.id}
                          className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-navy-950/70 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                {reqItem.fromUser?.name} → {reqItem.toUser?.name}
                              </span>
                              <PaymentStatusBadge status={reqItem.status} />
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {reqItem.description}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 sm:justify-end">
                            <span className="text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                              {formatPaise(reqItem.amount)}
                            </span>
                            {canPay && (
                              <button
                                type="button"
                                onClick={() => handleOpenPayRequest(reqItem)}
                                className="rounded-lg bg-navy-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-lavender-500"
                              >
                                Pay Now
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {recurringRules.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        Recurring Bills
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Scheduled expenses for {details.group.name}
                      </p>
                    </div>
                    <Link
                      to="/recurring"
                      className="text-xs font-semibold text-lavender-600 hover:underline dark:text-lavender-300"
                    >
                      Manage →
                    </Link>
                  </div>
                  <div className="mt-3 space-y-2">
                    {recurringRules.slice(0, 4).map((rule) => (
                      <div
                        key={rule.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-navy-950/60"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 dark:text-white">
                            {rule.description}
                          </p>
                          <p className="text-[11px] capitalize text-slate-500 dark:text-slate-400">
                            {rule.frequency} · Next {new Date(rule.nextRunAt).toLocaleDateString('en-IN')} ·{' '}
                            {rule.status}
                          </p>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatPaise(rule.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <div className="lg:col-span-7">
              <ExpenseList
                expenses={details.expenses}
                settlements={details.settlements}
                onEditExpense={(exp) => {
                  setEditingExpense(exp);
                  setAddExpenseOpen(true);
                }}
                onDeleteExpense={(exp) => setDeletingExpense(exp)}
              />
            </div>
          </div>

          <AddExpenseModal
            isOpen={addExpenseOpen}
            onClose={() => {
              setAddExpenseOpen(false);
              setEditingExpense(null);
            }}
            fixedGroup={details.group}
            currentUserId={user?.id}
            editingExpense={editingExpense}
            onSaveExpense={handleAddExpense}
            onUpdateExpense={handleUpdateExpense}
            onRecurringCreated={handleRecurringCreated}
            onPayRequest={handleOpenPayRequest}
          />

          <ConfirmDialog
            isOpen={Boolean(deletingExpense)}
            title="Delete Expense?"
            description={`Delete "${deletingExpense?.description}" (${formatPaise(
              deletingExpense?.amount || 0
            )})? Group balances and unpaid payment requests will update immediately.`}
            confirmLabel="Delete Expense"
            variant="danger"
            loading={deletingLoading}
            onConfirm={handleConfirmDeleteExpense}
            onCancel={() => setDeletingExpense(null)}
          />

          <SettleUpModal
            isOpen={settleModalOpen}
            onClose={() => setSettleModalOpen(false)}
            members={details.group.members}
            initialTransfer={selectedTransfer}
            onRecordSettlement={handleRecordSettlement}
          />

          <PayNowModal
            isOpen={payNowOpen}
            onClose={() => setPayNowOpen(false)}
            paymentRequest={selectedPayRequest}
            onPaymentStateChanged={loadGroupDetails}
          />

          <InviteMembersModal
            isOpen={inviteModalOpen}
            onClose={() => setInviteModalOpen(false)}
            group={details.group}
            onRefreshMembers={loadGroupDetails}
          />
        </div>
      )}
    </AppShell>
  );
}
