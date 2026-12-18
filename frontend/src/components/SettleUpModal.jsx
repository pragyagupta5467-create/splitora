import { useEffect, useState } from 'react';
import {
  formatPaise,
  MAX_EXPENSE_PAISE,
  paiseToDecimalString,
  parseRupeesToPaise,
} from '../utils/money';
import AlertBanner from './AlertBanner';
import ConfirmDialog from './ConfirmDialog';
import Spinner from './Spinner';

export default function SettleUpModal({
  isOpen,
  onClose,
  members = [],
  initialTransfer,
  onRecordSettlement,
}) {
  const [fromUser, setFromUser] = useState('');
  const [toUser, setToUser] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('Settlement payment');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setPendingConfirm(null);
    if (initialTransfer) {
      setFromUser(initialTransfer.from.id);
      setToUser(initialTransfer.to.id);
      setAmountInput(paiseToDecimalString(initialTransfer.amountPaise));
    } else if (members.length >= 2) {
      setFromUser(members[0].id);
      setToUser(members[1].id);
      setAmountInput('');
    }
    setNote('Settlement payment');
  }, [isOpen, initialTransfer, members]);

  if (!isOpen) return null;

  function handlePreSubmit(e) {
    e.preventDefault();
    setError('');

    if (!fromUser || !toUser) {
      setError('Select both payer and recipient.');
      return;
    }

    if (fromUser === toUser) {
      setError('Payer and recipient must be different members.');
      return;
    }

    const { paise, error: amountError } = parseRupeesToPaise(amountInput, {
      minPaise: 1,
      maxPaise: MAX_EXPENSE_PAISE,
    });
    if (amountError) {
      setError(amountError);
      return;
    }

    const fromName = members.find((m) => m.id === fromUser)?.name || 'Member';
    const toName = members.find((m) => m.id === toUser)?.name || 'Member';

    setPendingConfirm({
      payload: {
        fromUser,
        toUser,
        amount: paise,
        note: note.trim() || 'Settlement payment',
      },
      summary: `Record ${formatPaise(paise)} payment from ${fromName} to ${toName}?`,
    });
  }

  async function handleConfirmedSave() {
    if (!pendingConfirm) return;
    setSubmitting(true);
    setError('');
    try {
      await onRecordSettlement(pendingConfirm.payload);
      setPendingConfirm(null);
      onClose();
    } catch (err) {
      setPendingConfirm(null);
      setError(err.message || 'Failed to record settlement.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settle-up-title"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900">
          <div className="flex items-start justify-between">
            <div>
              <h2
                id="settle-up-title"
                className="text-lg font-semibold text-slate-900 dark:text-white"
              >
                Record Settlement
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Persist a real settlement payment between two group members.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg p-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800"
              aria-label="Close modal"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handlePreSubmit} className="mt-5 space-y-4">
            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settle-from"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Who paid
                </label>
                <select
                  id="settle-from"
                  value={fromUser}
                  onChange={(e) => setFromUser(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="settle-to"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Paid to
                </label>
                <select
                  id="settle-to"
                  value={toUser}
                  onChange={(e) => setToUser(e.target.value)}
                  disabled={submitting}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="settle-amount"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Amount (₹)
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-slate-500">
                  ₹
                </span>
                <input
                  id="settle-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-8 pr-3.5 text-sm text-slate-900 tabular-nums focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settle-note"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Note (optional)
              </label>
              <input
                id="settle-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={120}
                disabled={submitting}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Spinner size="sm" className="border-emerald-200 border-t-white" />}
                <span>Review settlement</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingConfirm)}
        title="Confirm Settlement Payment"
        description={pendingConfirm?.summary || ''}
        confirmLabel="Confirm & Save"
        variant="emerald"
        loading={submitting}
        onConfirm={handleConfirmedSave}
        onCancel={() => !submitting && setPendingConfirm(null)}
      />
    </>
  );
}
