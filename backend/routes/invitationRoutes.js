const express = require('express');
const {
  createInvitation,
  listInvitations,
  getInvitationByToken,
  acceptInvitation,
  revokeInvitation,
} = require('../controllers/invitationController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/', authenticate, createInvitation);
router.get('/', authenticate, listInvitations);
router.get('/:token', getInvitationByToken);
router.post('/:token/accept', authenticate, acceptInvitation);
router.post('/:id/revoke', authenticate, revokeInvitation);

module.exports = router;

