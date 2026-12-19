const crypto = require('crypto');
const mongoose = require('mongoose');
const Group = require('../models/Group');
const { GROUP_ICONS } = require('../models/Group');
const GroupInvitation = require('../models/GroupInvitation');
const User = require('../models/User');
const env = require('../config/env');
const AppError = require('../utils/appError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_INVITE_TTL_HOURS = 72;

function hashInviteToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function resolveEffectiveStatus(inviteDoc) {
  if (inviteDoc.status === 'REVOKED') return 'REVOKED';
  if (inviteDoc.status === 'ACCEPTED') return 'ACCEPTED';
  if (inviteDoc.status === 'EXPIRED' || new Date() > new Date(inviteDoc.expiresAt)) {
    return 'EXPIRED';
  }
  return 'PENDING';
}

function getClientBaseUrl(requestOrigin) {
  const allowedOrigins = env.clientOrigin
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (requestOrigin && typeof requestOrigin === 'string') {
    const cleaned = requestOrigin.trim().replace(/\/+$/, '');
    if (
      allowedOrigins.includes(cleaned) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(cleaned)
    ) {
      return cleaned;
    }
  }

  const httpsOrigin = allowedOrigins.find((o) => o.startsWith('https://'));
  return httpsOrigin || allowedOrigins[0] || 'https://splitora-seven.vercel.app';
}

function formatInvitation(doc) {
  const effectiveStatus = resolveEffectiveStatus(doc);
  const inviterId = doc.invitedBy?._id
    ? doc.invitedBy._id.toString()
    : doc.invitedBy
      ? doc.invitedBy.toString()
      : null;

  return {
    id: doc._id.toString(),
    groupId: doc.group?._id ? doc.group._id.toString() : doc.group ? doc.group.toString() : null,
    groupName: doc.group?.name || doc.intendedGroupName,
    groupIcon: doc.group?.icon || doc.intendedGroupIcon || 'wallet',
    inviterId,
    invitedEmail: doc.invitedEmail || null,
    status: effectiveStatus,
    invitedBy: doc.invitedBy?._id
      ? {
          id: doc.invitedBy._id.toString(),
          name: doc.invitedBy.name,
          email: doc.invitedBy.email,
        }
      : null,
    acceptedBy: doc.acceptedBy?._id
      ? {
          id: doc.acceptedBy._id.toString(),
          name: doc.acceptedBy.name,
          email: doc.acceptedBy.email,
        }
      : null,
    acceptedAt: doc.acceptedAt || null,
    revokedAt: doc.revokedAt || null,
    expiresAt: doc.expiresAt,
    createdAt: doc.createdAt,
  };
}

/**
 * Creates a cryptographically random, single-use invitation link for either
 * an existing group (`groupId`) or a pending group (`groupName`).
 * Only authorized group creators/admins may generate links for existing groups.
 */
async function createInvitation({
  userId,
  groupId,
  groupName,
  groupIcon,
  invitedEmail,
  ttlHours,
  requestOrigin,
}) {
  let targetGroup = null;
  let resolvedGroupName = '';
  let resolvedIcon = 'wallet';

  if (groupId) {
    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      throw new AppError('Invalid group ID', 400);
    }
    targetGroup = await Group.findById(groupId).populate('members', 'email');
    if (!targetGroup) {
      throw new AppError('Group not found', 404);
    }
    const isCreator = targetGroup.createdBy.toString() === userId;
    if (!isCreator) {
      throw new AppError('Only the group creator can generate invitations for this group', 403);
    }
    resolvedGroupName = targetGroup.name;
    resolvedIcon = targetGroup.icon || 'wallet';
  } else {
    const trimmed = typeof groupName === 'string' ? groupName.trim() : '';
    if (!trimmed) {
      throw new AppError('Group name is required to create an invitation', 400);
    }
    if (trimmed.length < 2) {
      throw new AppError('Group name must be at least 2 characters', 400);
    }
    if (trimmed.length > 80) {
      throw new AppError('Group name must be at most 80 characters', 400);
    }
    resolvedGroupName = trimmed;
    if (groupIcon && GROUP_ICONS.includes(groupIcon)) {
      resolvedIcon = groupIcon;
    }
  }

  let normalizedEmail = null;
  if (invitedEmail !== undefined && invitedEmail !== null && String(invitedEmail).trim() !== '') {
    normalizedEmail = String(invitedEmail).trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      throw new AppError('Please enter a valid email address for the invitation', 400);
    }
    if (targetGroup && targetGroup.members.some((m) => m.email === normalizedEmail)) {
      throw new AppError('A user with this email is already a member of the group', 400);
    }
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashInviteToken(rawToken);
  const hours =
    typeof ttlHours === 'number' && ttlHours > 0 ? ttlHours : DEFAULT_INVITE_TTL_HOURS;
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  const created = await GroupInvitation.create({
    tokenHash,
    group: targetGroup ? targetGroup._id : null,
    intendedGroupName: resolvedGroupName,
    intendedGroupIcon: resolvedIcon,
    invitedBy: userId,
    invitedEmail: normalizedEmail,
    status: 'PENDING',
    expiresAt,
  });

  const populated = await GroupInvitation.findById(created._id)
    .populate('group', 'name icon')
    .populate('invitedBy', 'name email')
    .populate('acceptedBy', 'name email');

  return {
    invitation: formatInvitation(populated),
    token: rawToken,
    inviteLink: `${getClientBaseUrl(requestOrigin)}/invite/${rawToken}`,
  };
}

/**
 * Lists invitations created by the user (or belonging to a specific authorized group).
 */
async function listInvitations(userId, { groupId } = {}) {
  let query = { invitedBy: userId };

  if (groupId) {
    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      throw new AppError('Invalid group ID', 400);
    }
    const group = await Group.findById(groupId).select('members');
    if (!group) {
      throw new AppError('Group not found', 404);
    }
    const isMember = group.members.some((m) => m.toString() === userId);
    if (!isMember) {
      throw new AppError('You are not a member of this group', 403);
    }
    query = { group: groupId };
  }

  const docs = await GroupInvitation.find(query)
    .populate('group', 'name')
    .populate('invitedBy', 'name email')
    .populate('acceptedBy', 'name email')
    .sort({ createdAt: -1 });

  // Persist EXPIRED status lazily for stale PENDING invitations
  const now = new Date();
  const expiredIds = docs
    .filter((d) => d.status === 'PENDING' && now > new Date(d.expiresAt))
    .map((d) => d._id);
  if (expiredIds.length > 0) {
    await GroupInvitation.updateMany(
      { _id: { $in: expiredIds }, status: 'PENDING' },
      { $set: { status: 'EXPIRED' } }
    );
  }

  return docs.map(formatInvitation);
}

/**
 * Public read-only lookup for an invitation token.
 */
async function getInvitationByToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    throw new AppError('Invitation token is required', 400);
  }

  const tokenHash = hashInviteToken(rawToken.trim());
  const doc = await GroupInvitation.findOne({ tokenHash })
    .populate('group', 'name members')
    .populate('invitedBy', 'name email')
    .populate('acceptedBy', 'name email');

  if (!doc) {
    throw new AppError('Invitation link is invalid or does not exist', 404);
  }

  const effectiveStatus = resolveEffectiveStatus(doc);
  if (effectiveStatus === 'EXPIRED' && doc.status === 'PENDING') {
    doc.status = 'EXPIRED';
    await doc.save();
  }

  return {
    id: doc._id.toString(),
    groupId: doc.group?._id ? doc.group._id.toString() : null,
    groupName: doc.group?.name || doc.intendedGroupName,
    groupIcon: doc.group?.icon || doc.intendedGroupIcon || 'wallet',
    memberCount: doc.group?.members?.length || 1,
    invitedByName: doc.invitedBy?.name || 'A Splitora member',
    invitedEmail: doc.invitedEmail || null,
    status: effectiveStatus,
    expiresAt: doc.expiresAt,
  };
}

/**
 * Validates that an invitation token is eligible for acceptance by `user`.
 */
async function assertAcceptableInvitation(rawToken, userEmail) {
  const tokenHash = hashInviteToken(String(rawToken || '').trim());
  const doc = await GroupInvitation.findOne({ tokenHash }).populate('group');
  if (!doc) {
    throw new AppError('Invitation link is invalid or does not exist', 404);
  }

  const effectiveStatus = resolveEffectiveStatus(doc);
  if (effectiveStatus === 'REVOKED') {
    throw new AppError('This invitation link has been revoked by the group creator', 410);
  }
  if (effectiveStatus === 'ACCEPTED') {
    throw new AppError('This invitation has already been accepted and cannot be reused', 410);
  }
  if (effectiveStatus === 'EXPIRED') {
    if (doc.status === 'PENDING') {
      doc.status = 'EXPIRED';
      await doc.save();
    }
    throw new AppError('This invitation link has expired', 410);
  }

  if (doc.invitedEmail && userEmail && doc.invitedEmail !== userEmail.trim().toLowerCase()) {
    throw new AppError(
      `This invitation was issued specifically for ${doc.invitedEmail}. Please sign in or register with that email.`,
      403
    );
  }

  return doc;
}

/**
 * Accepts a pending invitation for an authenticated user:
 * - Adds the user to the existing group, OR creates the group with [invitedBy, user] (>= 2 members).
 * - Marks the invitation ACCEPTED atomically so it cannot be reused.
 */
async function acceptInvitation(rawToken, userId) {
  const acceptingUser = await User.findById(userId).select('_id name email');
  if (!acceptingUser) {
    throw new AppError('User not found', 404);
  }

  const inviteDoc = await assertAcceptableInvitation(rawToken, acceptingUser.email);

  if (inviteDoc.invitedBy.toString() === acceptingUser._id.toString()) {
    throw new AppError('You cannot accept your own group invitation', 400);
  }

  if (
    inviteDoc.group &&
    Array.isArray(inviteDoc.group.members) &&
    inviteDoc.group.members.some((memberId) => memberId.toString() === acceptingUser._id.toString())
  ) {
    throw new AppError('You are already a member of this group', 400);
  }

  // Atomically claim the PENDING invitation to prevent concurrent reuse races
  const claimed = await GroupInvitation.findOneAndUpdate(
    { _id: inviteDoc._id, status: 'PENDING' },
    {
      $set: {
        status: 'ACCEPTED',
        acceptedBy: acceptingUser._id,
        acceptedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!claimed) {
    throw new AppError('This invitation has already been used', 410);
  }

  let group;
  if (inviteDoc.group) {
    group = await Group.findByIdAndUpdate(
      inviteDoc.group._id,
      { $addToSet: { members: acceptingUser._id } },
      { new: true }
    )
      .populate('members', 'name email')
      .populate('createdBy', 'name email');
  } else {
    // Create real group with >= 2 real registered members (inviter + accepting user)
    const createdGroup = await Group.create({
      name: inviteDoc.intendedGroupName,
      icon: inviteDoc.intendedGroupIcon || 'wallet',
      createdBy: inviteDoc.invitedBy,
      members: [inviteDoc.invitedBy, acceptingUser._id],
    });
    claimed.group = createdGroup._id;
    await claimed.save();

    group = await Group.findById(createdGroup._id)
      .populate('members', 'name email')
      .populate('createdBy', 'name email');
  }

  const populatedInvite = await GroupInvitation.findById(claimed._id)
    .populate('group', 'name')
    .populate('invitedBy', 'name email')
    .populate('acceptedBy', 'name email');

  return {
    invitation: formatInvitation(populatedInvite),
    group: {
      id: group._id.toString(),
      name: group.name,
      icon: group.icon || 'wallet',
      members: group.members.map((m) => ({
        id: m._id.toString(),
        name: m.name,
        email: m.email,
      })),
    },
  };
}

/**
 * Revokes a pending invitation. Only the creator of the group (or creator of a
 * pending group invitation) may revoke it.
 */
async function revokeInvitation(invitationId, userId) {
  if (!mongoose.Types.ObjectId.isValid(invitationId)) {
    throw new AppError('Invalid invitation ID', 400);
  }

  const doc = await GroupInvitation.findById(invitationId).populate('group', 'name icon createdBy');
  if (!doc) {
    throw new AppError('Invitation not found', 404);
  }

  const authorizedUserId = doc.group?.createdBy
    ? doc.group.createdBy.toString()
    : doc.invitedBy.toString();

  if (authorizedUserId !== userId) {
    throw new AppError('Only the group creator can revoke this invitation', 403);
  }

  const effectiveStatus = resolveEffectiveStatus(doc);
  if (effectiveStatus === 'ACCEPTED') {
    throw new AppError('Cannot revoke an invitation that has already been accepted', 400);
  }
  if (effectiveStatus === 'EXPIRED') {
    if (doc.status === 'PENDING') {
      doc.status = 'EXPIRED';
      await doc.save();
    }
    throw new AppError('Cannot revoke an invitation that has already expired', 400);
  }
  if (effectiveStatus === 'REVOKED') {
    throw new AppError('This invitation has already been revoked', 400);
  }

  doc.status = 'REVOKED';
  doc.revokedBy = userId;
  doc.revokedAt = new Date();
  await doc.save();

  const populated = await GroupInvitation.findById(doc._id)
    .populate('group', 'name icon')
    .populate('invitedBy', 'name email')
    .populate('acceptedBy', 'name email');

  return formatInvitation(populated);
}

module.exports = {
  createInvitation,
  listInvitations,
  getInvitationByToken,
  assertAcceptableInvitation,
  acceptInvitation,
  revokeInvitation,
};

