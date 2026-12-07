import LoanAgreement from '../models/LoanAgreement.js';
import LoanRepayment from '../models/LoanRepayment.js';
import LoanApplication from '../models/LoanApplication.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta } from '../utils/pagination.js';
import { payInstallment } from '../services/repaymentService.js';
import { logAudit } from '../services/auditService.js';
import { notifyRole, notify } from '../services/notificationService.js';
import { LOAN_STATUS, ROLES } from '../constants.js';

const loadOwn = async (req) => {
  const a = await LoanAgreement.findOne({ _id: req.params.id, customer: req.user._id });
  if (!a) throw new ApiError(404, 'Loan not found');
  return a;
};

const progress = async (agreementId) => {
  const rows = await LoanRepayment.find({ agreement: agreementId }).sort('installmentNumber').select('installmentNumber dueDate amountDue lateFee amountPaid status');
  const paid = rows.filter((r) => r.status === 'PAID').length;
  const next = rows.find((r) => r.status !== 'PAID') || null;
  return { totalInstallments: rows.length, paidInstallments: paid, nextInstallment: next, overdueInstallments: rows.filter((r) => r.status === 'OVERDUE').length };
};

// GET /api/loans
export const listLoans = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'outstandingBalance', 'disbursedAt']);
  const filter = { customer: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  const [rows, total] = await Promise.all([
    LoanAgreement.find(filter).populate('product', 'name code').sort(sort).skip(skip).limit(limit),
    LoanAgreement.countDocuments(filter),
  ]);
  const data = await Promise.all(rows.map(async (a) => ({ ...a.toObject(), progress: await progress(a._id) })));
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/loans/:id  (agreement + full repayment schedule)
export const getLoan = asyncHandler(async (req, res) => {
  const a = await LoanAgreement.findOne({ _id: req.params.id, customer: req.user._id }).populate('product', 'name code type').populate('application', 'applicationNumber purpose');
  if (!a) throw new ApiError(404, 'Loan not found');
  const repayments = await LoanRepayment.find({ agreement: a._id }).sort('installmentNumber');
  res.json({ success: true, data: { ...a.toObject(), repayments, progress: await progress(a._id) } });
});

// POST /api/loans/:id/accept
export const acceptAgreement = asyncHandler(async (req, res) => {
  const a = await loadOwn(req);
  if (a.status !== LOAN_STATUS.PENDING_ACCEPTANCE) throw new ApiError(409, `This agreement is ${a.status} and can no longer be accepted`);
  a.status = LOAN_STATUS.ACCEPTED;
  a.acceptedAt = new Date();
  await a.save();

  await logAudit({ req, action: 'AGREEMENT_ACCEPTED', entity: 'LoanAgreement', entityId: a._id });
  await notifyRole(ROLES.ADMIN, { title: 'Agreement accepted', message: `Loan ${a.loanNumber} was accepted and is ready for disbursement.`, type: 'success', link: `/admin/loans/${a._id}` });
  res.json({ success: true, data: a });
});

// POST /api/loans/:id/decline  { reason }
export const declineAgreement = asyncHandler(async (req, res) => {
  const { reason } = req.body || {};
  const a = await loadOwn(req);
  if (a.status !== LOAN_STATUS.PENDING_ACCEPTANCE) throw new ApiError(409, `This agreement is ${a.status} and can no longer be declined`);
  a.status = LOAN_STATUS.DECLINED;
  a.declinedAt = new Date();
  a.declineReason = reason;
  await a.save();

  await logAudit({ req, action: 'AGREEMENT_DECLINED', entity: 'LoanAgreement', entityId: a._id, details: { reason } });
  await notifyRole(ROLES.ADMIN, { title: 'Agreement declined', message: `Loan ${a.loanNumber} was declined by the customer.`, type: 'warning', link: `/admin/loans/${a._id}` });
  const app = await LoanApplication.findById(a.application).select('assignedOfficer');
  if (app?.assignedOfficer) await notify(app.assignedOfficer, { title: 'Agreement declined', message: `Loan ${a.loanNumber} was declined by the customer.`, type: 'warning' });
  res.json({ success: true, data: a });
});

// POST /api/loans/:id/repayments/:rid/pay  { method, transactionRef }
export const payRepayment = asyncHandler(async (req, res) => {
  const { method, transactionRef } = req.body;
  const agreement = await loadOwn(req);
  const repayment = await LoanRepayment.findOne({ _id: req.params.rid, agreement: agreement._id, customer: req.user._id });
  if (!repayment) throw new ApiError(404, 'Installment not found');

  const result = await payInstallment({ agreement, repayment, method, transactionRef, recordedBy: req.user._id });
  await logAudit({ req, action: 'PAYMENT_MADE', entity: 'LoanRepayment', entityId: repayment._id, details: { loan: agreement.loanNumber, amount: result.amountPaid } });
  res.json({ success: true, data: { repayment: result.repayment, outstandingBalance: result.agreement.outstandingBalance, loanStatus: result.agreement.status, completed: result.completed } });
});

// GET /api/loans/:id/payments  (payment history)
export const paymentHistory = asyncHandler(async (req, res) => {
  const a = await loadOwn(req);
  const data = await LoanRepayment.find({ agreement: a._id, status: 'PAID' }).sort('-paidAt');
  res.json({ success: true, data });
});

// GET /api/loans/:id/repayments/:rid/receipt
export const receipt = asyncHandler(async (req, res) => {
  const a = await loadOwn(req);
  const rp = await LoanRepayment.findOne({ _id: req.params.rid, agreement: a._id, status: 'PAID' });
  if (!rp) throw new ApiError(404, 'No paid installment found for this receipt');
  res.json({
    success: true,
    data: {
      receiptNumber: rp.receiptNumber, loanNumber: a.loanNumber, customerName: req.user.name,
      installmentNumber: rp.installmentNumber, principalPortion: rp.principalDue, interestPortion: rp.interestDue,
      lateFee: rp.lateFee, amountPaid: rp.amountPaid, balanceAfter: rp.balanceAfter,
      paidAt: rp.paidAt, paymentMethod: rp.paymentMethod, transactionRef: rp.transactionRef,
    },
  });
});
