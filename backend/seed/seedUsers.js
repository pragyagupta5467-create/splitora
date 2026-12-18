const bcrypt = require('bcryptjs');
const User = require('../models/User');

const SEEDED_TEST_USERS = [
  {
    name: 'Aarav Sharma',
    email: 'aarav@splitora.app',
    password: 'Password123',
  },
  {
    name: 'Priya Patel',
    email: 'priya@splitora.app',
    password: 'Password123',
  },
  {
    name: 'Rohan Mehta',
    email: 'rohan@splitora.app',
    password: 'Password123',
  },
];

/**
 * Idempotently seeds the 3 assignment test accounts in MongoDB without modifying
 * or removing any existing user accounts.
 */
async function seedTestUsers() {
  const results = [];

  for (const account of SEEDED_TEST_USERS) {
    const existing = await User.findOne({ email: account.email });
    if (existing) {
      results.push({
        id: existing._id.toString(),
        name: existing.name,
        email: existing.email,
      });
      continue;
    }

    const hashedPassword = await bcrypt.hash(account.password, 10);
    const created = await User.create({
      name: account.name,
      email: account.email,
      password: hashedPassword,
    });

    results.push({
      id: created._id.toString(),
      name: created.name,
      email: created.email,
    });
  }

  return results;
}

module.exports = {
  SEEDED_TEST_USERS,
  seedTestUsers,
};

