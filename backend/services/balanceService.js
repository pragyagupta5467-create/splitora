const { splitEqually } = require('./splitService');

function toIdString(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value._id) return value._id.toString();
  if (value.id) return value.id.toString();
  return value.toString();
}

/**
 * Calculates each member's balance using integer paise arithmetic:
 *   Balance = Total Amount Paid - Total Share Owed
 * When settlements exist, a recorded payment from A to B credits A (+amount)
 * and debits B (-amount) because A has repaid part of what they owed B.
 *
 * Positive balance: other members owe this person.
 * Negative balance: this person owes other members.
 *
 * @param {Array<{ _id?: any, id?: string, name: string, email: string }>} members
 * @param {Array<{ amount: number, paidBy: any, splits?: Array<{ user: any, amount: number }> }>} expenses
 * @param {Array<{ fromUser: any, toUser: any, amount: number }>} [settlements=[]]
 */
function calculateMemberBalances(members, expenses, settlements = []) {
  const memberIds = members.map((m) => toIdString(m));
  const ledger = new Map();

  for (const member of members) {
    const id = toIdString(member);
    ledger.set(id, {
      user: {
        id,
        name: member.name,
        email: member.email,
      },
      totalPaidPaise: 0,
      totalSharePaise: 0,
      settlementsPaidPaise: 0,
      settlementsReceivedPaise: 0,
      balancePaise: 0,
    });
  }

  for (const expense of expenses) {
    const payerId = toIdString(expense.paidBy);
    const payerEntry = ledger.get(payerId);
    if (payerEntry) {
      payerEntry.totalPaidPaise += expense.amount;
    }

    const splits =
      Array.isArray(expense.splits) && expense.splits.length > 0
        ? expense.splits
        : splitEqually(expense.amount, memberIds);

    for (const split of splits) {
      const splitUserId = toIdString(split.user);
      const memberEntry = ledger.get(splitUserId);
      if (memberEntry) {
        memberEntry.totalSharePaise += split.amount;
      }
    }
  }

  for (const settlement of settlements) {
    const fromId = toIdString(settlement.fromUser);
    const toId = toIdString(settlement.toUser);
    const fromEntry = ledger.get(fromId);
    const toEntry = ledger.get(toId);

    if (fromEntry) {
      fromEntry.settlementsPaidPaise += settlement.amount;
    }
    if (toEntry) {
      toEntry.settlementsReceivedPaise += settlement.amount;
    }
  }

  const results = [];
  for (const entry of ledger.values()) {
    entry.balancePaise =
      entry.totalPaidPaise -
      entry.totalSharePaise +
      entry.settlementsPaidPaise -
      entry.settlementsReceivedPaise;
    results.push(entry);
  }

  return results;
}

/**
 * Generates simplified "Who Pays Whom" settlement suggestions using a greedy
 * matching of largest debtors to largest creditors. Operates strictly in integer paise.
 *
 * @param {Array<{ user: { id: string, name: string, email: string }, balancePaise: number }>} memberBalances
 * @returns {Array<{ from: { id: string, name: string, email: string }, to: { id: string, name: string, email: string }, amountPaise: number }>}
 */
function calculateWhoPaysWhom(memberBalances) {
  const creditors = [];
  const debtors = [];

  for (const entry of memberBalances) {
    if (entry.balancePaise > 0) {
      creditors.push({ user: entry.user, remaining: entry.balancePaise });
    } else if (entry.balancePaise < 0) {
      debtors.push({ user: entry.user, remaining: -entry.balancePaise });
    }
  }

  creditors.sort((a, b) => b.remaining - a.remaining || a.user.id.localeCompare(b.user.id));
  debtors.sort((a, b) => b.remaining - a.remaining || a.user.id.localeCompare(b.user.id));

  const transfers = [];
  let cIdx = 0;
  let dIdx = 0;

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const creditor = creditors[cIdx];
    const debtor = debtors[dIdx];
    const amountPaise = Math.min(creditor.remaining, debtor.remaining);

    if (amountPaise > 0) {
      transfers.push({
        from: debtor.user,
        to: creditor.user,
        amountPaise,
      });
    }

    creditor.remaining -= amountPaise;
    debtor.remaining -= amountPaise;

    if (creditor.remaining === 0) cIdx += 1;
    if (debtor.remaining === 0) dIdx += 1;
  }

  return transfers;
}

module.exports = {
  calculateMemberBalances,
  calculateWhoPaysWhom,
};

