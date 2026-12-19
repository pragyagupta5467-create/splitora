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

export function parseTwoDecimalScaled(rawValue) {
  const cleaned = String(rawValue ?? '').trim();
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const frac = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  const scaled = whole * 100 + frac;
  return Number.isSafeInteger(scaled) && scaled >= 0 ? scaled : null;
}

function allocateProportionalPreview(amountPaise, weights) {
  const totalWeight = weights.reduce((acc, w) => acc + BigInt(w), 0n);
  if (totalWeight <= 0n || !Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    return null;
  }

  const amountBig = BigInt(amountPaise);
  const rows = weights.map((w, index) => {
    const prod = amountBig * BigInt(w);
    return {
      index,
      base: Number(prod / totalWeight),
      rem: prod % totalWeight,
    };
  });

  const baseSum = rows.reduce((s, r) => s + r.base, 0);
  const remPaise = amountPaise - baseSum;

  const ranked = [...rows].sort((a, b) => {
    if (b.rem !== a.rem) return b.rem > a.rem ? 1 : -1;
    return a.index - b.index;
  });

  const bonus = new Map();
  for (let i = 0; i < remPaise; i += 1) {
    const target = ranked[i % ranked.length];
    bonus.set(target.index, (bonus.get(target.index) || 0) + 1);
  }

  return rows.map((r) => r.base + (bonus.get(r.index) || 0));
}

export function previewExactSplit(amountPaise, participants, exactInputs) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || participants.length < 2) {
    return { amounts: [], error: null };
  }
  const amounts = [];
  let sum = 0;
  for (const member of participants) {
    const raw = exactInputs?.[member.id] ?? '';
    const scaled = parseTwoDecimalScaled(raw === '' ? '0' : raw);
    if (scaled === null) {
      return { amounts: [], error: `Enter a valid amount for ${member.name}` };
    }
    amounts.push(scaled);
    sum += scaled;
  }
  if (sum !== amountPaise) {
    const diff = amountPaise - sum;
    return {
      amounts,
      error:
        diff > 0
          ? `${formatPaise(diff)} left to assign across members`
          : `Assigned amounts exceed total by ${formatPaise(Math.abs(diff))}`,
    };
  }
  return { amounts, error: null };
}

export function previewPercentageSplit(amountPaise, participants, percentageInputs) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || participants.length < 2) {
    return { amounts: [], error: null };
  }
  const bpsList = [];
  let totalBps = 0;
  for (const member of participants) {
    const raw = percentageInputs?.[member.id] ?? '';
    const bps = parseTwoDecimalScaled(raw === '' ? '0' : raw);
    if (bps === null || bps > 10000) {
      return { amounts: [], error: `Enter a valid percentage (0–100) for ${member.name}` };
    }
    bpsList.push(bps);
    totalBps += bps;
  }
  if (totalBps !== 10000) {
    return {
      amounts: [],
      error: `Percentages must total 100% (currently ${(totalBps / 100).toFixed(2)}%)`,
    };
  }
  return {
    amounts: allocateProportionalPreview(amountPaise, bpsList) || [],
    error: null,
  };
}

export function previewSharesSplit(amountPaise, participants, shareInputs) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || participants.length < 2) {
    return { amounts: [], error: null };
  }
  const unitsList = [];
  let totalUnits = 0;
  for (const member of participants) {
    const raw = shareInputs?.[member.id] ?? '';
    const units = parseTwoDecimalScaled(raw === '' ? '0' : raw);
    if (units === null) {
      return { amounts: [], error: `Enter valid shares for ${member.name}` };
    }
    unitsList.push(units);
    totalUnits += units;
  }
  if (totalUnits <= 0) {
    return { amounts: [], error: 'Total shares must be greater than zero' };
  }
  return {
    amounts: allocateProportionalPreview(amountPaise, unitsList) || [],
    error: null,
  };
}

