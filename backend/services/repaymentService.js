import LoanRepayment from '../models/LoanRepayment.js';
import LoanAgreement from '../models/LoanAgreement.js';
import ApiError from '../utils/ApiError.js';
import { LOAN_STATUS, REPAYMENT_STATUS } from '../constants.js';
import { round2 } from './loanCalculator.js';
const METHODS = ['bank_transfer', 'cash', 'card', 'mobile_wallet'];
export const payInstallment = async ({ agreement, repayment, method, transactionRef, recordedBy }) => {
  if (!agreement || !repayment) throw new ApiError(404, 'Loan or installment not found');
  if (agreement.status !== LOAN_STATUS.ACTIVE) throw new ApiError(409, 'Payments are allowed only for active loans');
  if (repayment.status === REPAYMENT_STATUS.PAID) throw new ApiError(409, 'Installment has already been paid');
  if (!METHODS.includes(method)) throw new ApiError(422, 'Invalid payment method');
  const amountPaid = round2(repayment.amountDue + repayment.lateFee);
  repayment.amountPaid = amountPaid;
  repayment.status = REPAYMENT_STATUS.PAID;
  repayment.paidAt = new Date();
  repayment.paymentMethod = method;
  repayment.transactionRef = transactionRef;
  repayment.recordedBy = recordedBy;
  repayment.receiptNumber = `RC-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  repayment.balanceAfter = Math.max(0, round2(agreement.outstandingBalance - amountPaid));
  await repayment.save();
  agreement.outstandingBalance = repayment.balanceAfter;
  const completed = agreement.outstandingBalance <= 0.01;
  if (completed) { agreement.outstandingBalance = 0; agreement.status = LOAN_STATUS.COMPLETED; agreement.completedAt = new Date(); }
  await agreement.save();
  return { repayment, agreement, amountPaid, completed };
};
export const markOverdue = async () => {
  const now = new Date();
  const result = await LoanRepayment.updateMany({ dueDate: { $lt: now }, status: { $in: [REPAYMENT_STATUS.PENDING, REPAYMENT_STATUS.PARTIAL] } }, { $set: { status: REPAYMENT_STATUS.OVERDUE } });
  return { matched: result.matchedCount ?? result.n, modified: result.modifiedCount ?? result.nModified };
};
