import { useState } from 'react';
import { getCategoryStyle } from '../utils/categories';
import { formatPaise } from '../utils/money';

export function MonthlySpendingChart({ data = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const maxVal = Math.max(...data.map((d) => d.totalGroupSpendPaise), 100);
  const hasAnySpend = data.some((d) => d.totalGroupSpendPaise > 0);

  if (!hasAnySpend) {
    return (
      <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center dark:border-slate-800 dark:bg-navy-950/50">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          No monthly expense activity yet
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Add an expense in any group to visualize monthly group spend and your share.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-navy-900 dark:bg-lavender-400" />
            Group Spend
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-lavender-400 dark:bg-emerald-400" />
            Paid by You
          </span>
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <span className="font-medium text-slate-800 tabular-nums dark:text-slate-200">
            {data[hoveredIdx].label}: Group {formatPaise(data[hoveredIdx].totalGroupSpendPaise)} ·
            You Paid {formatPaise(data[hoveredIdx].myPaidPaise)}
          </span>
        )}
      </div>

      <div className="grid h-48 grid-cols-6 items-end gap-2 sm:gap-4">
        {data.map((item, idx) => {
          const groupPct = Math.round((item.totalGroupSpendPaise * 100) / maxVal);
          const paidPct = Math.round((item.myPaidPaise * 100) / maxVal);
          const isActive = hoveredIdx === idx;

          return (
            <div
              key={item.monthKey}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="group flex h-full flex-col items-center justify-end"
            >
              <div className="flex h-36 w-full items-end justify-center gap-1.5">
                <div
                  style={{ height: `${Math.max(groupPct, item.totalGroupSpendPaise > 0 ? 6 : 2)}%` }}
                  className={`w-3.5 rounded-t-md transition-all sm:w-5 ${
                    isActive
                      ? 'bg-lavender-600 dark:bg-lavender-300'
                      : 'bg-navy-900 dark:bg-lavender-400/90'
                  }`}
                  title={`Group spend: ${formatPaise(item.totalGroupSpendPaise)}`}
                />
                <div
                  style={{ height: `${Math.max(paidPct, item.myPaidPaise > 0 ? 6 : 2)}%` }}
                  className="w-3.5 rounded-t-md bg-lavender-300 transition-all sm:w-5 dark:bg-emerald-400/80"
                  title={`Paid by you: ${formatPaise(item.myPaidPaise)}`}
                />
              </div>
              <span className="mt-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CategoryBreakdownChart({ items = [] }) {
  if (items.length === 0) {
    return (
      <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center dark:border-slate-800 dark:bg-navy-950/50">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          No categories recorded yet
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Expense categories appear automatically as expenses are added.
        </p>
      </div>
    );
  }

  const totalPaise = items.reduce((sum, item) => sum + item.totalPaise, 0) || 1;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
      <div className="relative mx-auto flex h-36 w-36 shrink-0 items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="16"
            className="text-slate-100 dark:text-slate-800"
          />
          {items.map((item) => {
            const fraction = item.totalPaise / totalPaise;
            const dashLength = fraction * circumference;
            const strokeDashoffset = -cumulativeOffset;
            cumulativeOffset += dashLength;
            const style = getCategoryStyle(item.category);

            return (
              <circle
                key={item.category}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={style.color}
                strokeWidth="16"
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Total
          </span>
          <span className="text-xs font-bold text-slate-900 tabular-nums dark:text-white">
            {formatPaise(totalPaise)}
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-2.5">
        {items.map((item) => {
          const style = getCategoryStyle(item.category);
          return (
            <div key={item.category} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: style.color }}
                  />
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {item.category}
                  </span>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                  {formatPaise(item.totalPaise)} ({item.sharePercent}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${item.sharePercent}%`, backgroundColor: style.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CumulativeTrendChart({ trends = [] }) {
  const hasData = trends.some((t) => t.cumulativeSpendPaise > 0);
  if (!hasData) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-500 dark:border-slate-800 dark:bg-navy-950/50 dark:text-slate-400">
        No trend data yet. Record group expenses to track cumulative spend over time.
      </div>
    );
  }

  const width = 560;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const maxY = Math.max(...trends.map((t) => t.cumulativeSpendPaise), 100);
  const stepX = trends.length > 1 ? (width - padX * 2) / (trends.length - 1) : 0;

  const points = trends.map((t, idx) => {
    const x = padX + idx * stepX;
    const y = height - padY - ((t.cumulativeSpendPaise / maxY) * (height - padY * 2));
    return { x, y, ...t };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath = `M ${points[0].x},${height - padY} L ${points
    .map((p) => `${p.x},${p.y}`)
    .join(' L ')} L ${points[points.length - 1].x},${height - padY} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height + 24}`} className="w-full min-w-[360px]">
        <defs>
          <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#trendGrad)" />
        <polyline
          fill="none"
          stroke="#7C3AED"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
        {points.map((pt) => (
          <g key={pt.monthKey}>
            <circle cx={pt.x} cy={pt.y} r="4" fill="#111827" stroke="#A78BFA" strokeWidth="2" />
            <text
              x={pt.x}
              y={height + 12}
              textAnchor="middle"
              className="fill-slate-500 text-[11px] dark:fill-slate-400"
            >
              {pt.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

