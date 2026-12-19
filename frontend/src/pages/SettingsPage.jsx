import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AppShell from '../components/AppShell';
import Spinner from '../components/Spinner';
import UserAvatar from '../components/UserAvatar';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import {
  fetchPaymentSettings,
  removePaymentSettings,
  savePaymentSettings,
} from '../services/paymentService';

const VERIFICATION_BADGES = {
  NOT_LINKED: {
    label: 'Not Linked',
    classes: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
  FORMAT_VALIDATED: {
    label: 'Format Validated',
    classes: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
  PROVIDER_VERIFIED: {
    label: 'Provider Verified',
    classes: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  VERIFICATION_FAILED: {
    label: 'Verification Failed',
    classes: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  },
};

export default function SettingsPage() {
  const { user, savePreferences, saveProfile, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  const [profileName, setProfileName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [compactMode, setCompactMode] = useState(Boolean(user?.preferences?.compactMode));
  const [showPaisePreview, setShowPaisePreview] = useState(
    user?.preferences?.showPaisePreview !== false
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Payment Settings (UPI)
  const [upiId, setUpiId] = useState('');
  const [preferredApp, setPreferredApp] = useState('gpay');
  const [upiState, setUpiState] = useState(null);
  const [providerStatus, setProviderStatus] = useState(null);
  const [loadingUpi, setLoadingUpi] = useState(true);
  const [savingUpi, setSavingUpi] = useState(false);
  const [upiError, setUpiError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadUpi() {
      try {
        const res = await fetchPaymentSettings();
        if (!active) return;
        setUpiState(res.upiDetails);
        setProviderStatus(res.providerStatus);
        setUpiId(res.upiDetails?.upiId || '');
        setPreferredApp(res.upiDetails?.preferredApp || 'gpay');
      } catch (err) {
        if (active) setUpiError(err.message || 'Unable to load payment settings.');
      } finally {
        if (active) setLoadingUpi(false);
      }
    }
    loadUpi();
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveProfile(e) {
    e.preventDefault();
    const trimmed = profileName.trim();
    if (trimmed.length < 2) {
      toast.error('Full name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      await saveProfile({ name: trimmed });
      toast.success('Profile updated.', 'Profile saved');
    } catch (err) {
      toast.error(err.message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleThemeSelect(selectedTheme) {
    setTheme(selectedTheme);
    setSavingPrefs(true);
    try {
      await savePreferences({ theme: selectedTheme });
      toast.success(`Switched to ${selectedTheme} theme`, 'Preferences updated');
    } catch (err) {
      toast.error(err.message || 'Could not save theme preference.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleSavePreferences(e) {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await savePreferences({ theme, compactMode, showPaisePreview });
      toast.success('Workspace preferences saved to MongoDB.', 'Saved');
    } catch (err) {
      toast.error(err.message || 'Failed to update preferences.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleSaveUpi(e) {
    e.preventDefault();
    setUpiError('');

    const trimmed = upiId.trim();
    if (!trimmed) {
      setUpiError('Please enter your UPI ID (e.g. username@okicici).');
      return;
    }

    setSavingUpi(true);
    try {
      const res = await savePaymentSettings({ upiId: trimmed, preferredApp });
      setUpiState(res.upiDetails);
      setProviderStatus(res.providerStatus);
      setUpiId(res.upiDetails.upiId || '');
      toast.success(res.verificationMessage || 'UPI settings saved.', 'UPI Linked');
    } catch (err) {
      setUpiError(err.message || 'Could not save UPI ID.');
    } finally {
      setSavingUpi(false);
    }
  }

  async function handleRemoveUpi() {
    setUpiError('');
    setSavingUpi(true);
    try {
      const res = await removePaymentSettings();
      setUpiState(res.upiDetails);
      setUpiId('');
      toast.info('Linked UPI ID removed from your profile.', 'UPI Removed');
    } catch (err) {
      setUpiError(err.message || 'Failed to remove UPI ID.');
    } finally {
      setSavingUpi(false);
    }
  }

  const badge =
    VERIFICATION_BADGES[upiState?.verificationStatus || 'NOT_LINKED'] ||
    VERIFICATION_BADGES.NOT_LINKED;

  return (
    <AppShell
      title="Profile & Payment Settings"
      subtitle="Manage your UPI VPA for receiving group settlements, theme mode, and preferences"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* User Information */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Account Profile
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Authenticated member details
          </p>

          <div className="mt-5 flex items-center gap-4">
            <UserAvatar name={user?.name} size="lg" />
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                {user?.name}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 flex gap-2">
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Full name"
              disabled={savingProfile}
              aria-label="Full name"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-lavender-500"
            >
              {savingProfile ? 'Saving...' : 'Update Name'}
            </button>
          </form>

          <dl className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm dark:border-slate-800">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Currency</dt>
              <dd className="font-semibold text-slate-900 dark:text-white">INR (₹ / Paise)</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Linked UPI ID</dt>
              <dd className="font-mono text-xs font-semibold text-lavender-700 dark:text-lavender-300">
                {upiState?.upiId || 'Not linked'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Session Auth</dt>
              <dd className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                Active HttpOnly Refresh + JWT
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button
              type="button"
              onClick={async () => {
                await logout();
                toast.info('Signed out of Splitora');
                navigate('/login', { replace: true });
              }}
              className="w-full rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
            >
              Sign Out of Account
            </button>
          </div>
        </section>

        {/* Payment Settings (UPI Linking) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Payment Settings (UPI Account Linking)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Link your UPI ID (VPA) so group members can pay you via UPI intent or QR.
              </p>
            </div>
            <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${badge.classes}`}>
              {badge.label}
            </span>
          </div>

          <div className="mt-4">
            <AlertBanner type="error" message={upiError} onDismiss={() => setUpiError('')} />
          </div>

          {loadingUpi ? (
            <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
              <Spinner size="sm" />
              <span>Loading linked payment details...</span>
            </div>
          ) : (
            <form onSubmit={handleSaveUpi} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="upi-id-input"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    UPI ID (VPA)
                  </label>
                  <input
                    id="upi-id-input"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="username@okicici"
                    disabled={savingUpi}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="upi-app-select"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Preferred UPI App
                  </label>
                  <select
                    id="upi-app-select"
                    value={preferredApp}
                    onChange={(e) => setPreferredApp(e.target.value)}
                    disabled={savingUpi}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  >
                    <option value="gpay">Google Pay</option>
                    <option value="phonepe">PhonePe</option>
                    <option value="paytm">Paytm</option>
                    <option value="bhim">BHIM UPI</option>
                    <option value="other">Other UPI App</option>
                  </select>
                </div>
              </div>

              {providerStatus && !providerStatus.configured && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-300">
                  {providerStatus.message}
                </div>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Security guarantee: Splitora never asks for or stores your UPI PIN, OTP, card
                number, or banking password.
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {upiState?.upiId ? (
                  <button
                    type="button"
                    disabled={savingUpi}
                    onClick={handleRemoveUpi}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    Remove UPI ID
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  disabled={savingUpi}
                  className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
                >
                  {savingUpi && <Spinner size="sm" className="border-white/40 border-t-white" />}
                  <span>{upiState?.upiId ? 'Update UPI ID' : 'Link UPI ID'}</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Theme & Preferences */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-navy-900 lg:col-span-12">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Appearance & Preferences
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Your theme and workspace preferences sync directly with MongoDB
          </p>

          <form onSubmit={handleSavePreferences} className="mt-6 space-y-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                {
                  id: 'light',
                  title: 'Light Mode',
                  desc: 'Clean crisp white surfaces with deep navy accents',
                },
                {
                  id: 'dark',
                  title: 'Dark Mode',
                  desc: 'Deep navy slate workspace with soft lavender highlights',
                },
              ].map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={savingPrefs}
                    onClick={() => handleThemeSelect(opt.id)}
                    className={`rounded-xl border p-4 text-left transition ${
                      active
                        ? 'border-lavender-500 bg-lavender-50/70 ring-1 ring-lavender-500/30 dark:border-lavender-400 dark:bg-lavender-500/15'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-navy-950/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {opt.title}
                      </span>
                      {active && (
                        <span className="rounded bg-lavender-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{opt.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Smart Paise Split Preview
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Show per-member paise remainder breakdown before saving
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={showPaisePreview}
                  onChange={(e) => setShowPaisePreview(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-lavender-600 focus:ring-lavender-500"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    Compact Ledger Density
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tighter row spacing for high-volume expense lists
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={compactMode}
                  onChange={(e) => setCompactMode(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-lavender-600 focus:ring-lavender-500"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPrefs}
                className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
              >
                {savingPrefs && <Spinner size="sm" className="border-white/40 border-t-white" />}
                <span>{savingPrefs ? 'Saving...' : 'Save preferences'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
