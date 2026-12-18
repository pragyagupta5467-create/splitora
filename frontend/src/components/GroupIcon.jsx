export const GROUP_ICON_OPTIONS = [
  {
    id: 'wallet',
    label: 'General',
    tone: 'bg-lavender-100 text-lavender-700 dark:bg-lavender-500/20 dark:text-lavender-300',
    path: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z',
  },
  {
    id: 'plane',
    label: 'Travel',
    tone: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
    path: 'M12 19l9 2-9-18-9 18 9-2zm0 0v-8',
  },
  {
    id: 'home',
    label: 'Home',
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    path: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0h6',
  },
  {
    id: 'utensils',
    label: 'Dining',
    tone: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    path: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'car',
    label: 'Commute',
    tone: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    path: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10m10 0h4l3-4v-3a1 1 0 00-1-1h-3l-2-3h-2',
  },
  {
    id: 'shopping',
    label: 'Shopping',
    tone: 'bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300',
    path: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z',
  },
  {
    id: 'sparkles',
    label: 'Events',
    tone: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
    path: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z',
  },
];

export default function GroupIcon({ icon = 'wallet', size = 'md' }) {
  const meta = GROUP_ICON_OPTIONS.find((item) => item.id === icon) || GROUP_ICON_OPTIONS[0];
  const containerSize =
    size === 'lg' ? 'h-11 w-11 rounded-2xl' : size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl';
  const svgSize = size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${containerSize} ${meta.tone}`}
      title={meta.label}
    >
      <svg
        className={svgSize}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={1.9}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d={meta.path} />
      </svg>
    </span>
  );
}

