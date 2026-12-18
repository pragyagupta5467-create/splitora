const express = require('express');
const {
  getPaymentsDashboard,
  createRequestFromSettlement,
  initiatePayment,
  cancelPayment,
  verifyPayment,
} = require('../controllers/paymentController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', getPaymentsDashboard);
router.post('/requests/from-settlement', createRequestFromSettlement);
router.post('/requests/:id/initiate', initiatePayment);
router.post('/requests/:id/cancel', cancelPayment);
router.post('/verify', verifyPayment);

module.exports = router;

