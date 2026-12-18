export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Travel & Transport',
  'Accommodation',
  'Utilities & Bills',
  'Entertainment',
  'Shopping',
  'General',
];

export const CATEGORY_STYLES = {
  'Food & Dining': {
    color: '#7C3AED',
    pill: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60',
  },
  'Travel & Transport': {
    color: '#2563EB',
    pill: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60',
  },
  Accommodation: {
    color: '#0D9488',
    pill: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60',
  },
  'Utilities & Bills': {
    color: '#D97706',
    pill: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  },
  Entertainment: {
    color: '#DB2777',
    pill: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800/60',
  },
  Shopping: {
    color: '#4F46E5',
    pill: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60',
  },
  General: {
    color: '#64748B',
    pill: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export function getCategoryStyle(category) {
  return CATEGORY_STYLES[category] || CATEGORY_STYLES.General;
}

