const crypto = require('crypto');

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9]{2,64}$/;
const ALLOWED_UPI_APPS = ['gpay', 'phonepe', 'paytm', 'bhim', 'other'];

/**
 * Validates and normalizes a UPI Virtual Payment Address (VPA).
 * @param {string} rawVpa
 * @returns {string}
 */
function validateUpiId(rawVpa) {
  if (typeof rawVpa !== 'string') {
    throw new Error('UPI ID must be a string');
  }
  const normalized = rawVpa.trim().toLowerCase();
  if (!UPI_VPA_REGEX.test(normalized)) {
    throw new Error('Invalid UPI ID format (example: username@okicici or mobile@ybl)');
  }
  return normalized;
}

/**
 * Converts integer paise to exact UPI "am" decimal string (e.g. 30000 -> "300.00")
 * without floating-point arithmetic.
 */
function paiseToUpiAmount(paise) {
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new Error('UPI payment amount must be a positive integer in paise');
  }
  const rupees = Math.floor(paise / 100);
  const rem = paise % 100;
  return `${rupees}.${String(rem).padStart(2, '0')}`;
}

/**
 * Generates a unique transaction reference ID for UPI payment requests/attempts.
 */
function generateTransactionRef(prefix = 'SPL') {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}${ts}${rand}`;
}

/**
 * Builds properly encoded NPCI UPI intent deep link and app-specific schemes.
 */
function buildUpiIntents({
  recipientUpiId,
  recipientName,
  amountPaise,
  transactionRef,
  description,
}) {
  const validVpa = validateUpiId(recipientUpiId);
  const amountStr = paiseToUpiAmount(amountPaise);
  const cleanNote = (description || 'Splitora settlement').replace(/[^\w\s.,-]/g, '').slice(0, 80);

  const params = new URLSearchParams({
    pa: validVpa,
    pn: (recipientName || 'Splitora Member').slice(0, 60),
    am: amountStr,
    cu: 'INR',
    tn: cleanNote,
    tr: transactionRef,
  });

  const query = params.toString();
  return {
    upiUri: `upi://pay?${query}`,
    gpayUri: `tez://upi/pay?${query}`,
    phonepeUri: `phonepe://pay?${query}`,
    paytmUri: `paytmmp://pay?${query}`,
  };
}

module.exports = {
  UPI_VPA_REGEX,
  ALLOWED_UPI_APPS,
  validateUpiId,
  paiseToUpiAmount,
  generateTransactionRef,
  buildUpiIntents,
};

