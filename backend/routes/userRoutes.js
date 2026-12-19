const express = require('express');
const { listUsers, updatePreferences, updateProfile } = require('../controllers/userController');
const {
  getPaymentSettings,
  savePaymentSettings,
  removePaymentSettings,
} = require('../controllers/paymentController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);
router.get('/', listUsers);
router.patch('/me/profile', updateProfile);
router.patch('/me/preferences', updatePreferences);
router.get('/me/payment-settings', getPaymentSettings);
router.put('/me/payment-settings', savePaymentSettings);
router.delete('/me/payment-settings', removePaymentSettings);

module.exports = router;
