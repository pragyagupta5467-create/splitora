import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import PayNowModal from '../components/PayNowModal';
import SettleUpModal from '../components/SettleUpModal';
import { DashboardSkeleton } from '../components/Skeleton';
import UserAvatar from '../components/UserAvatar';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import { fetchSettlementsOverview } from '../services/analyticsService';
import { fetchGroupDetails, recordGroupSettlement } from '../services/groupService';
import { createRequestFromSettlement } from '../services/paymentService';
import { formatPaise } from '../utils/money';

export default function SettlementsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const [activeTransfer, setActiveTransfer] = useState(null);
  const [activeGroupMembers, setActiveGroupMembers] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [payNowOpen, setPayNowOpen] = useState(false);
  const [selectedPayRequest, setSelectedPayRequest] = useState(null);

  const loadSettlements = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchSettlementsOverview();
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load settlements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettlements();
  }, [loadSettlements]);

  async function handleOpenSettleModal(transfer) {
    try {
      const details = await fetchGroupDetails(transfer.groupId);
      setActiveGroupMembers(details.group.members);
      setActiveGroupId(transfer.groupId);
      setActiveTransfer(transfer);
      setModalOpen(true);
    } catch (err) {
      toast.error(err.message || 'Could not load group members for settlement.');
    }
  }

  async function handlePayViaUpi(transfer) {
    try {
      const paymentRequest = await createRequestFromSettlement({
        groupId: transfer.groupId,
        toUser: transfer.to.id,
        amount: transfer.amountPaise,
      });
      setSelectedPayRequest(paymentRequest);
      setPayNowOpen(true);
    } catch (err) {
      toast.error(err.message || 'Could not initiate UPI settlement request.');
    }
  }

  async function handleRecordSettlement(payload) {
    const created = await recordGroupSettlement(activeGroupId, payload);
    toast.success(
      `${created.fromUser.name} paid ${created.toUser.name} ${formatPaise(created.amount)}`,
      'Settlement saved'
    );
    await loadSettlements();
  }

  const pendingTransfers = (data?.pendingTransfers || []).filter((t) => {
    if (filter === 'outgoing') return t.from.id === user?.id;
    if (filter === 'incoming') return t.to.id === user?.id;
    return true;
  });

  const totals = data?.totals || {
    totalPendingToPayPaise: 0,
    totalPendingToReceivePaise: 0,
    pendingCount: 0,
    totalSettledCount: 0,
    totalSettledPaise: 0,
  };

  return (
    <AppShell
      title="Smart Settlement Engine"
      subtitle="Minimum-transaction settlement plan with UPI Pay Now and verified settlement tracking"
    >
      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-rose-200/70 bg-white p-5 shadow-card dark:border-rose-900/40 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                You Need to Pay
              </p>
              <p className="mt-2 text-2xl font-bold text-rose-600 tabular-nums dark:text-rose-400">
                {formatPaise(totals.totalPendingToPayPaise)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Across pending transfers
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200/70 bg-white p-5 shadow-card dark:border-emerald-900/40 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Owed to You
              </p>
              <p className="mt-2 text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                {formatPaise(totals.totalPendingToReceivePaise)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Incoming settlements
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Settled Volume
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {formatPaise(totals.totalSettledPaise)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {totals.totalSettledCount} completed payments
              </p>
            </div>
          </div>

          {/* Pending Suggestions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Suggested Transfers ({pendingTransfers.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Optimized greedy creditor-debtor matching per group
                </p>
              </div>
              <div className="flex gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'outgoing', label: 'I pay' },
                  { id: 'incoming', label: 'Owed to me' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      filter === tab.id
                        ? 'bg-navy-900 text-white dark:bg-lavender-500'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {pendingTransfers.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center dark:border-slate-800 dark:bg-navy-950/60">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  All clear — no pending settlements
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  When group expenses create imbalances, minimum transfer suggestions appear here.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {pendingTransfers.map((t, index) => {
                  const isMyDebt = t.from.id === user?.id;
                  return (
                    <div
                      key={`${t.groupId}-${t.from.id}-${t.to.id}-${index}`}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/70 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <UserAvatar name={t.from.name} />
                        <div>
                          <p className="text-sm text-slate-800 dark:text-slate-200">
                            <span className="font-semibold">{t.from.name}</span>
                            <span className="mx-2 text-slate-400">pays</span>
                            <span className="font-semibold">{t.to.name}</span>
                          </p>
                          <Link
                            to={`/groups/${t.groupId}`}
                            className="mt-0.5 inline-block text-xs font-medium text-lavender-600 hover:underline dark:text-lavender-300"
                          >
                            Group: {t.groupName}
                          </Link>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                        <span className="mr-1 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatPaise(t.amountPaise)}
                        </span>
                        {isMyDebt && (
                          <button
                            type="button"
                            onClick={() => handlePayViaUpi(t)}
                            className="rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-lavender-500 dark:hover:bg-lavender-600"
                          >
                            Pay Now (UPI)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenSettleModal(t)}
                          className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                        >
                          Record Settlement
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Settlement History */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Settlement History
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Persisted settlement payments across all your groups
            </p>

            {(data?.settlementHistory || []).length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center dark:border-slate-800 dark:bg-navy-950/60">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No settlements recorded yet
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {data.settlementHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm text-slate-900 dark:text-white">
                        <span className="font-semibold">{item.fromUser.name}</span> paid{' '}
                        <span className="font-semibold">{item.toUser.name}</span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.groupName} · {item.note} ·{' '}
                        {new Date(item.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {formatPaise(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <SettleUpModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        members={activeGroupMembers}
        initialTransfer={activeTransfer}
        onRecordSettlement={handleRecordSettlement}
      />

      <PayNowModal
        isOpen={payNowOpen}
        onClose={() => setPayNowOpen(false)}
        paymentRequest={selectedPayRequest}
        onPaymentStateChanged={loadSettlements}
      />
    </AppShell>
  );
}
