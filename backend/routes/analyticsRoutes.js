const express = require('express');
const {
  getDashboard,
  getAnalytics,
  getSettlements,
  getActivity,
} = require('../controllers/analyticsController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/dashboard', authenticate, getDashboard);
router.get('/analytics', authenticate, getAnalytics);
router.get('/settlements', authenticate, getSettlements);
router.get('/activity', authenticate, getActivity);

module.exports = router;
