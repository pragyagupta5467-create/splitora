const invitationService = require('../services/invitationService');

async function createInvitation(req, res, next) {
  try {
    const { groupId, groupName, groupIcon, invitedEmail } = req.body || {};
    const result = await invitationService.createInvitation({
      userId: req.user.id,
      groupId,
      groupName,
      groupIcon,
      invitedEmail,
      requestOrigin: req.get('origin'),
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function listInvitations(req, res, next) {
  try {
    const { groupId } = req.query || {};
    const invitations = await invitationService.listInvitations(req.user.id, { groupId });
    res.json({ invitations });
  } catch (err) {
    next(err);
  }
}

async function getInvitationByToken(req, res, next) {
  try {
    const invitation = await invitationService.getInvitationByToken(req.params.token);
    res.json({ invitation });
  } catch (err) {
    next(err);
  }
}

async function acceptInvitation(req, res, next) {
  try {
    const result = await invitationService.acceptInvitation(req.params.token, req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function revokeInvitation(req, res, next) {
  try {
    const invitation = await invitationService.revokeInvitation(req.params.id, req.user.id);
    res.json({ invitation });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createInvitation,
  listInvitations,
  getInvitationByToken,
  acceptInvitation,
  revokeInvitation,
};

