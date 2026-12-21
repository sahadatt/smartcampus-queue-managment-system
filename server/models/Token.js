import mongoose from 'mongoose';

const tokenSchema = new mongoose.Schema(
  {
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
    time: { type: String, required: true }
  },
  { timestamps: true }
);

export default mongoose.model('Token', tokenSchema);
