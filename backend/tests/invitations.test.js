process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_for_invites';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Group = require('../models/Group');
const GroupInvitation = require('../models/GroupInvitation');

let mongoServer;

async function registerUser({ name, email, password = 'Password123', inviteToken }) {
  const res = await request(app)
    .post('/auth/register')
    .send({ name, email, password, inviteToken });
  return res;
}

describe('Group Invitations & Auto-Join Flow', () => {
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
      GroupInvitation.deleteMany({}),
    ]);
  });

  it('creates a pending group invitation, forms the 2-member group on registration, and prevents reuse', async () => {
    const pragyaRes = await registerUser({ name: 'Pragya', email: 'pragya@example.com' });
    assert.equal(pragyaRes.status, 201);
    const pragya = pragyaRes.body;

    // Solo user generates an invite link for a new group "Goa Trip" with custom icon
    const invRes = await request(app)
      .post('/invitations')
      .set('Authorization', `Bearer ${pragya.token}`)
      .send({ groupName: 'Goa Trip', groupIcon: 'plane', invitedEmail: 'riya@example.com' });
    assert.equal(invRes.status, 201);
    assert.equal(invRes.body.invitation.status, 'PENDING');
    assert.equal(invRes.body.invitation.groupIcon, 'plane');
    assert.ok(invRes.body.token);
    assert.ok(invRes.body.inviteLink.includes(`/invite/${invRes.body.token}`));

    // No 1-member group should exist before acceptance
    assert.equal(await Group.countDocuments(), 0);

    // Public lookup shows PENDING invite details
    const previewRes = await request(app).get(`/invitations/${invRes.body.token}`);
    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.body.invitation.status, 'PENDING');
    assert.equal(previewRes.body.invitation.groupName, 'Goa Trip');

    // Wrong email cannot register with this email-locked invite
    const wrongEmailReg = await registerUser({
      name: 'Other Person',
      email: 'other@example.com',
      inviteToken: invRes.body.token,
    });
    assert.equal(wrongEmailReg.status, 403);

    // Intended user registers with inviteToken -> group auto-created with 2 real members!
    const riyaRes = await registerUser({
      name: 'Riya',
      email: 'riya@example.com',
      inviteToken: invRes.body.token,
    });
    assert.equal(riyaRes.status, 201);
    assert.ok(riyaRes.body.acceptedGroup);
    assert.equal(riyaRes.body.acceptedGroup.name, 'Goa Trip');
    assert.equal(riyaRes.body.acceptedGroup.icon, 'plane');
    assert.equal(riyaRes.body.acceptedGroup.members.length, 2);

    // Invitation status is now ACCEPTED and cannot be reused
    const listRes = await request(app)
      .get('/invitations')
      .set('Authorization', `Bearer ${pragya.token}`);
    assert.equal(listRes.body.invitations[0].status, 'ACCEPTED');

    const reuseRes = await request(app)
      .post(`/invitations/${invRes.body.token}/accept`)
      .set('Authorization', `Bearer ${pragya.token}`);
    assert.equal(reuseRes.status, 410);
  });

  it('invites a member to an existing group, enforces 403 for non-members, and blocks expired invites', async () => {
    const u1 = (await registerUser({ name: 'Pragya', email: 'p1@example.com' })).body;
    const u2 = (await registerUser({ name: 'Riya', email: 'r1@example.com' })).body;
    const outsider = (await registerUser({ name: 'Outsider', email: 'out@example.com' })).body;

    const grpRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ name: 'Roommates', memberIds: [u2.user.id] });
    const groupId = grpRes.body.group.id;

    // Non-member cannot generate invite for this group
    const forbiddenInv = await request(app)
      .post('/invitations')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ groupId });
    assert.equal(forbiddenInv.status, 403);

    // Member generates open shareable invite
    const invRes = await request(app)
      .post('/invitations')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ groupId });
    assert.equal(invRes.status, 201);

    // Rahul registers with inviteToken -> automatically added to existing group (3 members)
    const rahulRes = await registerUser({
      name: 'Rahul',
      email: 'rahul@example.com',
      inviteToken: invRes.body.token,
    });
    assert.equal(rahulRes.status, 201);
    assert.equal(rahulRes.body.acceptedGroup.id, groupId);
    assert.equal(rahulRes.body.acceptedGroup.members.length, 3);

    // Expired invitation check
    const expInvRes = await request(app)
      .post('/invitations')
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ groupId });
    await GroupInvitation.findByIdAndUpdate(expInvRes.body.invitation.id, {
      $set: { expiresAt: new Date(Date.now() - 60000) },
    });

    const expPreview = await request(app).get(`/invitations/${expInvRes.body.token}`);
    assert.equal(expPreview.status, 200);
    assert.equal(expPreview.body.invitation.status, 'EXPIRED');

    const expAccept = await request(app)
      .post(`/invitations/${expInvRes.body.token}/accept`)
      .set('Authorization', `Bearer ${outsider.token}`);
    assert.equal(expAccept.status, 410);
  });

  it('rejects unauthenticated acceptance (401) and lets an existing registered account log in and accept', async () => {
    const alice = (await registerUser({ name: 'Alice', email: 'alice@example.com' })).body;
    const bobReg = (await registerUser({ name: 'Bob', email: 'bob@example.com' })).body;

    // Alice invites Bob to a new group "Ski Weekend"
    const invRes = await request(app)
      .post('/invitations')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ groupName: 'Ski Weekend', groupIcon: 'sparkles' });
    assert.equal(invRes.status, 201);

    // Unauthenticated acceptance must be rejected (401)
    const unauthAccept = await request(app).post(`/invitations/${invRes.body.token}/accept`);
    assert.equal(unauthAccept.status, 401);

    // Bob logs in with his existing account and accepts
    const bobLogin = await request(app)
      .post('/auth/login')
      .send({ email: 'bob@example.com', password: 'Password123' });
    assert.equal(bobLogin.status, 200);

    const acceptRes = await request(app)
      .post(`/invitations/${invRes.body.token}/accept`)
      .set('Authorization', `Bearer ${bobLogin.body.token}`);
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.group.name, 'Ski Weekend');
    assert.equal(acceptRes.body.group.icon, 'sparkles');
    assert.equal(acceptRes.body.group.members.length, 2);
  });

  it('enforces creator-only revoke/create, hashes tokens in DB, and prevents duplicate membership', async () => {
    const creator = (await registerUser({ name: 'Creator', email: 'creator@example.com' })).body;
    const member = (await registerUser({ name: 'Member', email: 'member@example.com' })).body;
    const friend = (await registerUser({ name: 'Friend', email: 'friend@example.com' })).body;

    // Create 2-member group [creator, member]
    const grpRes = await request(app)
      .post('/groups')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ name: 'Apartment 4B', memberIds: [member.user.id] });
    assert.equal(grpRes.status, 201);
    const groupId = grpRes.body.group.id;

    // Non-creator existing member cannot generate an invitation (403)
    const memberGen = await request(app)
      .post('/invitations')
      .set('Authorization', `Bearer ${member.token}`)
      .send({ groupId });
    assert.equal(memberGen.status, 403);

    // Creator generates an open invitation
    const invRes = await request(app)
      .post('/invitations')
      .set('Authorization', `Bearer ${creator.token}`)
      .send({ groupId });
    assert.equal(invRes.status, 201);

    // MongoDB stores tokenHash, never the raw token
    const dbInvite = await GroupInvitation.findById(invRes.body.invitation.id).lean();
    assert.ok(dbInvite.tokenHash);
    assert.notEqual(dbInvite.tokenHash, invRes.body.token);

    // Existing group member cannot accept to create duplicate membership (400)
    const dupAccept = await request(app)
      .post(`/invitations/${invRes.body.token}/accept`)
      .set('Authorization', `Bearer ${member.token}`);
    assert.equal(dupAccept.status, 400);

    // Non-creator cannot revoke invitation (403)
    const badRevoke = await request(app)
      .post(`/invitations/${invRes.body.invitation.id}/revoke`)
      .set('Authorization', `Bearer ${member.token}`);
    assert.equal(badRevoke.status, 403);

    // Creator revokes invitation -> status becomes REVOKED
    const revokeRes = await request(app)
      .post(`/invitations/${invRes.body.invitation.id}/revoke`)
      .set('Authorization', `Bearer ${creator.token}`);
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.body.invitation.status, 'REVOKED');

    // Public preview shows REVOKED and friend cannot accept revoked link (410)
    const revPreview = await request(app).get(`/invitations/${invRes.body.token}`);
    assert.equal(revPreview.status, 200);
    assert.equal(revPreview.body.invitation.status, 'REVOKED');

    const revAccept = await request(app)
      .post(`/invitations/${invRes.body.token}/accept`)
      .set('Authorization', `Bearer ${friend.token}`);
    assert.equal(revAccept.status, 410);
  });
});

