import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AuthBrandLayout from '../components/AuthBrandLayout';
import LoadingScreen from '../components/LoadingScreen';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';

export default function LoginPage() {
  const { isAuthenticated, initializing, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite') || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (initializing) {
    return <LoadingScreen message="Checking your session..." />;
  }

  if (isAuthenticated) {
    return (
      <Navigate
        to={inviteToken ? `/invite/${encodeURIComponent(inviteToken)}` : '/dashboard'}
        replace
      />
    );
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const signedUser = await login(trimmedEmail, password, rememberMe);
      if (inviteToken) {
        toast.success(`Signed in as ${signedUser.name}. Review and accept your invitation.`, 'Signed in');
        navigate(`/invite/${encodeURIComponent(inviteToken)}`, { replace: true });
      } else {
        toast.success(`Signed in as ${signedUser.name}`, 'Welcome back');
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthBrandLayout>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900 sm:p-8">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {inviteToken ? 'Sign in to accept invitation' : 'Sign in to Splitora'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {inviteToken
              ? 'Sign in with your existing account to automatically join the invited group.'
              : 'Enter your registered email and password to access your shared ledger.'}
          </p>
        </div>

        <div className="mt-5">
          <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              disabled={submitting}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white dark:disabled:bg-slate-800"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                disabled={submitting}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-16 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white dark:disabled:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-3 flex items-center text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-lavender-600 focus:ring-lavender-500"
            />
            <span>Remember me on this browser</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
          >
            {submitting && <Spinner size="sm" className="border-white/40 border-t-white" />}
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-5 text-center dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            New to Splitora?{' '}
            <Link
              to={inviteToken ? `/register?invite=${encodeURIComponent(inviteToken)}` : '/register'}
              className="font-semibold text-lavender-600 hover:underline dark:text-lavender-300"
            >
              Create Account
            </Link>
          </p>
        </div>
      </div>
    </AuthBrandLayout>
  );
}
