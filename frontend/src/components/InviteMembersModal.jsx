import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../hooks/useAuth';
import { fetchAllUsers } from '../services/authService';
import { addGroupMember, removeGroupMember, updateGroup } from '../services/groupService';
import {
  createInvitation,
  fetchInvitations,
  revokeInvitation,
} from '../services/invitationService';
import AlertBanner from './AlertBanner';
import { GROUP_ICON_OPTIONS } from './GroupIcon';
import InviteLinkShareBox from './InviteLinkShareBox';
import InviteStatusBadge from './InviteStatusBadge';
import Spinner from './Spinner';
import UserAvatar from './UserAvatar';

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
  const [allUsers, setAllUsers] = useState([]);
  const [groupNameEdit, setGroupNameEdit] = useState('');
  const [groupIconEdit, setGroupIconEdit] = useState('wallet');
  const [savingGroup, setSavingGroup] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [latestLink, setLatestLink] = useState('');
  const [latestInviteId, setLatestInviteId] = useState('');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [memberSaving, setMemberSaving] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [revokingId, setRevokingId] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const isCreator = Boolean(group?.createdBy?.id && user?.id && group.createdBy.id === user.id);

  const loadData = useCallback(async () => {
    if (!group?.id) return;
    setLoading(true);
    try {
      const [list, registeredUsers] = await Promise.all([
        fetchInvitations(group.id),
        fetchAllUsers(),
      ]);
      setInvitations(list);
      setAllUsers(registeredUsers);
    } catch (err) {
      setError(err.message || 'Could not load members and invitations.');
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
    setSelectedUserId('');
    setGroupNameEdit(group?.name || '');
    setGroupIconEdit(group?.icon || 'wallet');
    loadData();
  }, [isOpen, group?.name, group?.icon, loadData]);

  if (!isOpen || !group) return null;

  const currentMemberIds = new Set((group.members || []).map((m) => m.id));
  const addableUsers = allUsers.filter((u) => !currentMemberIds.has(u.id));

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

  async function handleSaveGroupSettings(e) {
    e.preventDefault();
    const trimmed = groupNameEdit.trim();
    if (!trimmed) {
      setError('Group name is required.');
      return;
    }
    setError('');
    setSavingGroup(true);
    try {
      await updateGroup(group.id, { name: trimmed, icon: groupIconEdit });
      toast.success('Group details updated.', 'Group saved');
      if (onRefreshMembers) await onRefreshMembers();
    } catch (err) {
      setError(err.message || 'Unable to update group details.');
    } finally {
      setSavingGroup(false);
    }
  }

  async function handleDirectAddMember(e) {
    e.preventDefault();
    if (!selectedUserId) return;
    setError('');
    setMemberSaving(true);
    try {
      await addGroupMember(group.id, selectedUserId);
      setSelectedUserId('');
      toast.success('Member added to the group.', 'Member added');
      if (onRefreshMembers) await onRefreshMembers();
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to add member.');
    } finally {
      setMemberSaving(false);
    }
  }

  async function handleRemoveMember(member) {
    setError('');
    setRemovingId(member.id);
    try {
      await removeGroupMember(group.id, member.id);
      toast.info(`Removed ${member.name} from ${group.name}.`);
      if (onRefreshMembers) await onRefreshMembers();
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to remove member.');
    } finally {
      setRemovingId('');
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
        loadData(),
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
              Manage & Invite Members — {group.name}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add registered users directly or share a secure invitation link.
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

        {isCreator && (
          <form
            onSubmit={handleSaveGroupSettings}
            className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/60"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Edit Group Details
            </h3>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={groupNameEdit}
                onChange={(e) => setGroupNameEdit(e.target.value)}
                maxLength={80}
                disabled={savingGroup}
                aria-label="Group name"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-navy-900 dark:text-white"
              />
              <select
                value={groupIconEdit}
                onChange={(e) => setGroupIconEdit(e.target.value)}
                disabled={savingGroup}
                aria-label="Group icon"
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-navy-900 dark:text-white"
              >
                {GROUP_ICON_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={savingGroup}
                className="rounded-xl bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-lavender-500"
              >
                {savingGroup ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}

        {/* Direct Member Addition & List */}
        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/60">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Group Members ({group.members?.length || 0})
          </h3>

          <ul className="space-y-2">
            {(group.members || []).map((member) => {
              const isGroupCreator = member.id === group.createdBy?.id;
              const canRemove = isCreator && !isGroupCreator && (group.members?.length || 0) > 2;
              return (
                <li
                  key={member.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-navy-900"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <UserAvatar name={member.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">
                        {member.name}
                        {member.id === user?.id ? ' (You)' : ''}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {member.email}
                      </p>
                    </div>
                  </div>
                  {isGroupCreator ? (
                    <span className="rounded bg-lavender-100 px-2 py-0.5 text-[10px] font-semibold text-lavender-700 dark:bg-lavender-500/20 dark:text-lavender-300">
                      Creator
                    </span>
                  ) : (
                    canRemove && (
                      <button
                        type="button"
                        disabled={removingId === member.id}
                        onClick={() => handleRemoveMember(member)}
                        className="text-[11px] font-semibold text-rose-600 hover:underline disabled:opacity-50 dark:text-rose-400"
                      >
                        {removingId === member.id ? 'Removing...' : 'Remove'}
                      </button>
                    )
                  )}
                </li>
              );
            })}
          </ul>

          {addableUsers.length > 0 && (
            <form onSubmit={handleDirectAddMember} className="flex flex-col gap-2 pt-1 sm:flex-row">
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                disabled={memberSaving}
                aria-label="Select registered user to add"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-navy-900 dark:text-white"
              >
                <option value="">Add registered user directly...</option>
                {addableUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!selectedUserId || memberSaving}
                className="rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-lavender-500"
              >
                {memberSaving ? 'Adding...' : 'Add Member'}
              </button>
            </form>
          )}
        </div>

        {isCreator ? (
          <>
            <form onSubmit={handleGenerateInvite} className="mt-5 space-y-3">
              <div>
                <label
                  htmlFor="invite-email-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Invite a Friend by Link (email optional)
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
