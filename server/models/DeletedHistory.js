import mongoose from 'mongoose';

const deletedHistorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    enrollment: { type: String, default: '' },
    purpose: { type: String, default: '' },
    reason: { type: String, default: 'Deleted by admin' },
    time: { type: String, required: true }
  },
  { timestamps: true }
);

export default mongoose.model('DeletedHistory', deletedHistorySchema);
