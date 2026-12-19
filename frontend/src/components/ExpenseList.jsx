import { getCategoryStyle } from '../utils/categories';
import { formatPaise } from '../utils/money';

function formatTimestamp(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const SPLIT_LABELS = {
  equal: 'Equal',
  exact: 'Exact',
  percentage: 'Percentage',
  shares: 'Shares',
};

export default function ExpenseList({
  expenses,
  settlements,
  onEditExpense,
  onDeleteExpense,
}) {
  const hasExpenses = expenses.length > 0;
  const hasSettlements = settlements.length > 0;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Expense & Settlement Ledger
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Exact per-member splits and recorded payments
          </p>
        </div>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}
        </span>
      </div>

      {!hasExpenses && !hasSettlements ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center dark:border-slate-800 dark:bg-navy-950/60">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No expenses yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Click &quot;+ Add Expense&quot; to record the first shared bill in this group.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {expenses.map((expense) => {
            const catStyle = getCategoryStyle(expense.category);
            const displayDate = expense.expenseDate || expense.createdAt;
            const splitLabel = SPLIT_LABELS[expense.splitType || 'equal'] || 'Equal';
            return (
              <div
                key={expense.id}
                className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-navy-950/50 dark:hover:border-slate-700"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {expense.description}
                      </h3>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${catStyle.pill}`}
                      >
                        {expense.category || 'General'}
                      </span>
                      {expense.splitType && expense.splitType !== 'equal' && (
                        <span className="rounded-md border border-lavender-200 bg-lavender-50 px-2 py-0.5 text-[10px] font-medium text-lavender-700 dark:border-lavender-500/30 dark:bg-lavender-500/15 dark:text-lavender-300">
                          {splitLabel} split
                        </span>
                      )}
                      {expense.recurringExpenseId && (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                          Recurring
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Paid by{' '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {expense.paidBy.name}
                      </span>{' '}
                      · {formatTimestamp(displayDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {formatPaise(expense.amount)}
                    </span>
                    {(onEditExpense || onDeleteExpense) && (
                      <div className="flex items-center gap-1.5">
                        {onEditExpense && (
                          <button
                            type="button"
                            onClick={() => onEditExpense(expense)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Edit
                          </button>
                        )}
                        {onDeleteExpense && (
                          <button
                            type="button"
                            onClick={() => onDeleteExpense(expense)}
                            className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  {expense.splits.map((split) => (
                    <span
                      key={split.user.id}
                      className="rounded-md bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300"
                    >
                      {split.user.name.split(' ')[0]}: {formatPaise(split.amount)}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}

          {hasSettlements && (
            <div className="pt-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recorded Settlements ({settlements.length})
              </h3>
              <div className="space-y-2">
                {settlements.map((settlement) => (
                  <div
                    key={settlement.id}
                    className="flex flex-col gap-1 rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 dark:border-emerald-800/50 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm text-slate-800 dark:text-slate-200">
                        <span className="font-semibold">{settlement.fromUser.name}</span> paid{' '}
                        <span className="font-semibold">{settlement.toUser.name}</span>
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {settlement.note} · {formatTimestamp(settlement.createdAt)}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                      {formatPaise(settlement.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
