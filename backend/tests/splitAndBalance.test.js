const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  splitEqually,
  computeExpenseSplits,
} = require('../services/splitService');
const { calculateMemberBalances, calculateWhoPaysWhom } = require('../services/balanceService');
const { assertValidPaise, formatPaise } = require('../utils/money');

describe('Money Utilities', () => {
  it('validates integer paise within ₹1 to ₹1,00,000', () => {
    assert.equal(assertValidPaise(100), 100);
    assert.equal(assertValidPaise(90000), 90000);
    assert.equal(assertValidPaise(10000000), 10000000);

    assert.throws(() => assertValidPaise(99), /between/);
    assert.throws(() => assertValidPaise(10000001), /between/);
    assert.throws(() => assertValidPaise(100.5), /integer/);
    assert.throws(() => assertValidPaise('1000'), /integer/);
  });

  it('formats paise accurately without floating point arithmetic', () => {
    assert.equal(formatPaise(90000), '₹900.00');
    assert.equal(formatPaise(3334), '₹33.34');
    assert.equal(formatPaise(-3333), '-₹33.33');
    assert.equal(formatPaise(10000000), '₹1,00,000.00');
  });
});

describe('Equal Split Algorithm', () => {
  it('splits ₹100 (10000 paise) among 3 members as 3334, 3333, 3333', () => {
    const splits = splitEqually(10000, ['u1', 'u2', 'u3']);
    assert.deepEqual(splits, [
      { user: 'u1', amount: 3334 },
      { user: 'u2', amount: 3333 },
      { user: 'u3', amount: 3333 },
    ]);
    const total = splits.reduce((sum, s) => sum + s.amount, 0);
    assert.equal(total, 10000);
  });

  it('handles remainder of 2 paise across 3 members', () => {
    const splits = splitEqually(101, ['u1', 'u2', 'u3']);
    assert.deepEqual(splits, [
      { user: 'u1', amount: 34 },
      { user: 'u2', amount: 34 },
      { user: 'u3', amount: 33 },
    ]);
    assert.equal(splits.reduce((s, x) => s + x.amount, 0), 101);
  });

  it('splits evenly when divisible without remainder', () => {
    const splits = splitEqually(90000, ['u1', 'u2', 'u3']);
    assert.deepEqual(splits, [
      { user: 'u1', amount: 30000 },
      { user: 'u2', amount: 30000 },
      { user: 'u3', amount: 30000 },
    ]);
  });

  it('rejects fewer than 2 members', () => {
    assert.throws(() => splitEqually(1000, ['u1']), /At least 2 members/);
  });
});

describe('Balance Calculation & Who Pays Whom', () => {
  const members = [
    { id: 'u1', name: 'Aarav', email: 'aarav@splitora.app' },
    { id: 'u2', name: 'Priya', email: 'priya@splitora.app' },
    { id: 'u3', name: 'Rohan', email: 'rohan@splitora.app' },
  ];

  it('computes net balances accurately across multiple expenses and remainders', () => {
    const expenses = [
      {
        amount: 10000, // ₹100 paid by u1 -> splits: u1=3334, u2=3333, u3=3333
        paidBy: 'u1',
        splits: splitEqually(10000, ['u1', 'u2', 'u3']),
      },
      {
        amount: 60000, // ₹600 paid by u2 -> splits: 20000 each
        paidBy: 'u2',
        splits: splitEqually(60000, ['u1', 'u2', 'u3']),
      },
    ];

    const balances = calculateMemberBalances(members, expenses);
    const byId = Object.fromEntries(balances.map((b) => [b.user.id, b]));

    // u1 paid 10000, owes 3334 + 20000 = 23334 -> -13334
    assert.equal(byId.u1.totalPaidPaise, 10000);
    assert.equal(byId.u1.totalSharePaise, 23334);
    assert.equal(byId.u1.balancePaise, -13334);

    // u2 paid 60000, owes 3333 + 20000 = 23333 -> +36667
    assert.equal(byId.u2.totalPaidPaise, 60000);
    assert.equal(byId.u2.totalSharePaise, 23333);
    assert.equal(byId.u2.balancePaise, 36667);

    // u3 paid 0, owes 3333 + 20000 = 23333 -> -23333
    assert.equal(byId.u3.totalPaidPaise, 0);
    assert.equal(byId.u3.totalSharePaise, 23333);
    assert.equal(byId.u3.balancePaise, -23333);

    // Zero-sum invariant
    const netSum = balances.reduce((s, b) => s + b.balancePaise, 0);
    assert.equal(netSum, 0);

    const transfers = calculateWhoPaysWhom(balances);
    assert.deepEqual(
      transfers.map((t) => ({ from: t.from.id, to: t.to.id, amountPaise: t.amountPaise })),
      [
        { from: 'u3', to: 'u2', amountPaise: 23333 },
        { from: 'u1', to: 'u2', amountPaise: 13334 },
      ]
    );
  });

  it('updates balances when a settlement is recorded', () => {
    const expenses = [
      {
        amount: 90000,
        paidBy: 'u1',
        splits: splitEqually(90000, ['u1', 'u2', 'u3']),
      },
    ];
    const settlements = [{ fromUser: 'u2', toUser: 'u1', amount: 30000 }];

    const balances = calculateMemberBalances(members, expenses, settlements);
    const byId = Object.fromEntries(balances.map((b) => [b.user.id, b]));

    assert.equal(byId.u1.balancePaise, 30000);
    assert.equal(byId.u2.balancePaise, 0);
    assert.equal(byId.u3.balancePaise, -30000);

    const transfers = calculateWhoPaysWhom(balances);
    assert.equal(transfers.length, 1);
    assert.equal(transfers[0].from.id, 'u3');
    assert.equal(transfers[0].to.id, 'u1');
    assert.equal(transfers[0].amountPaise, 30000);
  });
});

describe('Unequal Split Modes (Exact, Percentage, Shares)', () => {
  it('validates exact amount splits and enforces exact sum invariant', () => {
    const res = computeExpenseSplits({
      amountPaise: 90000,
      participantIds: ['u1', 'u2', 'u3'],
      splitType: 'exact',
      exactAmounts: { u1: 20000, u2: 30000, u3: 40000 },
    });
    assert.equal(res.splitType, 'exact');
    assert.deepEqual(res.splits, [
      { user: 'u1', amount: 20000 },
      { user: 'u2', amount: 30000 },
      { user: 'u3', amount: 40000 },
    ]);

    assert.throws(
      () =>
        computeExpenseSplits({
          amountPaise: 90000,
          participantIds: ['u1', 'u2'],
          splitType: 'exact',
          exactAmounts: { u1: 40000, u2: 40000 },
        }),
      /add up/
    );
  });

  it('splits by decimal percentages without losing or creating paise', () => {
    const res = computeExpenseSplits({
      amountPaise: 10000,
      participantIds: ['u1', 'u2', 'u3'],
      splitType: 'percentage',
      percentages: { u1: '33.34', u2: '33.33', u3: '33.33' },
    });
    assert.equal(res.splitType, 'percentage');
    assert.equal(res.splits.reduce((s, x) => s + x.amount, 0), 10000);
    assert.deepEqual(res.splits, [
      { user: 'u1', amount: 3334 },
      { user: 'u2', amount: 3333 },
      { user: 'u3', amount: 3333 },
    ]);

    assert.throws(
      () =>
        computeExpenseSplits({
          amountPaise: 10000,
          participantIds: ['u1', 'u2'],
          splitType: 'percentage',
          percentages: { u1: 50, u2: 40 },
        }),
      /100%/
    );
  });

  it('splits proportionally by shares with deterministic remainder assignment', () => {
    const res = computeExpenseSplits({
      amountPaise: 10000,
      participantIds: ['u1', 'u2', 'u3'],
      splitType: 'shares',
      shares: { u1: 2, u2: 1, u3: 1 },
    });
    assert.deepEqual(res.splits, [
      { user: 'u1', amount: 5000 },
      { user: 'u2', amount: 2500 },
      { user: 'u3', amount: 2500 },
    ]);

    const odd = computeExpenseSplits({
      amountPaise: 10000,
      participantIds: ['u1', 'u2', 'u3'],
      splitType: 'shares',
      shares: { u1: 1, u2: 1, u3: 1 },
    });
    assert.equal(odd.splits.reduce((s, x) => s + x.amount, 0), 10000);
    assert.deepEqual(odd.splits, [
      { user: 'u1', amount: 3334 },
      { user: 'u2', amount: 3333 },
      { user: 'u3', amount: 3333 },
    ]);
  });
});

