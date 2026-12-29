import crypto from 'crypto';
import mongoose from 'mongoose';

const tokenSchema = new mongoose.Schema(
  {
    tokenUid: { type: String, default: () => crypto.randomUUID(), unique: true, immutable: true },
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    enrollment: { type: String, required: true },
    mobile: { type: String, default: '' },
    dept: { type: String, default: 'MCA' },
    year: { type: String, default: 'First Year' },
    purpose: { type: String, required: true },
    status: {
      type: String,
      enum: ['waiting', 'serving', 'completed', 'cancelled'],
      default: 'waiting'
    },
    time: { type: String, required: true },
    generatedAt: { type: Date, default: Date.now },
    servingStartedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    activeDurationMs: { type: Number, default: 0 },
    processingSeconds: { type: Number, default: null }
  },
  { timestamps: true }
);

export default mongoose.model('Token', tokenSchema);
