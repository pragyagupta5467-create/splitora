export function SkeletonLine({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-800 ${className}`}
    />
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900"
          >
            <SkeletonLine className="h-3.5 w-24" />
            <SkeletonLine className="mt-3 h-7 w-32" />
            <SkeletonLine className="mt-2.5 h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-7">
          <SkeletonLine className="h-4 w-36" />
          <SkeletonLine className="mt-6 h-48 w-full" />
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-5">
          <SkeletonLine className="h-4 w-36" />
          <div className="mt-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <SkeletonLine key={row} className="h-9 w-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card dark:border-slate-800 dark:bg-navy-900"
        >
          <SkeletonLine className="h-5 w-40" />
          <SkeletonLine className="mt-2 h-3.5 w-28" />
          <div className="mt-5 flex gap-2">
            <SkeletonLine className="h-7 w-20 rounded-full" />
            <SkeletonLine className="h-7 w-20 rounded-full" />
          </div>
          <SkeletonLine className="mt-6 h-4 w-full" />
        </div>
      ))}
    </div>
  );
}

