import mongoose from 'mongoose';
import { LOAN_STATUS } from '../constants.js';

const loanAgreementSchema = new mongoose.Schema(
  {
    loanNumber: { type: String, unique: true, required: true },
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'LoanApplication', required: true, unique: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'LoanProduct', required: true },

    principal: { type: Number, required: true, min: 1 },
    interestRate: { type: Number, required: true, min: 0 }, // annual %
    termMonths: { type: Number, required: true, min: 1 },
    processingFee: { type: Number, default: 0 },
    monthlyInstallment: { type: Number, required: true },
    totalInterest: { type: Number, required: true },
    totalPayable: { type: Number, required: true },
    outstandingBalance: { type: Number, required: true },

    status: { type: String, enum: Object.values(LOAN_STATUS), default: LOAN_STATUS.PENDING_ACCEPTANCE, index: true },
    acceptedAt: Date,
    declinedAt: Date,
    declineReason: String,

    disbursedAt: Date,
    disbursedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    disbursementMethod: { type: String, enum: ['bank_transfer', 'cash', 'cheque'] },
    disbursementReference: String,
    firstPaymentDate: Date,
    completedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model('LoanAgreement', loanAgreementSchema);
