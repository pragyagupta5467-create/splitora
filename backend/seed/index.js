const { connectDB, disconnectDB } = require('../config/db');
const { seedTestUsers } = require('./seedUsers');

async function runSeed() {
  try {
    await connectDB();
    const users = await seedTestUsers();
    console.log(`Verified ${users.length} seeded assignment accounts in MongoDB:`);
    for (const user of users) {
      console.log(` - ${user.name} (${user.email})`);
    }
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

runSeed();

