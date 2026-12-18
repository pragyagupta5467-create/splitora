import { formatPaise } from '../utils/money';

export default function WhoPaysWhom({
  transfers,
  currentUserId,
  onQuickSettle,
  onPayWithUpi,
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Smart Settlement Plan
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Minimum transfers required to settle all group balances
        </p>
      </div>

      {transfers.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center dark:border-slate-800 dark:bg-navy-950/60">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Everyone is settled up
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            No pending payments between members.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {transfers.map((transfer) => {
            const isMyDebt = transfer.from.id === currentUserId;
            return (
              <li
                key={`${transfer.from.id}-${transfer.to.id}`}
                className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-slate-800 dark:bg-navy-950/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {transfer.from.name}
                  </span>
                  <span className="mx-1.5 text-slate-400">→</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {transfer.to.name}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                  <span className="text-sm font-bold text-rose-600 tabular-nums dark:text-rose-400">
                    {formatPaise(transfer.amountPaise)}
                  </span>
                  {isMyDebt && onPayWithUpi && (
                    <button
                      type="button"
                      onClick={() => onPayWithUpi(transfer)}
                      className="rounded-lg bg-navy-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-lavender-500 dark:hover:bg-lavender-600"
                    >
                      Pay Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onQuickSettle(transfer)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Record
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
