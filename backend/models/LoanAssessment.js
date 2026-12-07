import mongoose from 'mongoose';
import { RECOMMENDATION } from '../constants.js';

const loanAssessmentSchema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'LoanApplication', required: true, index: true },
    officer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    employmentVerified: { type: Boolean, default: false },
    verifiedMonthlyIncome: { type: Number, min: 0, required: true },
    monthlyExpenses: { type: Number, min: 0, default: 0 },
    existingDebts: { type: Number, min: 0, default: 0 },
    creditScore: { type: Number, min: 0, max: 1000 },
    proposedInstallment: { type: Number, min: 0 },
    debtToIncomeRatio: { type: Number, min: 0 }, // percent, computed in service
    repaymentCapacity: { type: String, enum: ['strong', 'adequate', 'weak'] },
    riskLevel: { type: String, enum: ['low', 'medium', 'high'], required: true },
    recommendation: { type: String, enum: RECOMMENDATION, required: true },
    comments: { type: String, required: true, maxlength: 2000 },
    version: { type: Number, default: 1 },
    submittedToAdmin: { type: Boolean, default: false },
    submittedAt: Date,
  },
  { timestamps: true }
);

loanAssessmentSchema.index({ application: 1, version: -1 });

export default mongoose.model('LoanAssessment', loanAssessmentSchema);
