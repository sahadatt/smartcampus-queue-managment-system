import mongoose from 'mongoose';

const adminSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    name: { type: String, default: 'Rajeshwari Deshmukh' },
    email: { type: String, default: 'r.deshmukh@smartcampus.edu' },
    phone: { type: String, default: '+91 98204 51290' },
    department: { type: String, default: 'Accounts & Student Finance' },
    role: { type: String, default: 'Senior Fee Counter Officer' },
    password: { type: String, default: 'SmartCampus@2026' }
  },
  { timestamps: true }
);

export default mongoose.model('Admin', adminSchema);
