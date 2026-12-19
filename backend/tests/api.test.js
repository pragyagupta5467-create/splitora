process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_for_integration';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Group = require('../models/Group');
const Expense = require('../models/Expense');
const Settlement = require('../models/Settlement');
const RefreshToken = require('../models/RefreshToken');
const { seedTestUsers } = require('../seed/seedUsers');

let mongoServer;

async function registerAndLoginUser({ name, email, password = 'Password123' }) {
  const regRes = await request(app)
    .post('/auth/register')
    .send({ name, email, password });
  assert.equal(regRes.status, 201);
  assert.ok(regRes.body.token);
  assert.equal(regRes.body.user.password, undefined);

  const loginRes = await request(app)
    .post('/auth/login')
    .send({ email, password });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.body.token);
  return loginRes.body;
}

describe('Splitora Real-Data API Integration Tests', () => {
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
      Settlement.deleteMany({}),
      RefreshToken.deleteMany({}),
    ]);
  });

  it('registers real users with validation, duplicate prevention, password hashing, and JWT', async () => {
    const badName = await request(app)
      .post('/auth/register')
      .send({ name: 'A', email: 'valid@example.com', password: 'Password123' });
    assert.equal(badName.status, 400);

    const badEmail = await request(app)
      .post('/auth/register')
      .send({ name: 'Candidate One', email: 'not-an-email', password: 'Password123' });
    assert.equal(badEmail.status, 400);

    const weakPass = await request(app)
      .post('/auth/register')
      .send({ name: 'Candidate One', email: 'cand1@example.com', password: 'short' });
    assert.equal(weakPass.status, 400);

    const regRes = await request(app)
      .post('/auth/register')
      .send({ name: 'Ananya Verma', email: 'Ananya@Example.com', password: 'Password123' });
    assert.equal(regRes.status, 201);
    assert.ok(regRes.body.token);
    assert.equal(regRes.body.user.email, 'ananya@example.com');
    assert.equal(regRes.body.user.password, undefined);

    // Password in MongoDB must be hashed, never plaintext
    const dbUser = await User.findOne({ email: 'ananya@example.com' }).select('+password');
    assert.ok(dbUser);
    assert.notEqual(dbUser.password, 'Password123');
    assert.ok(dbUser.password.startsWith('$2'));

    // Duplicate email rejected with 409 and exact message
    const dupRes = await request(app)
      .post('/auth/register')
      .send({ name: 'Duplicate', email: 'ananya@example.com', password: 'Password123' });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.error, 'This account already exists. Please sign in.');

    // Demo login routes should no longer exist
    const removedDemo = await request(app).get('/auth/demo-users');
    assert.equal(removedDemo.status, 404);
  });

  it('authenticates registered users, rejects unregistered/wrong credentials, and rejects invalid/expired JWTs', async () => {
    const unregistered = await request(app)
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password123' });
    assert.equal(unregistered.status, 401);

    const { token, user } = await registerAndLoginUser({
      name: 'Kabir Sen',
      email: 'kabir@example.com',
    });

    const wrongPass = await request(app)
      .post('/auth/login')
      .send({ email: 'kabir@example.com', password: 'WrongPassword1' });
    assert.equal(wrongPass.status, 401);

    const noToken = await request(app).get('/groups');
    assert.equal(noToken.status, 401);

    const invalidToken = await request(app)
      .get('/groups')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(invalidToken.status, 401);

    const expiredToken = jwt.sign(
      { sub: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/groups')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(expiredRes.status, 401);

    const meRes = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.id, user.id);
  });

  it('creates a group with creator auto-included, enforces >= 2 members, and restricts non-member access (403)', async () => {
    const userA = await registerAndLoginUser({ name: 'User Alpha', email: 'alpha@example.com' });
    const userB = await registerAndLoginUser({ name: 'User Beta', email: 'beta@example.com' });
    const userC = await registerAndLoginUser({ name: 'User Gamma', email: 'gamma@example.com' });

    const tooFew = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Solo Trip', memberIds: [userA.user.id] });
    assert.equal(tooFew.status, 400);

    const createRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Goa Trip', memberIds: [userB.user.id] });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.group.members.length, 2);

    const aGroups = await request(app)
      .get('/groups')
      .set('Authorization', `Bearer ${userA.token}`);
    assert.equal(aGroups.body.groups.length, 1);

    const cGroups = await request(app)
      .get('/groups')
      .set('Authorization', `Bearer ${userC.token}`);
    assert.equal(cGroups.body.groups.length, 0);

    const forbidden = await request(app)
      .get(`/groups/${createRes.body.group.id}`)
      .set('Authorization', `Bearer ${userC.token}`);
    assert.equal(forbidden.status, 403);
  });

  it('adds expenses with integer paise validation, equal split remainder handling, balances, and settlements', async () => {
    const u1 = await registerAndLoginUser({ name: 'Member One', email: 'm1@example.com' });
    const u2 = await registerAndLoginUser({ name: 'Member Two', email: 'm2@example.com' });
    const u3 = await registerAndLoginUser({ name: 'Member Three', email: 'm3@example.com' });

    const groupRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ name: 'Flatmates', memberIds: [u2.user.id, u3.user.id] });
    const groupId = groupRes.body.group.id;

    // Reject float amount & out-of-range amounts
    const floatRes = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ description: 'Coffee', amount: 100.5, paidBy: u1.user.id });
    assert.equal(floatRes.status, 400);

    const lowRes = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ description: 'Candy', amount: 50, paidBy: u1.user.id });
    assert.equal(lowRes.status, 400);

    const highRes = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ description: 'Car', amount: 10000001, paidBy: u1.user.id });
    assert.equal(highRes.status, 400);

    // Add valid ₹100 (10000 paise) expense
    const expRes = await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({
        description: 'Snacks',
        category: 'Food & Dining',
        amount: 10000,
        paidBy: u1.user.id,
      });
    assert.equal(expRes.status, 201);
    assert.deepEqual(
      expRes.body.expense.splits.map((s) => s.amount),
      [3334, 3333, 3333]
    );

    const detailsRes = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${u2.token}`);
    assert.equal(detailsRes.status, 200);

    const balanceMap = Object.fromEntries(
      detailsRes.body.balances.map((b) => [b.user.id, b.balancePaise])
    );
    assert.equal(balanceMap[u1.user.id], 6666);
    assert.equal(balanceMap[u2.user.id], -3333);
    assert.equal(balanceMap[u3.user.id], -3333);
    assert.equal(detailsRes.body.whoPaysWhom.length, 2);

    // Record real settlement
    const settleRes = await request(app)
      .post(`/groups/${groupId}/settlements`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({
        fromUser: u2.user.id,
        toUser: u1.user.id,
        amount: 3333,
        note: 'Bank transfer',
      });
    assert.equal(settleRes.status, 201);

    const afterSettle = await request(app)
      .get(`/groups/${groupId}`)
      .set('Authorization', `Bearer ${u1.token}`);
    const afterMap = Object.fromEntries(
      afterSettle.body.balances.map((b) => [b.user.id, b.balancePaise])
    );
    assert.equal(afterMap[u1.user.id], 3333);
    assert.equal(afterMap[u2.user.id], 0);
    assert.equal(afterMap[u3.user.id], -3333);
  });

  it('computes dashboard, analytics, settlements, activity, and preferences strictly from MongoDB records', async () => {
    const u1 = await registerAndLoginUser({ name: 'Riya Kapoor', email: 'riya@example.com' });
    const u2 = await registerAndLoginUser({ name: 'Dev Joshi', email: 'dev@example.com' });
    const u3 = await registerAndLoginUser({ name: 'Neha Nair', email: 'neha@example.com' });

    const groupRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ name: 'Manali Retreat', memberIds: [u2.user.id, u3.user.id] });
    const groupId = groupRes.body.group.id;

    await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({
        description: 'Hotel Stay',
        category: 'Accommodation',
        amount: 90000,
        paidBy: u1.user.id,
      });

    await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({
        description: 'Cab Ride',
        category: 'Travel & Transport',
        amount: 30000,
        paidBy: u2.user.id,
      });

    const dashRes = await request(app)
      .get('/dashboard')
      .set('Authorization', `Bearer ${u1.token}`);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.summary.totalGroupExpensesPaise, 120000);
    assert.equal(dashRes.body.summary.totalPaidByMePaise, 90000);
    assert.equal(dashRes.body.summary.amountOwedToMePaise, 50000);

    const analyticsRes = await request(app)
      .get('/analytics')
      .set('Authorization', `Bearer ${u1.token}`);
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.body.totals.totalSpendPaise, 120000);

    const settlementsRes = await request(app)
      .get('/settlements')
      .set('Authorization', `Bearer ${u1.token}`);
    assert.equal(settlementsRes.status, 200);
    assert.equal(settlementsRes.body.pendingTransfers.length, 2);

    const activityRes = await request(app)
      .get('/activity?type=expense')
      .set('Authorization', `Bearer ${u1.token}`);
    assert.equal(activityRes.status, 200);
    assert.equal(activityRes.body.activities.length, 2);

    const prefRes = await request(app)
      .patch('/users/me/preferences')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ theme: 'dark', compactMode: true });
    assert.equal(prefRes.status, 200);
    assert.equal(prefRes.body.user.preferences.theme, 'dark');
  });

  it('persists session via HttpOnly cookie across /auth/me and protected routes, clears on /auth/logout, and restores on re-login', async () => {
    const agent = request.agent(app);

    const regRes = await agent
      .post('/auth/register')
      .send({ name: 'Cookie User', email: 'cookie@example.com', password: 'Password123' });
    assert.equal(regRes.status, 201);

    const setCookieHeader = regRes.headers['set-cookie']?.[0] || '';
    assert.ok(setCookieHeader.includes('splitora_token='));
    assert.ok(setCookieHeader.includes('HttpOnly'));

    // Subsequent requests using only the HttpOnly cookie (no Authorization header)
    const meAfterReg = await agent.get('/auth/me');
    assert.equal(meAfterReg.status, 200);
    assert.equal(meAfterReg.body.user.email, 'cookie@example.com');

    const dashAfterReg = await agent.get('/dashboard');
    assert.equal(dashAfterReg.status, 200);

    // Explicit logout clears cookie
    const logoutRes = await agent.post('/auth/logout');
    assert.equal(logoutRes.status, 200);

    const meAfterLogout = await agent.get('/auth/me');
    assert.equal(meAfterLogout.status, 401);

    const groupsAfterLogout = await agent.get('/groups');
    assert.equal(groupsAfterLogout.status, 401);

    // Re-login with same existing account restores cookie session
    const reloginRes = await agent
      .post('/auth/login')
      .send({ email: 'cookie@example.com', password: 'Password123', rememberMe: true });
    assert.equal(reloginRes.status, 200);

    const meAfterRelogin = await agent.get('/auth/me');
    assert.equal(meAfterRelogin.status, 200);
    assert.equal(meAfterRelogin.body.user.email, 'cookie@example.com');
  });

  it('rotates refresh tokens via POST /auth/refresh, revokes on logout, and rejects reused refresh cookies', async () => {
    const agent = request.agent(app);

    const regRes = await agent
      .post('/auth/register')
      .send({ name: 'Refresh User', email: 'refresh@example.com', password: 'Password123' });
    assert.equal(regRes.status, 201);

    const setCookies = regRes.headers['set-cookie'] || [];
    const oldRefreshCookie = setCookies.find((c) => c.startsWith('splitora_refresh_token='));
    assert.ok(oldRefreshCookie);
    assert.ok(oldRefreshCookie.includes('HttpOnly'));

    const refreshRes = await agent.post('/auth/refresh');
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.accessToken);

    // Reusing the already-rotated old refresh cookie must fail with 401
    const reuseOldRes = await request(app)
      .post('/auth/refresh')
      .set('Cookie', oldRefreshCookie.split(';')[0]);
    assert.equal(reuseOldRes.status, 401);

    // Logout revokes current refresh token
    await agent.post('/auth/logout');
    const afterLogoutRefresh = await agent.post('/auth/refresh');
    assert.equal(afterLogoutRefresh.status, 401);
  });

  it('exports group expenses as CSV, records group_created in activity, and runs seedTestUsers idempotently', async () => {
    const seeded1 = await seedTestUsers();
    assert.equal(seeded1.length, 3);
    const seeded2 = await seedTestUsers();
    assert.equal(seeded2.length, 3);

    const u1 = await registerAndLoginUser({ name: 'Csv Owner', email: 'csv1@example.com' });
    const u2 = await registerAndLoginUser({ name: 'Csv Member', email: 'csv2@example.com' });
    const outsider = await registerAndLoginUser({ name: 'Outsider', email: 'csvout@example.com' });

    const grpRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ name: 'Ladakh Expedition', memberIds: [u2.user.id] });
    const groupId = grpRes.body.group.id;

    await request(app)
      .post(`/groups/${groupId}/expenses`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({
        description: 'Fuel & Tolls',
        category: 'Travel & Transport',
        amount: 25000,
        paidBy: u1.user.id,
      });

    // Non-member cannot export CSV -> 403
    const forbiddenCsv = await request(app)
      .get(`/groups/${groupId}/expenses/export`)
      .set('Authorization', `Bearer ${outsider.token}`);
    assert.equal(forbiddenCsv.status, 403);

    const csvRes = await request(app)
      .get(`/groups/${groupId}/expenses/export`)
      .set('Authorization', `Bearer ${u2.token}`);
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.headers['content-type'].includes('text/csv'));
    assert.ok(csvRes.text.includes('Date,Description,Category,Paid By,Amount (INR),Split Breakdown'));
    assert.ok(csvRes.text.includes('Fuel & Tolls'));
    assert.ok(csvRes.text.includes('250.00'));

    // Activity timeline tracks group_created and expense
    const actAll = await request(app)
      .get('/activity')
      .set('Authorization', `Bearer ${u1.token}`);
    assert.equal(actAll.status, 200);
    assert.ok(actAll.body.activities.some((a) => a.type === 'group_created'));
    assert.ok(actAll.body.activities.some((a) => a.type === 'expense'));
  });

  it('allows Vercel and local dev CORS origins with credentials, rejects untrusted origins, and sets SameSite=None over HTTPS proxy', async () => {
    const vercelPreflight = await request(app)
      .options('/auth/login')
      .set('Origin', 'https://splitora-frontend.vercel.app')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    assert.equal(vercelPreflight.status, 204);
    assert.equal(
      vercelPreflight.headers['access-control-allow-origin'],
      'https://splitora-frontend.vercel.app'
    );
    assert.equal(vercelPreflight.headers['access-control-allow-credentials'], 'true');

    const localPreflight = await request(app)
      .options('/api/groups')
      .set('Origin', 'http://localhost:5174')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization');
    assert.equal(localPreflight.status, 204);
    assert.equal(localPreflight.headers['access-control-allow-origin'], 'http://localhost:5174');

    const blockedCors = await request(app)
      .options('/auth/login')
      .set('Origin', 'https://untrusted-domain.example.com')
      .set('Access-Control-Request-Method', 'POST');
    assert.equal(blockedCors.status, 403);
    assert.equal(blockedCors.headers['access-control-allow-origin'], undefined);

    const httpsReg = await request(app)
      .post('/api/auth/register')
      .set('X-Forwarded-Proto', 'https')
      .set('Origin', 'https://splitora-frontend.vercel.app')
      .send({
        name: 'Vercel User',
        email: 'verceluser@example.com',
        password: 'Password123',
      });
    assert.equal(httpsReg.status, 201);
    assert.equal(
      httpsReg.headers['access-control-allow-origin'],
      'https://splitora-frontend.vercel.app'
    );
    const setCookies = httpsReg.headers['set-cookie'] || [];
    assert.ok(setCookies.some((c) => c.includes('SameSite=None') && c.includes('Secure')));
  });
});
