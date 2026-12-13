import LoanAgreement from '../models/LoanAgreement.js';
import LoanRepayment from '../models/LoanRepayment.js';
import LoanApplication from '../models/LoanApplication.js';
import User from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';
import { parseRange } from '../utils/dates.js';
import { disburseAgreement } from '../services/agreementService.js';
import { changeStatus } from '../services/applicationService.js';
import { payInstallment, markOverdue } from '../services/repaymentService.js';
import { logAudit } from '../services/auditService.js';
import { notify } from '../services/notificationService.js';
import { APPLICATION_STATUS as S } from '../constants.js';

// GET /api/admin/agreements
export const listAgreements = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'outstandingBalance', 'principal', 'disbursedAt', 'status']);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.customer) filter.customer = req.query.customer;
  if (req.query.search) filter.loanNumber = { $regex: escapeRegex(req.query.search), $options: 'i' };
  const [data, total] = await Promise.all([
    LoanAgreement.find(filter).populate('customer', 'name email phone').populate('product', 'name code').sort(sort).skip(skip).limit(limit),
    LoanAgreement.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/admin/agreements/:id
export const getAgreement = asyncHandler(async (req, res) => {
  const a = await LoanAgreement.findById(req.params.id).populate('customer', 'name email phone').populate('product', 'name code').populate('application', 'applicationNumber assignedOfficer').populate('disbursedBy', 'name');
  if (!a) throw new ApiError(404, 'Loan not found');
  const repayments = await LoanRepayment.find({ agreement: a._id }).sort('installmentNumber');
  res.json({ success: true, data: { ...a.toObject(), repayments } });
});

// POST /api/admin/agreements/:id/disburse  { method, reference, firstPaymentDate }
export const disburse = asyncHandler(async (req, res) => {
  const { method, reference, firstPaymentDate } = req.body;
  const agreement = await LoanAgreement.findById(req.params.id);
  if (!agreement) throw new ApiError(404, 'Loan not found');

  const app = await LoanApplication.findById(agreement.application);
  if (!app || app.status !== S.APPROVED) throw new ApiError(409, 'The application must be APPROVED before disbursement');

  await disburseAgreement({ agreement, method, reference, firstPaymentDate, by: req.user._id });
  changeStatus(app, S.ACTIVE, req.user._id, `Disbursed (${method})`);
  await app.save();

  await logAudit({ req, action: 'LOAN_DISBURSED', entity: 'LoanAgreement', entityId: agreement._id, details: { loanNumber: agreement.loanNumber, amount: agreement.principal, method } });
  await notify(agreement.customer, { title: 'Loan disbursed', message: `Loan ${agreement.loanNumber} (${agreement.principal}) has been disbursed. Your first payment is due ${agreement.firstPaymentDate.toISOString().slice(0, 10)}.`, type: 'success', link: `/customer/loans/${agreement._id}` });
  if (app.assignedOfficer) await notify(app.assignedOfficer, { title: 'Loan disbursed', message: `Loan ${agreement.loanNumber} is now active.`, type: 'success' });
  res.json({ success: true, data: agreement });
});

// GET /api/admin/repayments?status=OVERDUE&agreement=<id>&from&to
export const listRepayments = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['dueDate', 'paidAt', 'amountDue', 'status', 'createdAt'], 'dueDate');
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.agreement) filter.agreement = req.query.agreement;
  if (req.query.search) {
    const rx = { $regex: escapeRegex(req.query.search), $options: 'i' };
    const [agreements, customers] = await Promise.all([
      LoanAgreement.find({ loanNumber: rx }).select('_id'),
      User.find({ $or: [{ name: rx }, { phone: rx }] }).select('_id'),
    ]);
    filter.$or = [
      { agreement: { $in: agreements.map((a) => a._id) } },
      { customer: { $in: customers.map((u) => u._id) } },
    ];
  }
  const range = parseRange(req.query.from, req.query.to);
  if (range) filter.dueDate = range;
  const [data, total] = await Promise.all([
    LoanRepayment.find(filter).populate({ path: 'agreement', select: 'loanNumber status' }).populate('customer', 'name phone').sort(sort).skip(skip).limit(limit),
    LoanRepayment.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// POST /api/admin/repayments/:id/pay  (payment received at the counter / by transfer)
export const recordPayment = asyncHandler(async (req, res) => {
  const { method, transactionRef } = req.body;
  const repayment = await LoanRepayment.findById(req.params.id);
  if (!repayment) throw new ApiError(404, 'Installment not found');
  const agreement = await LoanAgreement.findById(repayment.agreement);
  const result = await payInstallment({ agreement, repayment, method, transactionRef, recordedBy: req.user._id });
  await logAudit({ req, action: 'PAYMENT_RECORDED', entity: 'LoanRepayment', entityId: repayment._id, details: { loan: agreement.loanNumber, amount: result.amountPaid } });
  res.json({ success: true, data: { repayment: result.repayment, outstandingBalance: result.agreement.outstandingBalance, loanStatus: result.agreement.status, completed: result.completed } });
});

// POST /api/admin/maintenance/mark-overdue
export const runOverdue = asyncHandler(async (req, res) => {
  const result = await markOverdue();
  await logAudit({ req, action: 'OVERDUE_JOB_RUN', details: result });
  res.json({ success: true, data: result });
});
