process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_for_advanced_suite';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const ExpenseShare = require('../models/ExpenseShare');
const PaymentRequest = require('../models/PaymentRequest');
const RecurringExpense = require('../models/RecurringExpense');
const Settlement = require('../models/Settlement');
const { processDueRecurringExpenses } = require('../services/recurringExpenseService');

let mongoServer;

async function registerUser(name, email) {
  const res = await request(app)
    .post('/auth/register')
    .send({ name, email, password: 'Password123' });
  assert.equal(res.status, 201);
  return res.body;
}

describe('Advanced Features: Split Modes, Expense Edit/Delete, Member Management, Recurring Expenses, Insights', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Group.deleteMany({}),
      Expense.deleteMany({}),
      ExpenseShare.deleteMany({}),
      PaymentRequest.deleteMany({}),
      RecurringExpense.deleteMany({}),
      Settlement.deleteMany({}),
    ]);
  });

  it('supports exact, percentage, and share splits, plus edit/delete with balance recalculation', async () => {
    const a = await registerUser('Alice', 'alice@splitora.test');
    const b = await registerUser('Bob', 'bob@splitora.test');
    const c = await registerUser('Charlie', 'charlie@splitora.test');

    // Update profile name
    const profRes = await request(app)
      .patch('/users/me/profile')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ name: 'Alice Updated' });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.body.user.name, 'Alice Updated');

    // Create group
    const grpRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ name: 'Trip Ledger', memberIds: [b.user.id, c.user.id] });
    assert.equal(grpRes.status, 201);
    const groupId = grpRes.body.group.id;

    // 1. Add percentage split expense
    const pctRes = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${a.token}`)
      .send({
        description: 'Hotel Booking',
        category: 'Accommodation',
        amount: 100000, // ₹1000
        paidBy: a.user.id,
        participantIds: [a.user.id, b.user.id, c.user.id],
        splitType: 'percentage',
        percentages: {
          [a.user.id]: 50,
          [b.user.id]: 30,
          [c.user.id]: 20,
        },
        expenseDate: '2026-11-15',
      });
    assert.equal(pctRes.status, 201);
    assert.equal(pctRes.body.expense.splitType, 'percentage');
    assert.equal(pctRes.body.paymentRequests.length, 2);

    // 2. Edit expense to shares split with updated amount
    const expenseId = pctRes.body.expense.id;
    const editRes = await request(app)
      .put(`/groups/${groupId}/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${b.token}`)
      .send({
        description: 'Hotel Deluxe Booking',
        category: 'Accommodation',
        amount: 120000, // ₹1200
        paidBy: a.user.id,
        participantIds: [a.user.id, b.user.id, c.user.id],
        splitType: 'shares',
        shares: {
          [a.user.id]: 2,
          [b.user.id]: 1,
          [c.user.id]: 1,
        },
        expenseDate: '2026-11-16',
      });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.expense.description, 'Hotel Deluxe Booking');
    assert.equal(editRes.body.expense.splitType, 'shares');
    // Shares 2:1:1 of 120000 => A=60000, B=30000, C=30000
    const detailsAfterEdit = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${a.token}`);
    const balById = Object.fromEntries(
      detailsAfterEdit.body.balances.map((entry) => [entry.user.id, entry.balancePaise])
    );
    assert.equal(balById[a.user.id], 60000);
    assert.equal(balById[b.user.id], -30000);
    assert.equal(balById[c.user.id], -30000);

    // 3. Delete expense -> balances return to zero & payment requests removed
    const delRes = await request(app)
      .delete(`/groups/${groupId}/expenses/${expenseId}`)
      .set('Authorization', `Bearer ${a.token}`);
    assert.equal(delRes.status, 200);

    const detailsAfterDel = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${a.token}`);
    assert.equal(detailsAfterDel.body.expenses.length, 0);
    assert.equal(detailsAfterDel.body.paymentRequests.length, 0);
    assert.ok(detailsAfterDel.body.balances.every((x) => x.balancePaise === 0));
  });

  it('adds and removes group members safely while enforcing permissions and balance checks', async () => {
    const creator = await registerUser('Creator', 'c@splitora.test');
    const u2 = await registerUser('MemberTwo', 'm2@splitora.test');
    const u3 = await registerUser('MemberThree', 'm3@splitora.test');

    const grp = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ name: 'Flat', memberIds: [u2.user.id] });
    const groupId = grp.body.group.id;

    // Direct add u3
    const addRes = await request(app)
      .post(`/groups/${groupId}/members`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ userId: u3.user.id });
    assert.equal(addRes.status, 200);
    assert.equal(addRes.body.group.members.length, 3);

    // Non-creator cannot remove member
    const forbiddenDel = await request(app)
      .delete(`/groups/${groupId}/members/${u3.user.id}`)
      .set('Authorization', `Bearer ${u2.token}`);
    assert.equal(forbiddenDel.status, 403);

    // Creator adds an exact split expense involving u3 so u3 has unsettled balance
    await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({
        description: 'Key Deposit',
        amount: 20000,
        paidBy: creator.user.id,
        participantIds: [creator.user.id, u3.user.id],
        splitType: 'exact',
        exactAmounts: { [creator.user.id]: 10000, [u3.user.id]: 10000 },
      });

    // Cannot remove u3 while balance != 0
    const blockedRemove = await request(app)
      .delete(`/groups/${groupId}/members/${u3.user.id}`)
      .set('Authorization', `Bearer ${creator.token}`);
    assert.equal(blockedRemove.status, 400);

    // Record settlement for u3 -> creator
    await request(app)
      .post(`/groups/${groupId}/settlements`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ fromUser: u3.user.id, toUser: creator.user.id, amount: 10000 });

    // Now creator removes settled u3 successfully
    const okRemove = await request(app)
      .delete(`/groups/${groupId}/members/${u3.user.id}`)
      .set('Authorization', `Bearer ${creator.token}`);
    assert.equal(okRemove.status, 200);
    assert.equal(okRemove.body.group.members.length, 2);

    // Cannot go below 2 members
    const tooSmall = await request(app)
      .delete(`/groups/${groupId}/members/${u2.user.id}`)
      .set('Authorization', `Bearer ${creator.token}`);
    assert.equal(tooSmall.status, 400);
  });

  it('creates recurring expenses, generates due expenses without duplicates, edits, and stops schedules', async () => {
    const a = await registerUser('Renter A', 'ra@splitora.test');
    const b = await registerUser('Renter B', 'rb@splitora.test');
    const outsider = await registerUser('Outsider', 'out@splitora.test');

    const grp = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ name: 'Apartment 5A', memberIds: [b.user.id] });
    const groupId = grp.body.group.id;

    // Schedule due immediately (startDate in past 1 minute) with monthly recurrence
    const pastStart = new Date(Date.now() - 60000).toISOString();
    const recRes = await request(app)
      .post('/recurring-expenses')
      .set('Authorization', `Bearer ${a.token}`)
      .send({
        groupId,
        description: 'Monthly Rent',
        category: 'Accommodation',
        amount: 200000,
        paidBy: a.user.id,
        participantIds: [a.user.id, b.user.id],
        frequency: 'monthly',
        startDate: pastStart,
      });
    assert.equal(recRes.status, 201);
    assert.equal(recRes.body.recurringExpense.generatedCount, 1);

    // Running scheduler again immediately must generate 0 duplicates
    const secondRunCount = await processDueRecurringExpenses(new Date());
    assert.equal(secondRunCount, 0);
    assert.equal(await Expense.countDocuments({ group: groupId }), 1);

    // Future-dated daily rule does not generate early, then generates once due
    const futureDate = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const dailyRes = await request(app)
      .post('/recurring-expenses')
      .set('Authorization', `Bearer ${a.token}`)
      .send({
        groupId,
        description: 'Daily Milk',
        category: 'Food & Dining',
        amount: 6000,
        paidBy: b.user.id,
        participantIds: [a.user.id, b.user.id],
        frequency: 'daily',
        startDate: futureDate.toISOString(),
      });
    assert.equal(dailyRes.status, 201);
    assert.equal(dailyRes.body.recurringExpense.generatedCount, 0);

    // Simulated clock 3 hours later triggers the daily occurrence once
    const generated = await processDueRecurringExpenses(new Date(futureDate.getTime() + 5000));
    assert.equal(generated, 1);
    assert.equal(await Expense.countDocuments({ group: groupId }), 2);

    // Non-member cannot edit/stop recurring rule (403)
    const forbidStop = await request(app)
      .post(`/recurring-expenses/${dailyRes.body.recurringExpense.id}/stop`)
      .set('Authorization', `Bearer ${outsider.token}`);
    assert.equal(forbidStop.status, 403);

    // Authorized member edits and stops schedule
    const editRec = await request(app)
      .put(`/recurring-expenses/${dailyRes.body.recurringExpense.id}`)
      .set('Authorization', `Bearer ${b.token}`)
      .send({ description: 'Daily Milk Updated', amount: 7000 });
    assert.equal(editRec.status, 200);
    assert.equal(editRec.body.recurringExpense.description, 'Daily Milk Updated');

    const stopRec = await request(app)
      .post(`/recurring-expenses/${dailyRes.body.recurringExpense.id}/stop`)
      .set('Authorization', `Bearer ${a.token}`);
    assert.equal(stopRec.status, 200);
    assert.equal(stopRec.body.recurringExpense.status, 'STOPPED');
  });

  it('computes real database month-over-month Smart Spending Insights and contribution breakdown', async () => {
    const a = await registerUser('Priya', 'priya.ins@splitora.test');
    const b = await registerUser('Rahul', 'rahul.ins@splitora.test');

    const grp = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${a.token}`)
      .send({ name: 'Apartment', memberIds: [b.user.id] });
    const groupId = grp.body.group.id;

    const now = new Date();
    const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 10);
    const currMonth = new Date(now.getFullYear(), now.getMonth(), 10);

    // Last month Food: ₹1000
    await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${a.token}`)
      .send({
        description: 'Last month dinner',
        category: 'Food & Dining',
        amount: 100000,
        paidBy: a.user.id,
        expenseDate: prevMonth.toISOString().split('T')[0],
      });

    // This month Food: ₹1180 (+18% more on Food & Dining!)
    await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${b.token}`)
      .send({
        description: 'This month groceries',
        category: 'Food & Dining',
        amount: 118000,
        paidBy: b.user.id,
        expenseDate: currMonth.toISOString().split('T')[0],
      });

    const analyticsRes = await request(app)
      .get('/analytics')
      .set('Authorization', `Bearer ${a.token}`);
    assert.equal(analyticsRes.status, 200);
    const body = analyticsRes.body;

    assert.equal(body.monthComparison.previousMonthSpendPaise, 100000);
    assert.equal(body.monthComparison.currentMonthSpendPaise, 118000);
    assert.equal(body.monthComparison.changePercent, 18);

    assert.ok(
      body.insights.some((i) =>
        i.title.includes('18% more on Food & Dining this month compared to last month')
      )
    );
    assert.ok(
      body.insights.some((i) =>
        i.title.includes('Food & Dining is your highest spending category')
      )
    );
    assert.ok(
      body.insights.some((i) =>
        i.title.includes('Apartment group has the highest shared expenses')
      )
    );
    assert.equal(body.contributionBreakdown.length, 2);
  });

  it('edits group name/icon for creators only, sets security headers, and strips NoSQL $ operators', async () => {
    const creator = await registerUser('Owner', 'owner@splitora.test');
    const member = await registerUser('Partner', 'partner@splitora.test');

    const grp = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ name: 'Old Name', icon: 'wallet', memberIds: [member.user.id] });
    const groupId = grp.body.group.id;

    // Security headers check
    assert.equal(grp.headers['x-content-type-options'], 'nosniff');
    assert.equal(grp.headers['x-frame-options'], 'DENY');
    assert.equal(grp.headers['x-powered-by'], undefined);

    // Non-creator cannot rename group
    const forbidRename = await request(app)
      .patch(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Hijacked Name' });
    assert.equal(forbidRename.status, 403);

    // Creator updates group name and icon
    const okRename = await request(app)
      .patch(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ name: 'Goa Villa 2026', icon: 'plane' });
    assert.equal(okRename.status, 200);
    assert.equal(okRename.body.group.name, 'Goa Villa 2026');
    assert.equal(okRename.body.group.icon, 'plane');

    // NoSQL $-operator injection attempt on login is sanitized and rejected with 400
    const nosqlAttempt = await request(app)
      .post('/auth/login')
      .send({ email: { $ne: null }, password: { $gt: '' } });
    assert.equal(nosqlAttempt.status, 400);
  });
});

