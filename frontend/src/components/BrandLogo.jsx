export default function BrandLogo({ size = 'md', showWordmark = true, lightText = false }) {
  const iconSizes = {
    sm: 'h-7 w-7',
    md: 'h-9 w-9',
    lg: 'h-11 w-11',
  };

  const titleClass = lightText
    ? 'text-white'
    : 'text-slate-900 dark:text-white';

  return (
    <div className="inline-flex items-center gap-2.5">
      <img
        src="/assets/splitora-logo.svg"
        alt="Splitora logo"
        className={`${iconSizes[size] || iconSizes.md} shrink-0 rounded-xl shadow-xs`}
      />
      {showWordmark && (
        <div className="flex items-center gap-2">
          <span className={`text-base font-bold tracking-tight ${titleClass}`}>Splitora</span>
          <span className="rounded-md bg-lavender-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-lavender-600 dark:text-lavender-300">
            Split
          </span>
        </div>
      )}
    </div>
  );
}

