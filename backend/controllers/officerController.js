import LoanApplication from '../models/LoanApplication.js';
import LoanDocument from '../models/LoanDocument.js';
import LoanAssessment from '../models/LoanAssessment.js';
import LoanAgreement from '../models/LoanAgreement.js';
import LoanRepayment from '../models/LoanRepayment.js';
import CustomerProfile from '../models/CustomerProfile.js';
import LoanProduct from '../models/LoanProduct.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';
import { changeStatus } from '../services/applicationService.js';
import { monthlyPayment } from '../services/loanCalculator.js';
import { computeMetrics } from '../services/assessmentService.js';
import { logAudit } from '../services/auditService.js';
import { notify, notifyRole } from '../services/notificationService.js';
import { APPLICATION_STATUS as S, ROLES } from '../constants.js';

const WORKING = [S.UNDER_REVIEW, S.RETURNED_TO_OFFICER];

const loadAssigned = async (req) => {
  const app = await LoanApplication.findOne({ _id: req.params.id, assignedOfficer: req.user._id });
  if (!app) throw new ApiError(404, 'Application not found or not assigned to you');
  return app;
};

// GET /api/officer/dashboard
export const dashboard = asyncHandler(async (req, res) => {
  const mine = { assignedOfficer: req.user._id };
  const [byStatus, recent, apps] = await Promise.all([
    LoanApplication.aggregate([{ $match: mine }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    LoanApplication.find(mine).populate('product', 'name').sort('-updatedAt').limit(5).select('applicationNumber status requestedAmount personalInfo.fullName product updatedAt'),
    LoanApplication.find({ ...mine, status: { $in: [S.ACTIVE, S.COMPLETED] } }).select('_id'),
  ]);
  const counts = Object.fromEntries(byStatus.map((r) => [r._id, r.count]));
  const agreements = await LoanAgreement.find({ application: { $in: apps.map((a) => a._id) } }).select('_id');
  const overdue = await LoanRepayment.countDocuments({ agreement: { $in: agreements.map((a) => a._id) }, status: 'OVERDUE' });

  res.json({
    success: true,
    data: {
      byStatus: counts,
      needsReview: (counts[S.UNDER_REVIEW] || 0) + (counts[S.RETURNED_TO_OFFICER] || 0),
      waitingCustomer: counts[S.ADDITIONAL_DOCUMENTS_REQUIRED] || 0,
      waitingAdmin: counts[S.PENDING_APPROVAL] || 0,
      activeLoans: counts[S.ACTIVE] || 0,
      overdueInstallments: overdue,
      recent,
    },
  });
});

// GET /api/officer/applications
export const listApplications = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'updatedAt', 'submittedAt', 'requestedAmount', 'status']);
  const filter = { assignedOfficer: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.product) filter.product = req.query.product;
  if (req.query.search) {
    const rx = { $regex: escapeRegex(req.query.search), $options: 'i' };
    filter.$or = [{ applicationNumber: rx }, { 'personalInfo.fullName': rx }];
  }
  const [data, total] = await Promise.all([
    LoanApplication.find(filter).populate('product', 'name code').populate('customer', 'name email phone').sort(sort).skip(skip).limit(limit),
    LoanApplication.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/officer/applications/:id
export const getApplication = asyncHandler(async (req, res) => {
  const app = await LoanApplication.findOne({ _id: req.params.id, assignedOfficer: req.user._id }).populate('product').populate('customer', 'name email phone');
  if (!app) throw new ApiError(404, 'Application not found or not assigned to you');
  const [documents, assessments, customerProfile, agreement] = await Promise.all([
    LoanDocument.find({ application: app._id }).sort('-createdAt'),
    LoanAssessment.find({ application: app._id }).sort('-version'),
    CustomerProfile.findOne({ user: app.customer._id }),
    LoanAgreement.findOne({ application: app._id }),
  ]);
  const proposedInstallment = monthlyPayment(app.requestedAmount, app.product.interestRate, app.termMonths);
  res.json({ success: true, data: { ...app.toObject(), documents, assessments, customerProfile, agreement, proposedInstallment } });
});

// PATCH /api/officer/documents/:docId  { status: verified|rejected, remarks }
export const verifyDocument = asyncHandler(async (req, res) => {
  const { status, remarks } = req.body || {};
  if (!['verified', 'rejected'].includes(status)) throw new ApiError(422, 'Document status must be verified or rejected');
  const doc = await LoanDocument.findById(req.params.docId);
  if (!doc) throw new ApiError(404, 'Document not found');
  const app = await LoanApplication.findOne({ _id: doc.application, assignedOfficer: req.user._id });
  if (!app) throw new ApiError(403, 'This document belongs to an application that is not assigned to you');
  if (!WORKING.includes(app.status)) throw new ApiError(409, `Documents cannot be reviewed while the application is ${app.status}`);
  if (status === 'rejected' && !remarks) throw new ApiError(422, 'Please give a reason when rejecting a document');

  doc.status = status;
  doc.remarks = remarks;
  doc.verifiedBy = req.user._id;
  doc.verifiedAt = new Date();
  await doc.save();
  await logAudit({ req, action: `DOCUMENT_${status.toUpperCase()}`, entity: 'LoanDocument', entityId: doc._id, details: { application: app.applicationNumber, type: doc.type } });
  res.json({ success: true, data: doc });
});

// POST /api/officer/applications/:id/request-documents  { message }
export const requestDocuments = asyncHandler(async (req, res) => {
  const { message } = req.body;
  const app = await loadAssigned(req);
  if (app.status === S.RETURNED_TO_OFFICER) changeStatus(app, S.UNDER_REVIEW, req.user._id, 'Officer resumed review');
  changeStatus(app, S.ADDITIONAL_DOCUMENTS_REQUIRED, req.user._id, message);
  app.additionalDocumentsRequest = { message, requestedBy: req.user._id, at: new Date() };
  await app.save();

  await logAudit({ req, action: 'ADDITIONAL_DOCUMENTS_REQUESTED', entity: 'LoanApplication', entityId: app._id });
  await notify(app.customer, {
    title: 'Additional documents required',
    message: `Application ${app.applicationNumber}: ${message}`,
    type: 'warning',
    link: `/customer/applications/${app._id}`,
  });
  res.json({ success: true, data: app });
});

// POST /api/officer/applications/:id/assessment  (creates or updates the current draft)
export const saveAssessment = asyncHandler(async (req, res) => {
  const b = req.body;
  const app = await loadAssigned(req);
  if (!WORKING.includes(app.status)) throw new ApiError(409, `An assessment cannot be written while the application is ${app.status}`);
  const product = await LoanProduct.findById(app.product);

  const proposedInstallment = monthlyPayment(app.requestedAmount, product.interestRate, app.termMonths);
  const metrics = await computeMetrics({ verifiedMonthlyIncome: b.verifiedMonthlyIncome, monthlyExpenses: b.monthlyExpenses, existingDebts: b.existingDebts, proposedInstallment });

  const latest = await LoanAssessment.findOne({ application: app._id }).sort('-version');
  const doc = latest && !latest.submittedToAdmin ? latest : new LoanAssessment({ application: app._id, officer: req.user._id, version: (latest?.version || 0) + 1 });

  doc.set({
    employmentVerified: b.employmentVerified ?? false,
    verifiedMonthlyIncome: b.verifiedMonthlyIncome,
    monthlyExpenses: b.monthlyExpenses ?? 0,
    existingDebts: b.existingDebts ?? 0,
    creditScore: b.creditScore,
    proposedInstallment,
    debtToIncomeRatio: metrics.debtToIncomeRatio,
    repaymentCapacity: metrics.repaymentCapacity,
    riskLevel: b.riskLevel,
    recommendation: b.recommendation,
    comments: b.comments,
  });
  await doc.save();
  await logAudit({ req, action: 'ASSESSMENT_SAVED', entity: 'LoanAssessment', entityId: doc._id, details: { version: doc.version } });
  res.status(201).json({ success: true, data: { assessment: doc, metrics } });
});

// POST /api/officer/applications/:id/assessment/submit
export const submitAssessment = asyncHandler(async (req, res) => {
  const app = await loadAssigned(req);
  if (!WORKING.includes(app.status)) throw new ApiError(409, `Cannot submit while the application is ${app.status}`);

  const assessment = await LoanAssessment.findOne({ application: app._id }).sort('-version');
  if (!assessment || assessment.submittedToAdmin) throw new ApiError(422, 'Please save an assessment before submitting to the admin');

  // Every document the product requires must have been verified
  const product = await LoanProduct.findById(app.product);
  const verified = new Set((await LoanDocument.find({ application: app._id, status: 'verified' })).map((d) => d.type));
  const lacking = (product.requiredDocuments || []).filter((t) => !verified.has(t));
  if (lacking.length) throw new ApiError(422, `Verify these required documents first: ${lacking.join(', ')}`);

  assessment.submittedToAdmin = true;
  assessment.submittedAt = new Date();
  await assessment.save();
  changeStatus(app, S.PENDING_APPROVAL, req.user._id, `Assessment v${assessment.version} submitted (${assessment.recommendation})`);
  await app.save();

  await logAudit({ req, action: 'ASSESSMENT_SUBMITTED', entity: 'LoanApplication', entityId: app._id, details: { recommendation: assessment.recommendation } });
  await notifyRole(ROLES.ADMIN, {
    title: 'Assessment ready for decision',
    message: `Application ${app.applicationNumber} was assessed by ${req.user.name}. Recommendation: ${assessment.recommendation}.`,
    link: `/admin/applications/${app._id}`,
  });
  res.json({ success: true, data: { application: app, assessment } });
});

// GET /api/officer/loans  (loans of applications assigned to me)
export const listLoans = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'outstandingBalance', 'disbursedAt']);
  const appIds = (await LoanApplication.find({ assignedOfficer: req.user._id }).select('_id')).map((a) => a._id);
  const filter = { application: { $in: appIds } };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) filter.loanNumber = { $regex: escapeRegex(req.query.search), $options: 'i' };

  const [data, total] = await Promise.all([
    LoanAgreement.find(filter).populate('customer', 'name phone').populate('product', 'name').sort(sort).skip(skip).limit(limit),
    LoanAgreement.countDocuments(filter),
  ]);
  const overdue = await LoanRepayment.aggregate([
    { $match: { agreement: { $in: data.map((d) => d._id) }, status: 'OVERDUE' } },
    { $group: { _id: '$agreement', n: { $sum: 1 } } },
  ]);
  const od = new Map(overdue.map((o) => [String(o._id), o.n]));
  res.json({ success: true, data: data.map((a) => ({ ...a.toObject(), overdueInstallments: od.get(String(a._id)) || 0 })), meta: pageMeta(total, page, limit) });
});

// GET /api/officer/loans/:id
export const getLoan = asyncHandler(async (req, res) => {
  const agreement = await LoanAgreement.findById(req.params.id).populate('customer', 'name email phone').populate('product', 'name');
  if (!agreement) throw new ApiError(404, 'Loan not found');
  const app = await LoanApplication.findOne({ _id: agreement.application, assignedOfficer: req.user._id }).select('applicationNumber');
  if (!app) throw new ApiError(403, 'This loan is not part of your assigned applications');
  const repayments = await LoanRepayment.find({ agreement: agreement._id }).sort('installmentNumber');
  res.json({ success: true, data: { ...agreement.toObject(), applicationNumber: app.applicationNumber, repayments } });
});
