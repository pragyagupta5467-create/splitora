const INVITE_BADGES = {
  PENDING: {
    label: 'Pending',
    classes:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300',
  },
  ACCEPTED: {
    label: 'Accepted',
    classes:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  EXPIRED: {
    label: 'Expired',
    classes:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
  },
  REVOKED: {
    label: 'Revoked',
    classes:
      'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300',
  },
};

export default function InviteStatusBadge({ status }) {
  const cfg = INVITE_BADGES[status] || INVITE_BADGES.PENDING;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}

