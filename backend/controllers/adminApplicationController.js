import LoanApplication from '../models/LoanApplication.js';
import LoanDocument from '../models/LoanDocument.js';
import LoanAssessment from '../models/LoanAssessment.js';
import LoanAgreement from '../models/LoanAgreement.js';
import LoanProduct from '../models/LoanProduct.js';
import CustomerProfile from '../models/CustomerProfile.js';
import User from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';
import { parseRange } from '../utils/dates.js';
import { changeStatus, assertWithinProduct } from '../services/applicationService.js';
import { createAgreement } from '../services/agreementService.js';
import { logAudit } from '../services/auditService.js';
import { notify } from '../services/notificationService.js';
import { APPLICATION_STATUS as S, ROLES } from '../constants.js';

const ASSIGNABLE = [S.SUBMITTED, S.UNDER_REVIEW, S.ADDITIONAL_DOCUMENTS_REQUIRED, S.RETURNED_TO_OFFICER];

// GET /api/admin/applications
export const listApplications = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'updatedAt', 'submittedAt', 'requestedAmount', 'status']);
  const filter = { status: { $ne: S.DRAFT } };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.product) filter.product = req.query.product;
  if (req.query.officer === 'unassigned') filter.assignedOfficer = { $exists: false };
  else if (req.query.officer) filter.assignedOfficer = req.query.officer;
  const range = parseRange(req.query.from, req.query.to);
  if (range) filter.submittedAt = range;
  if (req.query.search) {
    const rx = { $regex: escapeRegex(req.query.search), $options: 'i' };
    filter.$or = [{ applicationNumber: rx }, { 'personalInfo.fullName': rx }];
  }
  const [data, total] = await Promise.all([
    LoanApplication.find(filter).populate('product', 'name code').populate('customer', 'name email').populate('assignedOfficer', 'name').sort(sort).skip(skip).limit(limit),
    LoanApplication.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/admin/applications/:id
export const getApplication = asyncHandler(async (req, res) => {
  const app = await LoanApplication.findById(req.params.id).populate('product').populate('customer', 'name email phone').populate('assignedOfficer', 'name email');
  if (!app) throw new ApiError(404, 'Application not found');
  const [documents, assessments, customerProfile, agreement] = await Promise.all([
    LoanDocument.find({ application: app._id }).sort('-createdAt'),
    LoanAssessment.find({ application: app._id }).populate('officer', 'name').sort('-version'),
    CustomerProfile.findOne({ user: app.customer._id }),
    LoanAgreement.findOne({ application: app._id }),
  ]);
  res.json({ success: true, data: { ...app.toObject(), documents, assessments, customerProfile, agreement } });
});

// POST /api/admin/applications/:id/assign  { officerId }
export const assignOfficer = asyncHandler(async (req, res) => {
  const officer = await User.findOne({ _id: req.body.officerId, role: ROLES.LOAN_OFFICER, isActive: true });
  if (!officer) throw new ApiError(404, 'Active loan officer not found');
  const app = await LoanApplication.findById(req.params.id);
  if (!app) throw new ApiError(404, 'Application not found');
  if (!ASSIGNABLE.includes(app.status)) throw new ApiError(409, `An application that is ${app.status} cannot be assigned`);

  const previous = app.assignedOfficer;
  if (previous && String(previous) === String(officer._id)) throw new ApiError(409, 'This officer is already assigned');
  app.assignedOfficer = officer._id;
  if (app.status === S.SUBMITTED) changeStatus(app, S.UNDER_REVIEW, req.user._id, `Assigned to ${officer.name}`);
  else app.statusHistory.push({ status: app.status, changedBy: req.user._id, note: `Reassigned to ${officer.name}` });
  await app.save();

  await logAudit({ req, action: 'APPLICATION_ASSIGNED', entity: 'LoanApplication', entityId: app._id, details: { officer: officer.email } });
  await notify(officer._id, { title: 'Application assigned', message: `Application ${app.applicationNumber} was assigned to you.`, link: `/officer/applications/${app._id}` });
  if (previous) await notify(previous, { title: 'Application reassigned', message: `Application ${app.applicationNumber} was reassigned to another officer.`, type: 'warning' });
  res.json({ success: true, data: app });
});

// POST /api/admin/applications/:id/decision
// { decision: approve|reject|more_info, notes, rejectionReason, message, approvedAmount, approvedInterestRate, approvedTermMonths }
export const decide = asyncHandler(async (req, res) => {
  const b = req.body;
  const app = await LoanApplication.findById(req.params.id);
  if (!app) throw new ApiError(404, 'Application not found');
  if (app.status !== S.PENDING_APPROVAL) throw new ApiError(409, `Only applications that are PENDING_APPROVAL can be decided (this one is ${app.status})`);

  const assessment = await LoanAssessment.findOne({ application: app._id, submittedToAdmin: true }).sort('-version');
  if (!assessment) throw new ApiError(422, 'There is no submitted assessment for this application');

  if (b.decision === 'approve') {
    const product = await LoanProduct.findById(app.product);
    const amount = b.approvedAmount ?? app.requestedAmount;
    const term = b.approvedTermMonths ?? app.termMonths;
    const rate = b.approvedInterestRate ?? product.interestRate;
    if (!Number.isFinite(rate) || rate < 0) throw new ApiError(422, 'Approved interest rate must be a finite non-negative number');
    if (amount > app.requestedAmount) throw new ApiError(422, 'The approved amount cannot exceed the requested amount');
    assertWithinProduct(product, amount, term);

    const agreement = await createAgreement({ application: app, product, terms: { amount, term, rate } });
    try {
      changeStatus(app, S.APPROVED, req.user._id, b.notes || 'Approved');
      app.decision = { decidedBy: req.user._id, decidedAt: new Date(), outcome: 'approved', notes: b.notes, approvedAmount: amount, approvedInterestRate: rate, approvedTermMonths: term };
      await app.save();
    } catch (err) {
      await agreement.deleteOne();
      throw err;
    }
    await logAudit({ req, action: 'APPLICATION_APPROVED', entity: 'LoanApplication', entityId: app._id, details: { amount, term, rate, loanNumber: agreement.loanNumber } });
    await notify(app.customer, { title: 'Loan approved', message: `Application ${app.applicationNumber} was approved. Please review and accept your loan agreement.`, type: 'success', link: `/customer/loans/${agreement._id}` });
    if (app.assignedOfficer) await notify(app.assignedOfficer, { title: 'Application approved', message: `Application ${app.applicationNumber} was approved by the admin.`, type: 'success' });
    return res.json({ success: true, data: { application: app, agreement } });
  }

  if (b.decision === 'reject') {
    changeStatus(app, S.REJECTED, req.user._id, b.rejectionReason);
    app.decision = { decidedBy: req.user._id, decidedAt: new Date(), outcome: 'rejected', rejectionReason: b.rejectionReason, notes: b.notes };
    await app.save();
    await logAudit({ req, action: 'APPLICATION_REJECTED', entity: 'LoanApplication', entityId: app._id, details: { reason: b.rejectionReason } });
    await notify(app.customer, { title: 'Application not approved', message: `Application ${app.applicationNumber} was not approved. Reason: ${b.rejectionReason}`, type: 'error', link: `/customer/applications/${app._id}` });
    if (app.assignedOfficer) await notify(app.assignedOfficer, { title: 'Application rejected', message: `Application ${app.applicationNumber} was rejected. Please follow up with the customer.`, type: 'warning' });
    return res.json({ success: true, data: { application: app } });
  }

  // more_info: send it back to the officer
  changeStatus(app, S.RETURNED_TO_OFFICER, req.user._id, b.message);
  app.adminInfoRequest = { message: b.message, requestedBy: req.user._id, at: new Date() };
  await app.save();
  await logAudit({ req, action: 'MORE_INFO_REQUESTED', entity: 'LoanApplication', entityId: app._id });
  if (app.assignedOfficer) {
    await notify(app.assignedOfficer, { title: 'More information requested', message: `Application ${app.applicationNumber}: ${b.message}`, type: 'warning', link: `/officer/applications/${app._id}` });
  }
  res.json({ success: true, data: { application: app } });
});
