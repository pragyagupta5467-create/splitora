const crypto = require('crypto');
const env = require('../config/env');

function getRazorpayKeyId() {
  return process.env.RAZORPAY_KEY_ID || env.razorpayKeyId;
}

function getRazorpayKeySecret() {
  return process.env.RAZORPAY_KEY_SECRET || env.razorpayKeySecret;
}

function getRazorpayWebhookSecret() {
  return process.env.RAZORPAY_WEBHOOK_SECRET || env.razorpayWebhookSecret;
}

function isProviderConfigured() {
  return Boolean(getRazorpayKeyId() && getRazorpayKeySecret());
}

function isWebhookConfigured() {
  return Boolean(getRazorpayWebhookSecret());
}

function getProviderStatus() {
  const configured = isProviderConfigured();
  const webhookConfigured = isWebhookConfigured();
  return {
    configured,
    webhookConfigured,
    provider: configured ? 'razorpay' : null,
    message: configured
      ? 'Razorpay verification is active. Payments settle automatically on verified webhook/signature.'
      : 'Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured. Direct UPI Intent links and QR codes work, and statuses remain PENDING until verified via a configured provider webhook or manually reconciled.',
  };
}

function getRazorpayAuthHeader() {
  const token = Buffer.from(`${getRazorpayKeyId()}:${getRazorpayKeySecret()}`).toString('base64');
  return `Basic ${token}`;
}

/**
 * Verifies a UPI VPA via Razorpay if credentials exist; otherwise returns FORMAT_VALIDATED.
 */
async function verifyVpaWithProvider(upiId) {
  if (!isProviderConfigured()) {
    return {
      verified: false,
      verificationStatus: 'FORMAT_VALIDATED',
      verifiedName: '',
      providerConfigured: false,
      message:
        'UPI ID format validated. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable live VPA verification.',
    };
  }

  const response = await fetch('https://api.razorpay.com/v1/payments/validate/vpa', {
    method: 'POST',
    headers: {
      Authorization: getRazorpayAuthHeader(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ vpa: upiId }),
  });

  const payload = await response.json();
  if (!response.ok) {
    return {
      verified: false,
      verificationStatus: 'VERIFICATION_FAILED',
      verifiedName: '',
      providerConfigured: true,
      message: payload?.error?.description || 'Provider could not verify this UPI ID.',
    };
  }

  if (payload?.success) {
    return {
      verified: true,
      verificationStatus: 'PROVIDER_VERIFIED',
      verifiedName: payload.customer_name || '',
      providerConfigured: true,
      message: payload.customer_name
        ? `Verified by Razorpay (${payload.customer_name})`
        : 'Verified by Razorpay',
    };
  }

  return {
    verified: false,
    verificationStatus: 'VERIFICATION_FAILED',
    verifiedName: '',
    providerConfigured: true,
    message: 'UPI ID was rejected by the payment provider.',
  };
}

/**
 * Creates a Razorpay order when credentials are configured. Returns null otherwise.
 */
async function createProviderOrder({ amountPaise, receipt, notes }) {
  if (!isProviderConfigured()) {
    return null;
  }

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: getRazorpayAuthHeader(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: receipt.slice(0, 40),
      notes,
    }),
  });

  const payload = await response.json();
  if (!response.ok || !payload?.id) {
    throw new Error(payload?.error?.description || 'Failed to create Razorpay payment order');
  }

  return {
    orderId: payload.id,
    keyId: getRazorpayKeyId(),
  };
}

function timingSafeHexEqual(expectedHex, providedHex) {
  if (typeof expectedHex !== 'string' || typeof providedHex !== 'string') {
    return false;
  }
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(providedHex, 'hex');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Razorpay checkout signature using HMAC-SHA256.
 */
function verifyCheckoutSignature({
  orderId,
  paymentId,
  signature,
  secret = getRazorpayKeySecret(),
}) {
  if (!secret || !orderId || !paymentId || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, signature);
}

/**
 * Verifies Razorpay webhook signature on raw request body buffer.
 */
function verifyWebhookSignature(
  rawBody,
  signatureHeader,
  secret = getRazorpayWebhookSecret()
) {
  if (!secret || !rawBody || !signatureHeader) {
    return false;
  }
  const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody));
  const expected = crypto
    .createHmac('sha256', secret)
    .update(bodyBuffer)
    .digest('hex');
  return timingSafeHexEqual(expected, String(signatureHeader).trim());
}

module.exports = {
  isProviderConfigured,
  isWebhookConfigured,
  getProviderStatus,
  verifyVpaWithProvider,
  createProviderOrder,
  verifyCheckoutSignature,
  verifyWebhookSignature,
};
