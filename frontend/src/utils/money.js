export const MIN_EXPENSE_PAISE = 100; // ₹1.00
export const MAX_EXPENSE_PAISE = 10000000; // ₹1,00,000.00

/**
 * Parses a rupee string (e.g. "900", "33.34") into integer paise
 * using pure string/integer arithmetic (never floating-point multiplication).
 *
 * @param {string} rawInput
 * @param {{ minPaise?: number, maxPaise?: number }} [options]
 * @returns {{ paise: number | null, error: string | null }}
 */
export function parseRupeesToPaise(
  rawInput,
  { minPaise = MIN_EXPENSE_PAISE, maxPaise = MAX_EXPENSE_PAISE } = {}
) {
  const cleaned = String(rawInput ?? '').trim();
  if (!cleaned) {
    return { paise: null, error: 'Amount is required' };
  }

  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return {
      paise: null,
      error: 'Enter a valid positive amount with up to 2 decimal places',
    };
  }

  const [wholePart, fracPart = ''] = cleaned.split('.');
  const rupees = Number.parseInt(wholePart, 10);
  const paiseFraction = Number.parseInt(fracPart.padEnd(2, '0'), 10);

  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paiseFraction)) {
    return { paise: null, error: 'Amount is out of valid numeric range' };
  }

  const totalPaise = rupees * 100 + paiseFraction;
  if (!Number.isSafeInteger(totalPaise)) {
    return { paise: null, error: 'Amount is too large' };
  }

  if (totalPaise < minPaise || totalPaise > maxPaise) {
    return {
      paise: null,
      error: `Amount must be between ${formatPaise(minPaise)} and ${formatPaise(maxPaise)}`,
    };
  }

  return { paise: totalPaise, error: null };
}

/**
 * Formats integer paise as ₹X,XX,XXX.XX without floating-point arithmetic.
 *
 * @param {number} paise
 * @returns {string}
 */
export function formatPaise(paise) {
  if (!Number.isSafeInteger(paise)) {
    return '₹0.00';
  }
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const remPaise = abs % 100;
  const formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
  return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, '0')}`;
}

/**
 * Converts integer paise to plain decimal string (e.g. 3334 -> "33.34") for form inputs.
 *
 * @param {number} paise
 * @returns {string}
 */
export function paiseToDecimalString(paise) {
  if (!Number.isSafeInteger(paise) || paise <= 0) return '';
  const rupees = Math.floor(paise / 100);
  const rem = paise % 100;
  return `${rupees}.${String(rem).padStart(2, '0')}`;
}

/**
 * Returns deterministic integer split amounts for UI preview.
 *
 * @param {number} amountPaise
 * @param {number} memberCount
 * @returns {number[]}
 */
export function previewEqualSplit(amountPaise, memberCount) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || memberCount < 2) {
    return [];
  }
  const remainder = amountPaise % memberCount;
  const base = (amountPaise - remainder) / memberCount;
  return Array.from({ length: memberCount }, (_, idx) => (idx < remainder ? base + 1 : base));
}

