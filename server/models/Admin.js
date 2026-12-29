import crypto from 'crypto';
import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
  {
    key: { type: String, default: () => crypto.randomUUID(), unique: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    department: { type: String, default: '' },
    role: { type: String, default: 'Counter Administrator' },
    avatar: { type: String, default: '' },
    password: { type: String, required: true },
    resetCodeHash: { type: String, default: '' },
    resetCodeExpiresAt: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export default mongoose.model('Admin', adminSchema);
