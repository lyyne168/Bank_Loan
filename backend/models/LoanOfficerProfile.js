import mongoose from 'mongoose';

const loanOfficerProfileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    employeeId: { type: String, required: true, unique: true, trim: true },
    department: { type: String, default: 'Retail Lending' },
    branch: { type: String, default: 'Head Office' },
    maxActiveApplications: { type: Number, default: 30, min: 1 },
  },
  { timestamps: true }
);

export default mongoose.model('LoanOfficerProfile', loanOfficerProfileSchema);
