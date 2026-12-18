import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import {
  createInvitation,
  fetchInvitations,
  revokeInvitation,
} from '../services/invitationService';
import AlertBanner from './AlertBanner';
import InviteLinkShareBox from './InviteLinkShareBox';
import InviteStatusBadge from './InviteStatusBadge';
import Spinner from './Spinner';

export default function InviteMembersModal({
  isOpen,
  onClose,
  group,
  onRefreshMembers,
}) {
  const { user } = useAuth();
  const toast = useToast();

  const [invitedEmail, setInvitedEmail] = useState('');
  const [invitations, setInvitations] = useState([]);
  const [latestLink, setLatestLink] = useState('');
  const [latestInviteId, setLatestInviteId] = useState('');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const isCreator = Boolean(group?.createdBy?.id && user?.id && group.createdBy.id === user.id);

  const loadInvitations = useCallback(async () => {
    if (!group?.id) return;
    setLoading(true);
    try {
      const list = await fetchInvitations(group.id);
      setInvitations(list);
    } catch (err) {
      setError(err.message || 'Could not load invitations.');
    } finally {
      setLoading(false);
    }
  }, [group?.id]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setLatestLink('');
    setLatestInviteId('');
    setInvitedEmail('');
    loadInvitations();
  }, [isOpen, loadInvitations]);

  if (!isOpen || !group) return null;

  async function handleGenerateInvite(e) {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await createInvitation({
        groupId: group.id,
        invitedEmail: invitedEmail.trim() || undefined,
      });
      const browserInviteLink = `${window.location.origin}/invite/${res.token}`;
      setLatestLink(browserInviteLink);
      setLatestInviteId(res.invitation.id);
      setInvitedEmail('');
      setInvitations((prev) => [res.invitation, ...prev]);
      toast.success('Shareable invitation link generated.', 'Invite ready');
    } catch (err) {
      setError(err.message || 'Failed to generate invitation link.');
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(invitationId) {
    setError('');
    setRevokingId(invitationId);
    try {
      const updated = await revokeInvitation(invitationId);
      setInvitations((prev) => prev.map((inv) => (inv.id === invitationId ? updated : inv)));
      if (invitationId === latestInviteId) {
        setLatestLink('');
        setLatestInviteId('');
      }
      toast.info('Invitation link revoked.');
    } catch (err) {
      setError(err.message || 'Unable to revoke invitation.');
    } finally {
      setRevokingId('');
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    setError('');
    try {
      await Promise.all([
        loadInvitations(),
        onRefreshMembers ? onRefreshMembers() : Promise.resolve(),
      ]);
      toast.info('Member list and invitation statuses refreshed.');
    } catch (err) {
      setError(err.message || 'Refresh failed.');
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-members-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="invite-members-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              Invite a Friend to {group.name}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Generate a single-use, expiring link. Friends register or sign in and join automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <div className="mt-4">
          <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        </div>

        {isCreator ? (
          <>
            <form onSubmit={handleGenerateInvite} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="invite-email-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Friend&apos;s email (optional — locks invite to that email)
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    id="invite-email-input"
                    type="email"
                    value={invitedEmail}
                    onChange={(e) => setInvitedEmail(e.target.value)}
                    placeholder="friend@example.com (or leave blank)"
                    disabled={creating}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
                  >
                    {creating && <Spinner size="sm" className="border-white/40 border-t-white" />}
                    <span>{creating ? 'Generating...' : 'Generate Invite Link'}</span>
                  </button>
                </div>
              </div>
            </form>

            <InviteLinkShareBox inviteLink={latestLink} groupName={group.name} />
          </>
        ) : (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-300">
            Only the group creator (<strong className="text-slate-900 dark:text-white">{group.createdBy?.name}</strong>)
            can generate or revoke invitation links for this group.
          </div>
        )}

        <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sent Invitations ({invitations.length})
            </h3>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="text-xs font-semibold text-lavender-600 hover:underline disabled:opacity-50 dark:text-lavender-300"
            >
              {refreshing ? 'Refreshing...' : 'Refresh Members'}
            </button>
          </div>

          {loading ? (
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
              <Spinner size="sm" />
              <span>Loading invitations...</span>
            </div>
          ) : invitations.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No invitations generated for this group yet.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {invitations.map((inv) => (
                <li
                  key={inv.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-navy-950/60"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-white">
                      {inv.acceptedBy
                        ? `${inv.acceptedBy.name} (${inv.acceptedBy.email})`
                        : inv.invitedEmail || 'Open shareable invite'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Expires {new Date(inv.expiresAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <InviteStatusBadge status={inv.status} />
                    {isCreator && inv.status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={revokingId === inv.id}
                        onClick={() => handleRevoke(inv.id)}
                        className="text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50 dark:text-rose-400"
                      >
                        {revokingId === inv.id ? 'Revoking...' : 'Revoke'}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
