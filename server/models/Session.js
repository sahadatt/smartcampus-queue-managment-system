import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    sid: { type: String, required: true, unique: true },
    adminId: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

// MongoDB TTL index: automatically deletes expired sessions
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('Session', sessionSchema);
