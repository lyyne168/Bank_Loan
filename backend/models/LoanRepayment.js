import mongoose from 'mongoose';
import { REPAYMENT_STATUS } from '../constants.js';

const loanRepaymentSchema = new mongoose.Schema(
  {
    agreement: { type: mongoose.Schema.Types.ObjectId, ref: 'LoanAgreement', required: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    installmentNumber: { type: Number, required: true, min: 1 },
    dueDate: { type: Date, required: true, index: true },
    principalDue: { type: Number, required: true },
    interestDue: { type: Number, required: true },
    amountDue: { type: Number, required: true },
    amountPaid: { type: Number, default: 0 },
    lateFee: { type: Number, default: 0 },
    balanceAfter: { type: Number, required: true },
    status: { type: String, enum: Object.values(REPAYMENT_STATUS), default: REPAYMENT_STATUS.PENDING, index: true },
    paidAt: Date,
    paymentMethod: { type: String, enum: ['bank_transfer', 'cash', 'card', 'mobile_wallet'] },
    transactionRef: String,
    receiptNumber: { type: String, sparse: true, unique: true },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

loanRepaymentSchema.index({ agreement: 1, installmentNumber: 1 }, { unique: true });

export default mongoose.model('LoanRepayment', loanRepaymentSchema);
