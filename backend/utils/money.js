const MIN_AMOUNT_PAISE = 100; // ₹1.00
const MAX_AMOUNT_PAISE = 10000000; // ₹1,00,000.00

/**
 * Validates that a value is a safe integer representing paise within allowed bounds.
 * Rejects floating-point numbers to guarantee integer-only money arithmetic.
 *
 * @param {unknown} value
 * @returns {number}
 */
function assertValidPaise(value) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error('Amount must be an integer value in paise');
  }
  if (value < MIN_AMOUNT_PAISE || value > MAX_AMOUNT_PAISE) {
    throw new Error('Amount must be between ₹1 and ₹1,00,000 (100 to 10000000 paise)');
  }
  return value;
}

/**
 * Formats integer paise to an Indian Rupee string without floating-point arithmetic.
 * Example: 90000 -> "₹900.00", -3334 -> "-₹33.34"
 *
 * @param {number} paise
 * @returns {string}
 */
function formatPaise(paise) {
  if (!Number.isSafeInteger(paise)) {
    throw new Error('paise must be a safe integer');
  }
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;
  const formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
  return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, '0')}`;
}

module.exports = {
  MIN_AMOUNT_PAISE,
  MAX_AMOUNT_PAISE,
  assertValidPaise,
  formatPaise,
};

