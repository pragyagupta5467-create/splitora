const { assertValidPaise } = require('../utils/money');
const AppError = require('../utils/appError');

const SPLIT_TYPES = ['equal', 'exact', 'percentage', 'shares'];

/**
 * Splits an integer paise amount equally among all participating members.
 * Remainder paise are distributed 1 paise at a time to the first `remainder`
 * members in deterministic order so the total always equals `amountPaise`.
 */
function splitEqually(amountPaise, memberIds) {
  assertValidPaise(amountPaise);

  if (!Array.isArray(memberIds) || memberIds.length < 2) {
    throw new Error('At least 2 members are required to split an expense');
  }

  const normalizedIds = memberIds.map((id) => id.toString());
  const count = normalizedIds.length;
  const remainder = amountPaise % count;
  const baseShare = (amountPaise - remainder) / count;

  const splits = normalizedIds.map((userId, index) => ({
    user: userId,
    amount: index < remainder ? baseShare + 1 : baseShare,
  }));

  const sum = splits.reduce((acc, entry) => acc + entry.amount, 0);
  if (sum !== amountPaise) {
    throw new Error(`Split invariant failed: expected ${amountPaise}, got ${sum}`);
  }

  return splits;
}

/**
 * Parses a decimal number with up to 2 decimal places into exact integer hundredths
 * (e.g., percentage 33.34 -> 3334 basis points, share 1.5 -> 150 share units)
 * without floating-point arithmetic.
 */
function parseTwoDecimalScaledInt(rawValue, fieldLabel) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    throw new AppError(`${fieldLabel} is required for every participating member`, 400);
  }

  const cleaned = typeof rawValue === 'number' ? String(rawValue) : String(rawValue).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new AppError(`${fieldLabel} must be a non-negative number with up to 2 decimal places`, 400);
  }

  const [wholePart, fracPart = ''] = cleaned.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const frac = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  const scaled = whole * 100 + frac;

  if (!Number.isSafeInteger(scaled) || scaled < 0) {
    throw new AppError(`${fieldLabel} is out of valid range`, 400);
  }

  return scaled;
}

function readParticipantMap(inputValue, keyNames) {
  const map = new Map();
  if (Array.isArray(inputValue)) {
    for (const item of inputValue) {
      if (!item || !item.user) continue;
      const uid = item.user.toString();
      for (const k of keyNames) {
        if (item[k] !== undefined) {
          map.set(uid, item[k]);
          break;
        }
      }
    }
    return map;
  }

  if (inputValue && typeof inputValue === 'object') {
    for (const [k, v] of Object.entries(inputValue)) {
      map.set(k.toString(), v);
    }
  }

  return map;
}

/**
 * Allocates `amountPaise` proportionally to non-negative integer `weights` using
 * BigInt intermediate math and largest-remainder tie-breaking so totals always match.
 */
function allocateProportional(amountPaise, normalizedIds, weights) {
  const totalWeight = weights.reduce((acc, w) => acc + BigInt(w), 0n);
  if (totalWeight <= 0n) {
    throw new AppError('Total weight must be greater than zero', 400);
  }

  const amountBig = BigInt(amountPaise);
  const rows = normalizedIds.map((userId, index) => {
    const product = amountBig * BigInt(weights[index]);
    const base = Number(product / totalWeight);
    const remainder = product % totalWeight;
    return {
      user: userId,
      index,
      base,
      remainder,
    };
  });

  const baseSum = rows.reduce((acc, row) => acc + row.base, 0);
  let remainingPaise = amountPaise - baseSum;

  const ranked = [...rows].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    return a.index - b.index;
  });

  const bonusByIndex = new Map();
  for (let i = 0; i < remainingPaise; i += 1) {
    const target = ranked[i % ranked.length];
    bonusByIndex.set(target.index, (bonusByIndex.get(target.index) || 0) + 1);
  }

  const splits = rows.map((row) => ({
    user: row.user,
    amount: row.base + (bonusByIndex.get(row.index) || 0),
  }));

  const sum = splits.reduce((acc, entry) => acc + entry.amount, 0);
  if (sum !== amountPaise) {
    throw new Error(`Proportional split invariant failed: expected ${amountPaise}, got ${sum}`);
  }

  return splits;
}

function splitByExactAmounts(amountPaise, memberIds, exactAmounts) {
  assertValidPaise(amountPaise);
  if (!Array.isArray(memberIds) || memberIds.length < 2) {
    throw new AppError('At least 2 participating members are required to split an expense', 400);
  }

  const normalizedIds = memberIds.map((id) => id.toString());
  const valueMap = readParticipantMap(exactAmounts, ['amount', 'value']);

  let total = 0;
  const splits = normalizedIds.map((uid) => {
    const raw = valueMap.get(uid);
    if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0) {
      throw new AppError('Each exact split amount must be a non-negative integer in paise', 400);
    }
    total += raw;
    return { user: uid, amount: raw };
  });

  if (total !== amountPaise) {
    throw new AppError('Exact split amounts must add up to the total expense amount', 400);
  }

  return { splits, splitMeta: null };
}

function splitByPercentages(amountPaise, memberIds, percentages) {
  assertValidPaise(amountPaise);
  if (!Array.isArray(memberIds) || memberIds.length < 2) {
    throw new AppError('At least 2 participating members are required to split an expense', 400);
  }

  const normalizedIds = memberIds.map((id) => id.toString());
  const valueMap = readParticipantMap(percentages, ['percentage', 'percent', 'value']);

  const basisPoints = [];
  const rawPercentages = {};
  let totalBps = 0;

  for (const uid of normalizedIds) {
    const bps = parseTwoDecimalScaledInt(valueMap.get(uid), 'Percentage');
    if (bps > 10000) {
      throw new AppError('Individual percentage cannot exceed 100%', 400);
    }
    basisPoints.push(bps);
    rawPercentages[uid] = bps / 100;
    totalBps += bps;
  }

  if (totalBps !== 10000) {
    throw new AppError(
      `Percentages must add up to exactly 100% (currently ${(totalBps / 100).toFixed(2)}%)`,
      400
    );
  }

  const splits = allocateProportional(amountPaise, normalizedIds, basisPoints);
  return { splits, splitMeta: { percentages: rawPercentages } };
}

function splitByShares(amountPaise, memberIds, shares) {
  assertValidPaise(amountPaise);
  if (!Array.isArray(memberIds) || memberIds.length < 2) {
    throw new AppError('At least 2 participating members are required to split an expense', 400);
  }

  const normalizedIds = memberIds.map((id) => id.toString());
  const valueMap = readParticipantMap(shares, ['shares', 'share', 'value']);

  const shareUnits = [];
  const rawShares = {};
  let totalUnits = 0;

  for (const uid of normalizedIds) {
    const units = parseTwoDecimalScaledInt(valueMap.get(uid), 'Share weight');
    shareUnits.push(units);
    rawShares[uid] = units / 100;
    totalUnits += units;
  }

  if (totalUnits <= 0) {
    throw new AppError('Total shares across participants must be greater than zero', 400);
  }

  const splits = allocateProportional(amountPaise, normalizedIds, shareUnits);
  return { splits, splitMeta: { shares: rawShares } };
}

function computeExpenseSplits({
  amountPaise,
  participantIds,
  splitType = 'equal',
  exactAmounts,
  percentages,
  shares,
}) {
  const mode = typeof splitType === 'string' && splitType ? splitType.toLowerCase() : 'equal';
  if (!SPLIT_TYPES.includes(mode)) {
    throw new AppError(`Split type must be one of: ${SPLIT_TYPES.join(', ')}`, 400);
  }

  if (mode === 'equal') {
    return {
      splitType: 'equal',
      splits: splitEqually(amountPaise, participantIds),
      splitMeta: null,
    };
  }

  if (mode === 'exact') {
    const res = splitByExactAmounts(amountPaise, participantIds, exactAmounts);
    return { splitType: 'exact', ...res };
  }

  if (mode === 'percentage') {
    const res = splitByPercentages(amountPaise, participantIds, percentages);
    return { splitType: 'percentage', ...res };
  }

  const res = splitByShares(amountPaise, participantIds, shares);
  return { splitType: 'shares', ...res };
}

module.exports = {
  SPLIT_TYPES,
  splitEqually,
  splitByExactAmounts,
  splitByPercentages,
  splitByShares,
  computeExpenseSplits,
};
