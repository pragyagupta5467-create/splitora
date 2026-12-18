import BrandLogo from './BrandLogo';
import Spinner from './Spinner';

export default function LoadingScreen({ message = 'Checking your session...' }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 dark:bg-navy-950">
      <BrandLogo size="lg" />
      <div className="mt-5 flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
        <Spinner size="sm" />
        <span>{message}</span>
      </div>
    </div>
  );
}

