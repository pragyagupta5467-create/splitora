import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../components/AlertBanner';
import AuthBrandLayout from '../components/AuthBrandLayout';
import GroupIcon from '../components/GroupIcon';
import InviteStatusBadge from '../components/InviteStatusBadge';
import Spinner from '../components/Spinner';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import { acceptInvitation, fetchInvitationPreview } from '../services/invitationService';

export default function InviteAcceptPage() {
  const { token } = useParams();
  const { isAuthenticated, initializing, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadInvite() {
      setLoading(true);
      setError('');
      try {
        const data = await fetchInvitationPreview(token);
        if (active) {
          setInvite(data);
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Invalid or expired invitation link.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    loadInvite();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleAcceptClick() {
    setError('');
    if (!isAuthenticated) {
      navigate(`/login?invite=${encodeURIComponent(token)}`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await acceptInvitation(token);
      toast.success(`You joined "${res.group.name}"!`, 'Invitation accepted');
      navigate(`/groups/${res.group.id}`, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  }

  const inactiveNotice =
    invite?.status === 'ACCEPTED'
      ? {
          title: 'This invitation has already been accepted',
          detail: 'Invitation links are single-use and cannot be claimed twice.',
        }
      : invite?.status === 'REVOKED'
        ? {
            title: 'This invitation link has been revoked',
            detail: 'The group creator cancelled this invitation. Ask them for a new invite link.',
          }
        : {
            title: 'This invitation link has expired',
            detail: 'Invitation links expire after 72 hours for security. Ask your friend for a fresh link.',
          };

  return (
    <AuthBrandLayout>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900 sm:p-8">
        {loading || initializing ? (
          <div className="flex items-center justify-center gap-3 py-12 text-sm text-slate-500">
            <Spinner />
            <span>Verifying invitation link...</span>
          </div>
        ) : !invite ? (
          <div className="space-y-4 text-center">
            <AlertBanner type="error" message={error} />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Ask your friend to generate a fresh invitation link from Splitora.
            </p>
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="inline-flex rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white dark:bg-lavender-500"
            >
              {isAuthenticated ? 'Go to Dashboard' : 'Go to Sign In'}
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <GroupIcon icon={invite.groupIcon} size="lg" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-lavender-600 dark:text-lavender-300">
                    Group Invitation
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
                    {invite.groupName}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Invited by <span className="font-semibold text-slate-700 dark:text-slate-200">{invite.invitedByName}</span> · Expires{' '}
                    {new Date(invite.expiresAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              </div>
              <InviteStatusBadge status={invite.status} />
            </div>

            {invite.invitedEmail && (
              <div className="rounded-xl border border-lavender-200 bg-lavender-50/70 px-3.5 py-2.5 text-xs text-lavender-950 dark:border-lavender-500/30 dark:bg-lavender-500/10 dark:text-lavender-200">
                Reserved for <span className="font-semibold">{invite.invitedEmail}</span>
              </div>
            )}

            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

            {invite.status !== 'PENDING' ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center dark:border-slate-800 dark:bg-navy-950/60">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {inactiveNotice.title}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {inactiveNotice.detail}
                </p>
                <Link
                  to={isAuthenticated ? '/dashboard' : '/login'}
                  className="mt-4 inline-flex rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white dark:bg-lavender-500"
                >
                  {isAuthenticated ? 'Go to Dashboard' : 'Sign In'}
                </Link>
              </div>
            ) : isAuthenticated ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-300">
                  Signed in as <strong className="text-slate-900 dark:text-white">{user?.name}</strong>{' '}
                  ({user?.email}). Click below to accept and join{' '}
                  <strong className="text-slate-900 dark:text-white">{invite.groupName}</strong>.
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleAcceptClick}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
                >
                  {submitting && <Spinner size="sm" className="border-white/40 border-t-white" />}
                  <span>{submitting ? 'Joining group...' : 'Accept Invitation'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-300">
                  Sign in or create an account to accept this invitation and join{' '}
                  <strong className="text-slate-900 dark:text-white">{invite.groupName}</strong>. Your
                  invitation link will stay linked during sign-in or registration.
                </div>

                <button
                  type="button"
                  onClick={handleAcceptClick}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-lavender-500 dark:hover:bg-lavender-600"
                >
                  Accept Invitation
                </button>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Link
                    to={`/login?invite=${encodeURIComponent(token)}`}
                    className="inline-flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
                  >
                    Sign In
                  </Link>
                  <Link
                    to={`/register?invite=${encodeURIComponent(token)}`}
                    className="inline-flex flex-1 items-center justify-center rounded-xl border border-lavender-200 bg-lavender-50 px-4 py-2 text-xs font-semibold text-lavender-700 transition hover:bg-lavender-100 dark:border-lavender-500/30 dark:bg-lavender-500/10 dark:text-lavender-300"
                  >
                    Create Account
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AuthBrandLayout>
  );
}
