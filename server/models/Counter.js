import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    number: { type: String, default: '01' },
    name: { type: String, default: 'Main Counter' },
    collegeName: { type: String, default: 'Enter College Name' },
    department: { type: String, default: '' },
    location: { type: String, default: 'Main Building' },
    hours: { type: String, default: 'Not Configured' },
    openTime: { type: String, default: '' },
    closeTime: { type: String, default: '' },
    status: { type: String, enum: ['active', 'paused', 'closed'], default: 'closed' },
    pauseReason: { type: String, default: '' },
    nextNum: { type: Number, default: 1 },
    avgServiceSeconds: { type: Number, default: 300 },
    autoAdvance: { type: Boolean, default: true },
    autoStart: { type: Boolean, default: true },
    preOpenBooking: { type: Boolean, default: true },
    adminClosed: { type: Boolean, default: false },
    actualStartAt: { type: Number, default: 0 },
    scheduleOffsetMs: { type: Number, default: 0 },
    lastAutoOpenedDate: { type: String, default: '' },
    lastAutoClosedDate: { type: String, default: '' },
    servingStartedAt: { type: Number, default: 0 },
    pausedElapsedMs: { type: Number, default: 0 },
    lastNextActionAt: { type: Number, default: 0 },
    transitionEpoch: { type: Number, default: 0 },
    previewDelaySteps: { type: Number, default: 0 },
    previewTokenId: { type: String, default: '' },
    delayAdjustments: {
      type: [
        {
          id: String,
          deltaSeconds: Number,
          createdAt: Number
        }
      ],
      default: []
    }
  },
  { timestamps: true }
);

export default mongoose.model('Counter', counterSchema);
