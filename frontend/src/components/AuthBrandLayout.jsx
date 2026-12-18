import BrandLogo from './BrandLogo';

const HIGHLIGHTS = [
  {
    title: 'Exact Integer-Paise Ledger',
    desc: 'Every rupee is stored in paise with deterministic remainder splits—never losing or creating a single paise.',
  },
  {
    title: 'Smart Settlement Engine',
    desc: 'Minimizes group transfers automatically so everyone settles up in the fewest possible payments.',
  },
  {
    title: 'Live Analytics & Insights',
    desc: 'Track monthly group spending, category breakdowns, and net receivables in real time.',
  },
];

export default function AuthBrandLayout({ children }) {
  return (
    <div className="grid min-h-screen bg-[#F8FAFC] dark:bg-navy-950 lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-lavender-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-lavender-600/15 blur-3xl"
        />

        <div className="relative">
          <BrandLogo size="lg" lightText />

          <h1 className="mt-12 text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
            Shared expense clarity, built with banking-grade precision.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            Split group bills, audit every paise, and settle balances in minimum transactions with a
            clean financial workspace.
          </p>

          <div className="mt-10 space-y-4">
            {HIGHLIGHTS.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-800 bg-slate-800/40 p-4 backdrop-blur-xs"
              >
                <p className="text-sm font-semibold text-lavender-200">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-slate-400">
          jStack Full Stack Assessment · INT-03 Split Bills
        </p>
      </div>

      {/* Right Auth Card Column */}
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo size="md" />
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
