import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);

let toastSeq = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type, message, title) => {
      if (!message) return;
      toastSeq += 1;
      const id = toastSeq;
      setToasts((prev) => [...prev.slice(-3), { id, type, message, title }]);
      window.setTimeout(() => {
        removeToast(id);
      }, 4200);
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (message, title = 'Success') => pushToast('success', message, title),
      error: (message, title = 'Action failed') => pushToast('error', message, title),
      info: (message, title = 'Update') => pushToast('info', message, title),
    }),
    [pushToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      >
        {toasts.map((item) => {
          const styles =
            item.type === 'success'
              ? 'border-emerald-200 bg-white text-slate-900 dark:border-emerald-800/70 dark:bg-navy-900 dark:text-slate-100'
              : item.type === 'error'
                ? 'border-rose-200 bg-white text-slate-900 dark:border-rose-800/70 dark:bg-navy-900 dark:text-slate-100'
                : 'border-lavender-200 bg-white text-slate-900 dark:border-lavender-500/40 dark:bg-navy-900 dark:text-slate-100';

          const accentDot =
            item.type === 'success'
              ? 'bg-emerald-500'
              : item.type === 'error'
                ? 'bg-rose-500'
                : 'bg-lavender-500';

          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-elevated transition ${styles}`}
            >
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${accentDot}`} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">{item.title}</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{item.message}</p>
              </div>
              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="rounded px-1 text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close notification"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

