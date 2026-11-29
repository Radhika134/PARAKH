const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  user_id: { type: String, required: true, unique: true, index: true },
  name: { type: String, trim: true, default: '' },
  email: { type: String, trim: true, lowercase: true, unique: true, sparse: true, index: true },
  password_hash: { type: String, select: false },
  role: { type: String, enum: ['USER', 'ADMIN'], default: 'USER', index: true },
  created_at: { type: Date, default: Date.now },
  last_active: { type: Date, default: Date.now },
  is_anonymous: { type: Boolean, default: true }
});

module.exports = mongoose.model('User', userSchema);
