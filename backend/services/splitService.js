const { assertValidPaise } = require('../utils/money');

/**
 * Splits an integer paise amount equally among all group members.
 * Remainder paise are distributed 1 paise at a time to the first `remainder`
 * members in deterministic group member order so the total always equals
 * `amountPaise` with zero rounding loss or creation.
 *
 * Example: 10000 paise among 3 members -> [3334, 3333, 3333].
 *
 * @param {number} amountPaise
 * @param {Array<string|{toString(): string}>} memberIds
 * @returns {Array<{ user: string, amount: number }>}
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

module.exports = {
  splitEqually,
};

