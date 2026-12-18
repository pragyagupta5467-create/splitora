process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_for_upi_suite';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { validateUpiId, buildUpiIntents, paiseToUpiAmount } = require('../utils/upi');
const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const ExpenseShare = require('../models/ExpenseShare');
const PaymentRequest = require('../models/PaymentRequest');
const PaymentTransaction = require('../models/PaymentTransaction');
const Settlement = require('../models/Settlement');

let mongoServer;

async function registerUser({ name, email, password = 'Password123' }) {
  const res = await request(app).post('/auth/register').send({ name, email, password });
  assert.equal(res.status, 201);
  return res.body;
}

describe('UPI Utilities', () => {
  it('validates VPA format and converts paise to exact UPI decimal strings', () => {
    assert.equal(validateUpiId('  Pragya.Gupta@OKICICI '), 'pragya.gupta@okicici');
    assert.throws(() => validateUpiId('invalid-vpa'), /Invalid UPI ID/);
    assert.throws(() => validateUpiId('missing@'), /Invalid UPI ID/);
    assert.equal(paiseToUpiAmount(30000), '300.00');
    assert.equal(paiseToUpiAmount(3334), '33.34');
  });

  it('builds encoded UPI intent URIs for GPay, PhonePe, Paytm, and generic UPI', () => {
    const intents = buildUpiIntents({
      recipientUpiId: 'pragya@okicici',
      recipientName: 'Pragya Gupta',
      amountPaise: 30000,
      transactionRef: 'SPL12345',
      description: 'Dinner at Bistro',
    });
    assert.ok(intents.upiUri.startsWith('upi://pay?'));
    assert.ok(intents.upiUri.includes('pa=pragya%40okicici'));
    assert.ok(intents.upiUri.includes('am=300.00'));
    assert.ok(intents.upiUri.includes('tr=SPL12345'));
    assert.ok(intents.gpayUri.startsWith('tez://upi/pay?'));
    assert.ok(intents.phonepeUri.startsWith('phonepe://pay?'));
    assert.ok(intents.paytmUri.startsWith('paytmmp://pay?'));
  });
});

describe('UPI Payment Integration & Settlement APIs', () => {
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
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;

    await Promise.all([
      User.deleteMany({}),
      Group.deleteMany({}),
      Expense.deleteMany({}),
      ExpenseShare.deleteMany({}),
      PaymentRequest.deleteMany({}),
      PaymentTransaction.deleteMany({}),
      Settlement.deleteMany({}),
    ]);
  });

  it('links, updates, validates, and removes UPI ID without asking for PIN/OTP', async () => {
    const pragya = await registerUser({ name: 'Pragya', email: 'pragya@example.com' });

    const invalidRes = await request(app)
      .put('/users/me/payment-settings')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ upiId: 'not-a-vpa', preferredApp: 'gpay' });
    assert.equal(invalidRes.status, 400);

    const saveRes = await request(app)
      .put('/users/me/payment-settings')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ upiId: 'pragya@okicici', preferredApp: 'phonepe' });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.body.upiDetails.upiId, 'pragya@okicici');
    assert.equal(saveRes.body.upiDetails.preferredApp, 'phonepe');
    // Without Razorpay keys, status must be FORMAT_VALIDATED (never fake PROVIDER_VERIFIED)
    assert.equal(saveRes.body.upiDetails.verificationStatus, 'FORMAT_VALIDATED');

    const getRes = await request(app)
      .get('/users/me/payment-settings')
      .set('Authorization', `Bearer ${pragya.token}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.upiDetails.upiId, 'pragya@okicici');

    const delRes = await request(app)
      .delete('/users/me/payment-settings')
      .set('Authorization', `Bearer ${pragya.token}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.upiDetails.upiId, null);
    assert.equal(delRes.body.upiDetails.verificationStatus, 'NOT_LINKED');
  });

  it('generates payment requests on expense creation, supports initiate/cancel, and never fakes PAID status', async () => {
    const pragya = await registerUser({ name: 'Pragya', email: 'pragya@example.com' });
    const riya = await registerUser({ name: 'Riya', email: 'riya@example.com' });
    const rahul = await registerUser({ name: 'Rahul', email: 'rahul@example.com' });

    // Pragya links her UPI ID
    await request(app)
      .put('/users/me/payment-settings')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ upiId: 'pragya@okicici', preferredApp: 'gpay' });

    const grpRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ name: 'Dinner Squad', memberIds: [riya.user.id, rahul.user.id] });
    const groupId = grpRes.body.group.id;

    // Pragya pays ₹900 (90000 paise) -> Riya owes ₹300, Rahul owes ₹300
    const expRes = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ description: 'Dinner', amount: 90000, paidBy: pragya.user.id });
    assert.equal(expRes.status, 201);

    const detailsRes = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${riya.token}`);
    assert.equal(detailsRes.status, 200);
    assert.equal(detailsRes.body.paymentRequests.length, 2);

    const riyaReq = detailsRes.body.paymentRequests.find((r) => r.fromUser.id === riya.user.id);
    assert.equal(riyaReq.amount, 30000);
    assert.equal(riyaReq.toUser.id, pragya.user.id);
    assert.equal(riyaReq.status, 'PENDING');
    assert.equal(riyaReq.recipientUpiId, 'pragya@okicici');

    // Ownership protection: Rahul cannot initiate Riya's payment request (403)
    const hijacked = await request(app)
      .post(`/payments/requests/${riyaReq.id}/initiate`)
      .set('Authorization', `Bearer ${rahul.token}`)
      .send({ upiApp: 'gpay' });
    assert.equal(hijacked.status, 403);

    // Riya initiates UPI payment -> status becomes INITIATED (NEVER PAID!)
    const initRes = await request(app)
      .post(`/payments/requests/${riyaReq.id}/initiate`)
      .set('Authorization', `Bearer ${riya.token}`)
      .send({ upiApp: 'gpay' });
    assert.equal(initRes.status, 200);
    assert.equal(initRes.body.paymentRequest.status, 'INITIATED');
    assert.equal(initRes.body.transaction.status, 'INITIATED');
    assert.ok(initRes.body.intents.upiUri.includes('am=300.00'));

    // Verification without provider keys returns 503 (never simulates PAID)
    const noProvVerify = await request(app)
      .post('/payments/verify')
      .set('Authorization', `Bearer ${riya.token}`)
      .send({
        paymentRequestId: riyaReq.id,
        razorpayOrderId: 'order_fake',
        razorpayPaymentId: 'pay_fake',
        razorpaySignature: 'sig_fake',
      });
    assert.equal(noProvVerify.status, 503);

    // Riya cancels her attempt -> transaction becomes CANCELLED, request returns to PENDING
    const cancelRes = await request(app)
      .post(`/payments/requests/${riyaReq.id}/cancel`)
      .set('Authorization', `Bearer ${riya.token}`)
      .send({ reason: 'Switched UPI app' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.paymentRequest.status, 'PENDING');

    const riyaDash = await request(app)
      .get('/payments')
      .set('Authorization', `Bearer ${riya.token}`);
    assert.equal(riyaDash.status, 200);
    assert.equal(riyaDash.body.summary.totalIOwePaise, 30000);
    assert.equal(riyaDash.body.summary.failedCount, 1);
  });

  it('verifies Razorpay webhook HMAC signature, marks PAID, updates balances, and prevents duplicates', async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_123';

    const pragya = await registerUser({ name: 'Pragya', email: 'pragya2@example.com' });
    const riya = await registerUser({ name: 'Riya', email: 'riya2@example.com' });

    await request(app)
      .put('/users/me/payment-settings')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ upiId: 'pragya2@okicici', preferredApp: 'gpay' });

    const grpRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ name: 'Duo Coffee', memberIds: [riya.user.id] });
    const groupId = grpRes.body.group.id;

    await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ description: 'Coffee', amount: 40000, paidBy: pragya.user.id });

    const detailsBefore = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${riya.token}`);
    const reqItem = detailsBefore.body.paymentRequests[0];
    assert.equal(reqItem.amount, 20000);

    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_1001',
            order_id: 'order_rzp_1001',
            amount: 20000,
            notes: {
              paymentRequestId: reqItem.id,
            },
          },
        },
      },
    });

    // Reject tampered webhook signature
    const badWebhook = await request(app)
      .post('/payments/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'deadbeef')
      .send(webhookPayload);
    assert.equal(badWebhook.status, 401);

    // Valid HMAC-SHA256 signature settles payment cleanly
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(webhookPayload)
      .digest('hex');

    const okWebhook = await request(app)
      .post('/payments/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig)
      .send(webhookPayload);
    assert.equal(okWebhook.status, 200);
    assert.equal(okWebhook.body.status, 'PAID');
    assert.equal(okWebhook.body.alreadyPaid, false);

    // Duplicate webhook is idempotent and must NOT create a second settlement
    const dupWebhook = await request(app)
      .post('/payments/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig)
      .send(webhookPayload);
    assert.equal(dupWebhook.status, 200);
    assert.equal(dupWebhook.body.alreadyPaid, true);

    // Group balances are now 0 and settlements count is exactly 1
    const detailsAfter = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${pragya.token}`);
    assert.equal(detailsAfter.body.settlements.length, 1);
    assert.equal(detailsAfter.body.whoPaysWhom.length, 0);
    assert.equal(detailsAfter.body.paymentRequests[0].status, 'PAID');

    // Duplicate initiation of already PAID request is blocked (400)
    const retryPaid = await request(app)
      .post(`/payments/requests/${reqItem.id}/initiate`)
      .set('Authorization', `Bearer ${riya.token}`)
      .send({ upiApp: 'gpay' });
    assert.equal(retryPaid.status, 400);
  });

  it('splits expense only among selected participating members and returns generated payment requests', async () => {
    const pragya = await registerUser({ name: 'Pragya', email: 'pragya3@example.com' });
    const riya = await registerUser({ name: 'Riya', email: 'riya3@example.com' });
    const rahul = await registerUser({ name: 'Rahul', email: 'rahul3@example.com' });

    const grpRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ name: 'Roommates', memberIds: [riya.user.id, rahul.user.id] });
    const groupId = grpRes.body.group.id;

    // Reject fewer than 2 participants
    const oneParticipant = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({
        description: 'Cab',
        amount: 20000,
        paidBy: pragya.user.id,
        participantIds: [riya.user.id],
      });
    assert.equal(oneParticipant.status, 400);

    // Split ₹100.00 only between Pragya and Riya (Rahul did not participate)
    const expRes = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({
        description: 'Lunch',
        category: 'Food & Dining',
        amount: 10000,
        paidBy: pragya.user.id,
        participantIds: [pragya.user.id, riya.user.id],
      });
    assert.equal(expRes.status, 201);
    assert.equal(expRes.body.expense.splits.length, 2);
    assert.deepEqual(
      expRes.body.expense.splits.map((s) => s.amount),
      [5000, 5000]
    );
    assert.equal(expRes.body.paymentRequests.length, 1);
    assert.equal(expRes.body.paymentRequests[0].fromUser.id, riya.user.id);
    assert.equal(expRes.body.paymentRequests[0].amount, 5000);

    const details = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${rahul.token}`);
    const balMap = Object.fromEntries(
      details.body.balances.map((b) => [b.user.id, b.balancePaise])
    );
    assert.equal(balMap[pragya.user.id], 5000);
    assert.equal(balMap[riya.user.id], -5000);
    assert.equal(balMap[rahul.user.id], 0);
  });
});

