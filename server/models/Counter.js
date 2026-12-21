import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    number: { type: String, default: 'Counter 02' },
    name: { type: String, default: 'Tuition & Exam Fees' },
    collegeName: { type: String, default: "St. Xavier's Institute of Technology" },
    department: { type: String, default: 'Accounts & Student Finance' },
    location: { type: String, default: 'Admin Block, Ground Floor, Wing B' },
    hours: { type: String, default: 'Mon–Sat • 09:30 AM – 04:30 PM' },
    status: { type: String, enum: ['active', 'paused', 'closed'], default: 'active' },
    pauseReason: { type: String, default: '' },
    nextNum: { type: Number, default: 13 },
    avgWaitSeconds: { type: Number, default: 240 },
    servingStartedAt: { type: Number, default: () => Date.now() },
    pausedElapsedMs: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export default mongoose.model('Counter', counterSchema);
