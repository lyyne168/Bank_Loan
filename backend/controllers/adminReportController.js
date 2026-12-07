import User from '../models/User.js';
import LoanApplication from '../models/LoanApplication.js';
import LoanAgreement from '../models/LoanAgreement.js';
import LoanRepayment from '../models/LoanRepayment.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { lastMonthKeys, parseRange } from '../utils/dates.js';
import { toCsv } from '../utils/csv.js';
import { round2 } from '../services/loanCalculator.js';
import { logAudit } from '../services/auditService.js';
import { APPLICATION_STATUS as S, LOAN_STATUS as L } from '../constants.js';

const sum = (rows) => round2(rows[0]?.total || 0);
const monthSeries = (keys, rows) => {
  const m = new Map(rows.map((r) => [`${r._id.y}-${String(r._id.m).padStart(2, '0')}`, r]));
  return keys.map((k) => ({ month: k, count: m.get(k)?.count || 0, amount: round2(m.get(k)?.total || 0) }));
};

// GET /api/admin/dashboard
export const dashboard = asyncHandler(async (_req, res) => {
  const keys = lastMonthKeys(6);
  const [y, m] = keys[0].split('-').map(Number);
  const since = new Date(Date.UTC(y, m - 1, 1));

  const [usersByRole, appsByStatus, disbursedAgg, outstandingAgg, collectedAgg, overdueAgg, appsMonthly, disbMonthly, unassigned, activeLoans, recent] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    LoanApplication.aggregate([{ $match: { status: { $ne: S.DRAFT } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    LoanAgreement.aggregate([{ $match: { disbursedAt: { $exists: true } } }, { $group: { _id: null, total: { $sum: '$principal' } } }]),
    LoanAgreement.aggregate([{ $match: { status: L.ACTIVE } }, { $group: { _id: null, total: { $sum: '$outstandingBalance' } } }]),
    LoanRepayment.aggregate([{ $group: { _id: null, total: { $sum: '$amountPaid' } } }]),
    LoanRepayment.aggregate([{ $match: { status: 'OVERDUE' } }, { $group: { _id: null, total: { $sum: { $subtract: [{ $add: ['$amountDue', '$lateFee'] }, '$amountPaid'] } }, count: { $sum: 1 } } }]),
    LoanApplication.aggregate([{ $match: { submittedAt: { $gte: since } } }, { $group: { _id: { y: { $year: '$submittedAt' }, m: { $month: '$submittedAt' } }, count: { $sum: 1 }, total: { $sum: '$requestedAmount' } } }]),
    LoanAgreement.aggregate([{ $match: { disbursedAt: { $gte: since } } }, { $group: { _id: { y: { $year: '$disbursedAt' }, m: { $month: '$disbursedAt' } }, count: { $sum: 1 }, total: { $sum: '$principal' } } }]),
    LoanApplication.countDocuments({ status: S.SUBMITTED, assignedOfficer: { $exists: false } }),
    LoanAgreement.countDocuments({ status: L.ACTIVE }),
    LoanApplication.find({ status: { $ne: S.DRAFT } }).populate('product', 'name').sort('-submittedAt').limit(8).select('applicationNumber status requestedAmount personalInfo.fullName product submittedAt'),
  ]);

  const byStatus = Object.fromEntries(appsByStatus.map((r) => [r._id, r.count]));
  res.json({
    success: true,
    data: {
      users: Object.fromEntries(usersByRole.map((r) => [r._id, r.count])),
      applicationsByStatus: byStatus,
      totalApplications: Object.values(byStatus).reduce((a, b) => a + b, 0),
      pendingApproval: byStatus[S.PENDING_APPROVAL] || 0,
      unassignedApplications: unassigned,
      activeLoans,
      totalDisbursed: sum(disbursedAgg),
      outstandingBalance: sum(outstandingAgg),
      totalCollected: sum(collectedAgg),
      overdue: { installments: overdueAgg[0]?.count || 0, amount: sum(overdueAgg) },
      applicationsTrend: monthSeries(keys, appsMonthly),
      disbursementsTrend: monthSeries(keys, disbMonthly),
      recentApplications: recent,
    },
  });
});

// GET /api/admin/reports/summary?from=&to=
export const summary = asyncHandler(async (req, res) => {
  const range = parseRange(req.query.from, req.query.to);
  const appMatch = { status: { $ne: S.DRAFT }, ...(range && { submittedAt: range }) };

  const [byStatus, byProduct, disbursed, collected, overdue] = await Promise.all([
    LoanApplication.aggregate([{ $match: appMatch }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    LoanApplication.aggregate([{ $match: appMatch }, { $group: { _id: '$product', count: { $sum: 1 }, requested: { $sum: '$requestedAmount' } } }, { $lookup: { from: 'loanproducts', localField: '_id', foreignField: '_id', as: 'p' } }, { $project: { name: { $arrayElemAt: ['$p.name', 0] }, count: 1, requested: 1 } }]),
    LoanAgreement.aggregate([{ $match: { disbursedAt: range || { $exists: true } } }, { $group: { _id: null, total: { $sum: '$principal' }, count: { $sum: 1 } } }]),
    LoanRepayment.aggregate([{ $match: { status: 'PAID', ...(range && { paidAt: range }) } }, { $group: { _id: null, total: { $sum: '$amountPaid' }, count: { $sum: 1 } } }]),
    LoanRepayment.aggregate([{ $match: { status: 'OVERDUE' } }, { $group: { _id: null, count: { $sum: 1 }, total: { $sum: { $subtract: [{ $add: ['$amountDue', '$lateFee'] }, '$amountPaid'] } } } }]),
  ]);

  const c = Object.fromEntries(byStatus.map((r) => [r._id, r.count]));
  const approved = (c[S.APPROVED] || 0) + (c[S.ACTIVE] || 0) + (c[S.COMPLETED] || 0);
  const decided = approved + (c[S.REJECTED] || 0);
  res.json({
    success: true,
    data: {
      range: { from: req.query.from || null, to: req.query.to || null },
      applicationsByStatus: c,
      applicationsByProduct: byProduct,
      approvalRatePercent: decided ? round2((approved / decided) * 100) : null,
      disbursed: { count: disbursed[0]?.count || 0, amount: sum(disbursed) },
      collected: { count: collected[0]?.count || 0, amount: sum(collected) },
      overdue: { installments: overdue[0]?.count || 0, amount: sum(overdue) },
    },
  });
});

const LIMIT = 10000;
const REPORTS = {
  applications: async (range) => {
    const rows = await LoanApplication.find({ status: { $ne: S.DRAFT }, ...(range && { submittedAt: range }) }).populate('product', 'name').populate('assignedOfficer', 'name').sort('-submittedAt').limit(LIMIT);
    return toCsv(
      [
        { label: 'Application No', value: 'applicationNumber' }, { label: 'Customer', value: (r) => r.personalInfo?.fullName },
        { label: 'Product', value: (r) => r.product?.name }, { label: 'Requested', value: 'requestedAmount' }, { label: 'Term (months)', value: 'termMonths' },
        { label: 'Status', value: 'status' }, { label: 'Officer', value: (r) => r.assignedOfficer?.name }, { label: 'Submitted', value: 'submittedAt' },
        { label: 'Decided', value: (r) => r.decision?.decidedAt }, { label: 'Rejection reason', value: (r) => r.decision?.rejectionReason },
      ],
      rows
    );
  },
  loans: async (range) => {
    const rows = await LoanAgreement.find(range ? { createdAt: range } : {}).populate('customer', 'name').populate('product', 'name').sort('-createdAt').limit(LIMIT);
    return toCsv(
      [
        { label: 'Loan No', value: 'loanNumber' }, { label: 'Customer', value: (r) => r.customer?.name }, { label: 'Product', value: (r) => r.product?.name },
        { label: 'Principal', value: 'principal' }, { label: 'Rate %', value: 'interestRate' }, { label: 'Term', value: 'termMonths' },
        { label: 'Installment', value: 'monthlyInstallment' }, { label: 'Total payable', value: 'totalPayable' }, { label: 'Outstanding', value: 'outstandingBalance' },
        { label: 'Status', value: 'status' }, { label: 'Disbursed', value: 'disbursedAt' },
      ],
      rows
    );
  },
  repayments: async (range) => {
    const rows = await LoanRepayment.find(range ? { dueDate: range } : {}).populate({ path: 'agreement', select: 'loanNumber' }).populate('customer', 'name').sort('dueDate').limit(LIMIT);
    return toCsv(
      [
        { label: 'Loan No', value: (r) => r.agreement?.loanNumber }, { label: 'Customer', value: (r) => r.customer?.name }, { label: 'Installment', value: 'installmentNumber' },
        { label: 'Due date', value: 'dueDate' }, { label: 'Amount due', value: 'amountDue' }, { label: 'Late fee', value: 'lateFee' }, { label: 'Paid', value: 'amountPaid' },
        { label: 'Status', value: 'status' }, { label: 'Paid at', value: 'paidAt' }, { label: 'Receipt', value: 'receiptNumber' },
      ],
      rows
    );
  },
};

// GET /api/admin/reports/export?type=applications|loans|repayments&from=&to=
export const exportReport = asyncHandler(async (req, res) => {
  const build = REPORTS[req.query.type];
  if (!build) throw new ApiError(422, `type must be one of: ${Object.keys(REPORTS).join(', ')}`);
  const csv = await build(parseRange(req.query.from, req.query.to));
  await logAudit({ req, action: 'REPORT_EXPORTED', details: { type: req.query.type } });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.query.type}-report-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});
