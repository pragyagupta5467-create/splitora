import { useCallback, useEffect, useState } from 'react';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import {
  CategoryBreakdownChart,
  CumulativeTrendChart,
  MonthlySpendingChart,
} from '../components/Charts';
import { DashboardSkeleton } from '../components/Skeleton';
import { fetchAnalyticsOverview } from '../services/analyticsService';
import { formatPaise } from '../utils/money';

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAnalyticsOverview();
      setAnalytics(res);
    } catch (err) {
      setError(err.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const maxGroupSpend = Math.max(
    ...(analytics?.groupComparison || []).map((g) => g.totalSpentPaise),
    100
  );

  return (
    <AppShell
      title="Analytics & Expense Insights"
      subtitle="Spending trends, category allocation, and group comparisons from your live ledger"
    >
      <div className="mb-5">
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </div>

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* Totals */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cumulative Group Spend
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {formatPaise(analytics?.totals?.totalSpendPaise || 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Average Expense Ticket
              </p>
              <p className="mt-2 text-2xl font-bold text-lavender-600 tabular-nums dark:text-lavender-300">
                {formatPaise(analytics?.totals?.averageExpensePaise || 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Expenses Logged
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {analytics?.totals?.expenseCount || 0}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Groups
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {analytics?.totals?.groupCount || 0}
              </p>
            </div>
          </div>

          {/* Insights */}
          {(analytics?.insights || []).length > 0 && (
            <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {analytics.insights.map((insight) => (
                <div
                  key={insight.id}
                  className="rounded-2xl border border-lavender-200/80 bg-lavender-50/50 p-4 dark:border-lavender-500/30 dark:bg-lavender-500/10"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-lavender-700 dark:text-lavender-300">
                    Insight
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {insight.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {insight.detail}
                  </p>
                  <p className="mt-2 text-base font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatPaise(insight.amountPaise)}
                  </p>
                </div>
              ))}
            </section>
          )}

          {/* Monthly + Category */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-7">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Monthly Spending Comparison
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Total group expenses vs your direct payments
              </p>
              <MonthlySpendingChart data={analytics?.monthlySpending || []} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Category Breakdown
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Share of expenses across categories
              </p>
              <CategoryBreakdownChart items={analytics?.categoryBreakdown || []} />
            </div>
          </div>

          {/* Cumulative Trend + Group Comparison */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Total Expenses Over Time
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Cumulative spending curve across months
              </p>
              <CumulativeTrendChart trends={analytics?.spendingTrends || []} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-6">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Group-wise Spending Comparison
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Total spend and your share per group
              </p>

              {(analytics?.groupComparison || []).length === 0 ? (
                <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-950/50 dark:text-slate-400">
                  Create a group and add expenses to compare spending across groups.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {analytics.groupComparison.map((grp) => {
                    const widthPct = Math.round((grp.totalSpentPaise * 100) / maxGroupSpend);
                    return (
                      <div key={grp.groupId} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {grp.name} ({grp.expenseCount} exp)
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums dark:text-white">
                            {formatPaise(grp.totalSpentPaise)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-navy-900 to-lavender-500 dark:from-lavender-500 dark:to-lavender-300"
                            style={{ width: `${Math.max(widthPct, grp.totalSpentPaise > 0 ? 4 : 0)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

