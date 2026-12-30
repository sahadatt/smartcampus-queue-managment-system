import mongoose from 'mongoose';

const queueTransitionSchema = new mongoose.Schema(
  {
    action: { type: String, enum: ['next_manual', 'next_auto', 'prev_manual'], required: true },
    previousServingTokenId: { type: String, default: '' },
    newServingTokenId: { type: String, default: '' },
    previousTokenStatus: { type: String, default: '' },
    newTokenStatus: { type: String, default: '' },
    queueOrder: { type: [String], default: [] },
    calledAt: { type: Number, default: 0 },
    actionAt: { type: Number, default: 0 },
    completedAt: { type: Number, default: 0 },
    previousTimingState: { type: mongoose.Schema.Types.Mixed, default: {} },
    restoredTimingState: { type: mongoose.Schema.Types.Mixed, default: {} },
    remainingServiceMs: { type: Number, default: 0 },
    completionReversed: { type: Boolean, default: false }
  },
  { timestamps: true }
);

queueTransitionSchema.index({ createdAt: -1 });

export default mongoose.model('QueueTransition', queueTransitionSchema);
