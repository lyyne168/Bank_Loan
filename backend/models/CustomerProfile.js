import mongoose from 'mongoose';

const customerProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    dateOfBirth: Date,
    gender: { type: String, enum: ['male', 'female', 'other'] },
    maritalStatus: { type: String, enum: ['single', 'married', 'divorced', 'widowed'] },
    nationalId: { type: String, trim: true, index: true },
    address: {
      street: String,
      city: String,
      province: String,
      country: { type: String, default: 'Cambodia' },
    },
    employment: {
      status: { type: String, enum: ['employed', 'self_employed', 'business_owner', 'unemployed', 'retired'] },
      employer: String,
      position: String,
      yearsEmployed: { type: Number, min: 0 },
      monthlyIncome: { type: Number, min: 0 },
    },
    monthlyExpenses: { type: Number, min: 0, default: 0 },
    existingDebts: { type: Number, min: 0, default: 0 },
    creditScore: { type: Number, min: 0, max: 1000 },
    isComplete: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('CustomerProfile', customerProfileSchema);
