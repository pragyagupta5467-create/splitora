import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import {
  createInvitation,
  fetchInvitations,
  revokeInvitation,
} from '../services/invitationService';
import AlertBanner from './AlertBanner';
import GroupIcon, { GROUP_ICON_OPTIONS } from './GroupIcon';
import InviteLinkShareBox from './InviteLinkShareBox';
import InviteStatusBadge from './InviteStatusBadge';
import Spinner from './Spinner';
import UserAvatar from './UserAvatar';

export default function CreateGroupModal({
  isOpen,
  onClose,
  users = [],
  currentUser,
  onCreateGroup,
  onRefreshUsers,
}) {
  const toast = useToast();

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('wallet');
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Shareable Invitation state
  const [inviteEmail, setInviteEmail] = useState('');
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [revokingId, setRevokingId] = useState('');
  const [generatedLink, setGeneratedLink] = useState('');
  const [generatedGroupName, setGeneratedGroupName] = useState('');
  const [generatedInviteId, setGeneratedInviteId] = useState('');
  const [invitations, setInvitations] = useState([]);

  const loadMyInvitations = useCallback(async () => {
    try {
      const list = await fetchInvitations();
      setInvitations(list.filter((i) => !i.groupId));
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIcon('wallet');
    setGeneratedLink('');
    setGeneratedGroupName('');
    setGeneratedInviteId('');
    setInviteEmail('');
    loadMyInvitations();
  }, [isOpen, loadMyInvitations]);

  if (!isOpen) return null;

  const otherUsers = users.filter((u) => u.id !== currentUser?.id);
  const q = memberSearch.trim().toLowerCase();
  const visibleUsers = q
    ? otherUsers.filter(
        (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      )
    : otherUsers;

  function toggleMember(userId) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handleRefresh() {
    if (refreshing) return;
    setRefreshing(true);
    setError('');
    try {
      await Promise.all([
        onRefreshUsers ? onRefreshUsers() : Promise.resolve(),
        loadMyInvitations(),
      ]);
      toast.info('Registered members and invitation statuses refreshed.');
    } catch (err) {
      setError(err.message || 'Could not refresh members.');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleGenerateInviteLink() {
    setError('');
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a group name above before generating an invitation link.');
      return;
    }
    if (trimmedName.length < 2) {
      setError('Group name must be at least 2 characters long.');
      return;
    }

    setGeneratingInvite(true);
    try {
      const res = await createInvitation({
        groupName: trimmedName,
        groupIcon: icon,
        invitedEmail: inviteEmail.trim() || undefined,
      });
      const browserLink = `${window.location.origin}/invite/${res.token}`;
      setGeneratedLink(browserLink);
      setGeneratedGroupName(trimmedName);
      setGeneratedInviteId(res.invitation.id);
      setInviteEmail('');
      setInvitations((prev) => [res.invitation, ...prev]);
      toast.success(
        `Shareable link created for "${trimmedName}". Group forms automatically when your friend accepts!`,
        'Invite Link Ready'
      );
    } catch (err) {
      setError(err.message || 'Could not generate invite link.');
    } finally {
      setGeneratingInvite(false);
    }
  }

  async function handleRevokeInvite(invitationId) {
    setError('');
    setRevokingId(invitationId);
    try {
      const updated = await revokeInvitation(invitationId);
      setInvitations((prev) => prev.map((inv) => (inv.id === invitationId ? updated : inv)));
      if (invitationId === generatedInviteId) {
        setGeneratedLink('');
        setGeneratedInviteId('');
      }
      toast.info('Invitation link revoked.');
    } catch (err) {
      setError(err.message || 'Could not revoke invitation.');
    } finally {
      setRevokingId('');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a group name.');
      return;
    }

    if (selectedIds.length < 1) {
      setError(
        'Select at least 1 other registered member (minimum 2 members required), or generate an invite link below.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await onCreateGroup({
        name: trimmed,
        icon,
        memberIds: [currentUser.id, ...selectedIds],
      });
      setName('');
      setIcon('wallet');
      setMemberSearch('');
      setSelectedIds([]);
      setGeneratedLink('');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not create group.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    if (submitting || generatingInvite) return;
    setError('');
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-group-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated dark:border-slate-800 dark:bg-navy-900">
        <div className="flex items-start justify-between">
          <div>
            <h2
              id="create-group-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              Create a new group
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Minimum 2 real registered members. Add existing users or invite a friend via link.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="rounded-lg p-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

          <div>
            <label
              htmlFor="group-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Group name
            </label>
            <input
              id="group-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Weekend Goa Trip, Flat 402"
              maxLength={80}
              disabled={submitting}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-lavender-500 focus:outline-none focus:ring-2 focus:ring-lavender-500/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
          </div>

          {/* Optional Group Icon Picker */}
          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Group icon <span className="text-xs font-normal text-slate-400">(optional)</span>
            </span>
            <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
              {GROUP_ICON_OPTIONS.map((opt) => {
                const selected = icon === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => setIcon(opt.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-medium transition ${
                      selected
                        ? 'border-lavender-500 bg-lavender-50/70 text-lavender-800 ring-1 ring-lavender-500/30 dark:border-lavender-400 dark:bg-lavender-500/15 dark:text-lavender-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-navy-950 dark:text-slate-400'
                    }`}
                  >
                    <GroupIcon icon={opt.id} size="sm" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Registered Members ({selectedIds.length + 1} selected)
              </span>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing || submitting}
                className="text-xs font-semibold text-lavender-600 hover:underline disabled:opacity-50 dark:text-lavender-300"
              >
                {refreshing ? 'Refreshing...' : 'Refresh Members'}
              </button>
            </div>

            {otherUsers.length > 3 && (
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Filter registered users by name or email..."
                className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-slate-700 dark:bg-navy-950 dark:text-white"
              />
            )}

            <div className="mt-2 max-h-40 space-y-2 overflow-y-auto pr-0.5">
              {currentUser && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-navy-950">
                  <div className="flex items-center gap-2.5">
                    <UserAvatar name={currentUser.name} size="sm" />
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {currentUser.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {currentUser.email}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-md bg-lavender-100 px-2 py-0.5 text-[11px] font-medium text-lavender-700 dark:bg-lavender-500/20 dark:text-lavender-300">
                    Creator (You)
                  </span>
                </div>
              )}

              {otherUsers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-400">
                  No other registered users yet. Invite a friend below—the group will be created
                  automatically with 2 members as soon as they accept!
                </div>
              ) : visibleUsers.length === 0 ? (
                <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                  No registered users match &ldquo;{memberSearch}&rdquo;.
                </p>
              ) : (
                visibleUsers.map((member) => {
                  const checked = selectedIds.includes(member.id);
                  return (
                    <label
                      key={member.id}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 transition ${
                        checked
                          ? 'border-lavender-500 bg-lavender-50/50 dark:border-lavender-400 dark:bg-lavender-500/10'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-navy-950/60 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <UserAvatar name={member.name} size="sm" />
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {member.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {member.email}
                          </p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMember(member.id)}
                        disabled={submitting}
                        className="h-4 w-4 rounded border-slate-300 text-lavender-600 focus:ring-lavender-500"
                      />
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Invite Friend via Shareable Link */}
          <div className="rounded-xl border border-lavender-200 bg-lavender-50/60 p-4 dark:border-lavender-500/30 dark:bg-lavender-500/10">
            <p className="text-xs font-semibold text-lavender-950 dark:text-lavender-100">
              Invite a Friend
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
              Generate a secure link for your friend. Once they sign in or register and accept,
              they join the group automatically.
            </p>

            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Friend's email (optional)"
                disabled={generatingInvite}
                className="flex-1 rounded-lg border border-lavender-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-lavender-500 focus:outline-none dark:border-lavender-500/30 dark:bg-navy-900 dark:text-white"
              />
              <button
                type="button"
                disabled={generatingInvite}
                onClick={handleGenerateInviteLink}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-lavender-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-lavender-500 disabled:opacity-60"
              >
                {generatingInvite && <Spinner size="sm" className="border-white/40 border-t-white" />}
                <span>{generatingInvite ? 'Generating...' : 'Generate Invite Link'}</span>
              </button>
            </div>

            <InviteLinkShareBox inviteLink={generatedLink} groupName={generatedGroupName || name} />

            {invitations.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-lavender-200/70 pt-2.5 dark:border-lavender-500/20">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Sent Group Invitations
                </p>
                {invitations.slice(0, 4).map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <span className="truncate">
                      {inv.groupName} {inv.invitedEmail ? `(${inv.invitedEmail})` : ''}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <InviteStatusBadge status={inv.status} />
                      {inv.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={revokingId === inv.id}
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50 dark:text-rose-400"
                        >
                          {revokingId === inv.id ? 'Revoking...' : 'Revoke'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || otherUsers.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-lavender-500 dark:hover:bg-lavender-600"
            >
              {submitting && <Spinner size="sm" className="border-white/40 border-t-white" />}
              <span>{submitting ? 'Creating...' : 'Create group'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
