import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import PayNowModal from '../components/PayNowModal';
import PaymentStatusBadge from '../components/PaymentStatusBadge';
import { DashboardSkeleton } from '../components/Skeleton';
import { fetchPaymentsDashboard } from '../services/paymentService';
import { formatPaise } from '../utils/money';

export default function PaymentsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [payModalOpen, setPayModalOpen] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchPaymentsDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load payment records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  function handleOpenPayModal(reqItem) {
    setSelectedRequest(reqItem);
    setPayModalOpen(true);
  }

  const summary = data?.summary || {
    totalIOwePaise: 0,
    totalOwedToMePaise: 0,
    pendingCount: 0,
    pendingPaise: 0,
    completedCount: 0,
    completedPaise: 0,
    failedCount: 0,
  };

  return (
    <AppShell
      title="Payments & UPI Tracking"
      subtitle="Track payment requests, launch UPI intents, and audit verified transactions"
      actions={
        <Link
          to="/settings"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          UPI Settings
        </Link>
      }
    >
      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* KPI Summary */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-rose-200/70 bg-white p-4 shadow-card dark:border-rose-900/40 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total I Owe
              </p>
              <p className="mt-1.5 text-xl font-bold text-rose-600 tabular-nums dark:text-rose-400">
                {formatPaise(summary.totalIOwePaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200/70 bg-white p-4 shadow-card dark:border-emerald-900/40 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Others Owe Me
              </p>
              <p className="mt-1.5 text-xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                {formatPaise(summary.totalOwedToMePaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200/70 bg-white p-4 shadow-card dark:border-amber-900/40 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Requests
              </p>
              <p className="mt-1.5 text-xl font-bold text-amber-600 tabular-nums dark:text-amber-300">
                {summary.pendingCount} ({formatPaise(summary.pendingPaise)})
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Completed Payments
              </p>
              <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {summary.completedCount} ({formatPaise(summary.completedPaise)})
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Failed / Cancelled
              </p>
              <p className="mt-1.5 text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {summary.failedCount}
              </p>
            </div>
          </section>

          {data?.providerStatus && (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs dark:border-slate-800 dark:bg-navy-900 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                Verification Mode:{' '}
              </span>
              {data.providerStatus.message}
            </div>
          )}

          {/* Outgoing & Incoming Requests */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Payment Requests You Owe
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Auto-generated from group expenses and smart settlements
              </p>

              {(data?.requestsToPay || []).length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-400">
                  You have no outgoing payment requests.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.requestsToPay.map((reqItem) => (
                    <div
                      key={reqItem.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/60 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {reqItem.description}
                          </span>
                          <PaymentStatusBadge status={reqItem.status} />
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Pay to <span className="font-medium">{reqItem.toUser?.name}</span> ·{' '}
                          {reqItem.groupName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                          Ref: {reqItem.transactionRef}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <span className="text-base font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatPaise(reqItem.amount)}
                        </span>
                        {reqItem.status !== 'PAID' && reqItem.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => handleOpenPayModal(reqItem)}
                            className="rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-lavender-500 dark:hover:bg-lavender-600"
                          >
                            Pay Now
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Incoming Payment Requests
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Payments owed to you from shared expenses
              </p>

              {(data?.requestsToReceive || []).length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-400">
                  No incoming payment requests yet.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.requestsToReceive.map((reqItem) => (
                    <div
                      key={reqItem.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/60"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {reqItem.fromUser?.name} owes you
                          </span>
                          <PaymentStatusBadge status={reqItem.status} />
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {reqItem.description} · {reqItem.groupName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                          Ref: {reqItem.transactionRef}
                        </p>
                      </div>
                      <span className="text-base font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                        {formatPaise(reqItem.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Payment Transaction History */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Payment Transaction History
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Audit log of every UPI intent attempt, cancellation, and verified settlement
            </p>

            {(data?.transactions || []).length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-400">
                No payment transactions initiated yet.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 pr-4">Reference</th>
                      <th className="py-2.5 pr-4">From → To</th>
                      <th className="py-2.5 pr-4">Group</th>
                      <th className="py-2.5 pr-4">Channel</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 pr-4 font-mono text-slate-700 dark:text-slate-300">
                          {tx.transactionRef}
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                          {tx.fromUser?.name} → {tx.toUser?.name}
                        </td>
                        <td className="py-3 pr-4 text-slate-500 dark:text-slate-400">
                          {tx.groupName}
                        </td>
                        <td className="py-3 pr-4 uppercase text-slate-500 dark:text-slate-400">
                          {tx.upiApp} ({tx.provider})
                        </td>
                        <td className="py-3 pr-4">
                          <PaymentStatusBadge status={tx.status} />
                        </td>
                        <td className="py-3 text-right font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatPaise(tx.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <PayNowModal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        paymentRequest={selectedRequest}
        onPaymentStateChanged={loadPayments}
      />
    </AppShell>
  );
}

