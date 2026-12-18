const paymentService = require('../services/paymentService');

async function getPaymentSettings(req, res, next) {
  try {
    const data = await paymentService.getPaymentSettings(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function savePaymentSettings(req, res, next) {
  try {
    const { upiId, preferredApp } = req.body || {};
    const data = await paymentService.savePaymentSettings(req.user.id, {
      upiId,
      preferredApp,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function removePaymentSettings(req, res, next) {
  try {
    const data = await paymentService.removePaymentSettings(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function getPaymentsDashboard(req, res, next) {
  try {
    const data = await paymentService.getPaymentsDashboard(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function createRequestFromSettlement(req, res, next) {
  try {
    const { groupId, toUser, amount } = req.body || {};
    const paymentRequest = await paymentService.createOrGetRequestFromSettlement({
      groupId,
      userId: req.user.id,
      toUser,
      amount,
    });
    res.status(201).json({ paymentRequest });
  } catch (err) {
    next(err);
  }
}

async function initiatePayment(req, res, next) {
  try {
    const { upiApp } = req.body || {};
    const result = await paymentService.initiatePaymentRequest(req.params.id, req.user.id, {
      upiApp,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function cancelPayment(req, res, next) {
  try {
    const { reason } = req.body || {};
    const result = await paymentService.cancelPaymentAttempt(req.params.id, req.user.id, {
      reason,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function verifyPayment(req, res, next) {
  try {
    const { paymentRequestId, razorpayOrderId, razorpayPaymentId, razorpaySignature } =
      req.body || {};
    const result = await paymentService.verifyProviderPayment(req.user.id, {
      paymentRequestId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function handleRazorpayWebhook(req, res, next) {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const result = await paymentService.processRazorpayWebhook(req.body, signature);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getPaymentSettings,
  savePaymentSettings,
  removePaymentSettings,
  getPaymentsDashboard,
  createRequestFromSettlement,
  initiatePayment,
  cancelPayment,
  verifyPayment,
  handleRazorpayWebhook,
};

