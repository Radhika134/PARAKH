/**
 * promoteAdmin.js — Secure Local CLI to promote an existing PARAKH user to ADMIN.
 *
 * Usage:
 *   cd server
 *   node scripts/promoteAdmin.js user@example.com
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const User = require('../models/User');

async function main() {
  const rawEmail = process.argv[2];
  if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail.trim())) {
    console.error('Usage: node scripts/promoteAdmin.js <valid-user-email>');
    process.exit(1);
  }

  const email = rawEmail.trim().toLowerCase();
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/parakh_db';

  try {
    await mongoose.connect(mongoUri);
    const user = await User.findOne({ email, is_anonymous: false }).select('user_id name email role');

    if (!user) {
      console.error(`No registered user found with email: ${email}`);
      process.exitCode = 1;
      return;
    }

    if (user.role === 'ADMIN') {
      console.log(`User ${user.email} (${user.name || 'Unnamed'}) is already an ADMIN.`);
      return;
    }

    user.role = 'ADMIN';
    await user.save();
    console.log(`Promoted ${user.email} (${user.name || 'Unnamed'}) to ADMIN.`);
  } catch (err) {
    console.error('Failed to promote user:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main();
