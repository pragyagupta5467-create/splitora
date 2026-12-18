const STATUS_MAP = {
  PENDING: {
    label: 'Pending',
    classes:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
  },
  INITIATED: {
    label: 'Awaiting Verification',
    classes:
      'border-lavender-200 bg-lavender-50 text-lavender-700 dark:border-lavender-700/60 dark:bg-lavender-950/50 dark:text-lavender-300',
  },
  PAID: {
    label: 'Paid',
    classes:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  FAILED: {
    label: 'Failed',
    classes:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300',
  },
  CANCELLED: {
    label: 'Cancelled',
    classes:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export default function PaymentStatusBadge({ status }) {
  const config = STATUS_MAP[status] || STATUS_MAP.PENDING;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${config.classes}`}
    >
      {config.label}
    </span>
  );
}

