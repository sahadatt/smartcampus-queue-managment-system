import mongoose from 'mongoose';

const deletedHistorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    mobile: { type: String, default: '' },
    enrollment: { type: String, default: '' },
    dept: { type: String, default: '' },
    year: { type: String, default: '' },
    purpose: { type: String, default: '' },
    generatedTime: { type: String, default: '' },
    generatedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: Date.now },
    statusAtDeletion: {
      type: String,
      enum: ['waiting', 'serving', 'completed', 'cancelled', 'unknown'],
      default: 'unknown'
    },
    reason: { type: String, default: 'Deleted by admin' },
    time: { type: String, required: true }
  },
  { timestamps: true }
);

deletedHistorySchema.index({ createdAt: -1, _id: -1 });

export default mongoose.model('DeletedHistory', deletedHistorySchema);
