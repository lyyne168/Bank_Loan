import mongoose from 'mongoose';
import { DOCUMENT_TYPES } from '../constants.js';

const loanProductSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['personal', 'home', 'auto', 'business', 'education', 'agriculture'], required: true, index: true },
    description: { type: String, trim: true },
    minAmount: { type: Number, required: true, min: 1 },
    maxAmount: { type: Number, required: true, min: 1 },
    interestRate: { type: Number, required: true, min: 0, max: 100 }, // annual %
    minTermMonths: { type: Number, required: true, min: 1 },
    maxTermMonths: { type: Number, required: true, min: 1 },
    processingFeePercent: { type: Number, default: 0, min: 0, max: 20 },
    minMonthlyIncome: { type: Number, default: 0, min: 0 },
    minAge: { type: Number, default: 18 },
    requiredDocuments: [{ type: String, enum: DOCUMENT_TYPES }],
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

loanProductSchema.pre('validate', function () {
  if (this.minAmount > this.maxAmount) this.invalidate('minAmount', 'minAmount cannot exceed maxAmount');
  if (this.minTermMonths > this.maxTermMonths) this.invalidate('minTermMonths', 'minTermMonths cannot exceed maxTermMonths');

});

export default mongoose.model('LoanProduct', loanProductSchema);

