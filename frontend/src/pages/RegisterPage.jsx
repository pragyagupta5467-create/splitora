import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AuthBrandLayout from '../components/AuthBrandLayout';
import LoadingScreen from '../components/LoadingScreen';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';

function evaluatePasswordStrength(password) {
  if (!password) {
    return { score: 0, label: '', color: 'bg-slate-200 dark:bg-slate-800', width: '0%' };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score += 1;

  if (score <= 1) {
    return { score, label: 'Weak', color: 'bg-rose-500', width: '25%' };
  }
  if (score === 2) {
    return { score, label: 'Fair', color: 'bg-amber-500', width: '50%' };
  }
  if (score === 3) {
    return { score, label: 'Good', color: 'bg-lavender-500', width: '75%' };
  }
  return { score, label: 'Strong', color: 'bg-emerald-500', width: '100%' };
}

export default function RegisterPage() {
  const { isAuthenticated, initializing, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite') || '';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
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

  const strength = evaluatePasswordStrength(password);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { user: createdUser } = await register({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });
      if (inviteToken) {
        toast.success(
          `Welcome, ${createdUser.name}! Review your group invitation to join.`,
          'Account created'
        );
        navigate(`/invite/${encodeURIComponent(inviteToken)}`, { replace: true });
      } else {
        toast.success(`Welcome to Splitora, ${createdUser.name}!`, 'Account created');
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthBrandLayout>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900 sm:p-8">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {inviteToken ? 'Create account to accept invitation' : 'Create your account'}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {inviteToken
              ? 'Register with your details and return to accept your group invitation.'
              : 'Start splitting shared bills with exact integer-paise tracking.'}
          </p>
        </div>

        <div className="mt-5">
          <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="register-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Full Name
            </label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ananya Verma"
              maxLength={80}
              disabled={submitting}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Email Address
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ananya@company.com"
              disabled={submitting}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters (letters + numbers)"
                disabled={submitting}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-16 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-3 flex items-center text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            {password.length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${strength.color}`}
                    style={{ width: strength.width }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">
                    Min 8 chars, include a letter & number
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {strength.label}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="register-confirm"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Confirm Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="register-confirm"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                disabled={submitting}
                className={`w-full rounded-xl border bg-white py-2.5 pl-3.5 pr-16 text-sm text-slate-900 focus:outline-none focus:ring-2 disabled:bg-slate-100 dark:bg-navy-950 dark:text-white ${
                  passwordsMismatch
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                    : passwordsMatch
                      ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/20'
                      : 'border-slate-300 focus:border-lavender-500 focus:ring-lavender-500/20 dark:border-slate-700'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute inset-y-0 right-3 flex items-center text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                {showConfirm ? 'Hide' : 'Show'}
              </button>
            </div>
            {passwordsMismatch && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                Passwords do not match
              </p>
            )}
            {passwordsMatch && (
              <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                Passwords match
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
          >
            {submitting && <Spinner size="sm" className="border-white/40 border-t-white" />}
            <span>{submitting ? 'Creating account...' : 'Create Account'}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link
            to={inviteToken ? `/login?invite=${encodeURIComponent(inviteToken)}` : '/login'}
            className="font-semibold text-lavender-600 hover:underline dark:text-lavender-300"
          >
            Sign In
          </Link>
        </p>
      </div>
    </AuthBrandLayout>
  );
}

