import LoanApplication from '../models/LoanApplication.js';
import LoanProduct from '../models/LoanProduct.js';
import LoanDocument from '../models/LoanDocument.js';
import CustomerProfile from '../models/CustomerProfile.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';
import { generateApplicationNumber } from '../utils/generateNumber.js';
import { changeStatus, assertWithinProduct, assertSubmittable } from '../services/applicationService.js';
import { pickOfficer } from '../services/assignmentService.js';
import { logAudit } from '../services/auditService.js';
import { notify } from '../services/notificationService.js';
import { removeFile, getUploadDir } from '../middleware/upload.js';
import path from 'path';
import { APPLICATION_STATUS as S } from '../constants.js';

const PERSONAL_KEYS = ['fullName', 'dateOfBirth', 'gender', 'maritalStatus', 'nationalId', 'phone'];
const ADDRESS_KEYS = ['street', 'city', 'province', 'country'];
const EMPLOYMENT_KEYS = ['status', 'employer', 'position', 'yearsEmployed', 'monthlyIncome', 'monthlyExpenses', 'existingDebts'];

const merge = (base = {}, over, keys) => {
  const out = { ...base };
  for (const k of keys) if (over && over[k] !== undefined) out[k] = over[k];
  return out;
};

const snapshotFromProfile = (user, profile) => ({
  personalInfo: {
    fullName: user.name,
    dateOfBirth: profile?.dateOfBirth,
    gender: profile?.gender,
    maritalStatus: profile?.maritalStatus,
    nationalId: profile?.nationalId,
    phone: user.phone,
    address: {
      street: profile?.address?.street, city: profile?.address?.city,
      province: profile?.address?.province, country: profile?.address?.country,
    },
  },
  employmentInfo: {
    status: profile?.employment?.status, employer: profile?.employment?.employer, position: profile?.employment?.position,
    yearsEmployed: profile?.employment?.yearsEmployed, monthlyIncome: profile?.employment?.monthlyIncome,
    monthlyExpenses: profile?.monthlyExpenses, existingDebts: profile?.existingDebts,
  },
});

const applyBody = (base, body) => {
  const personal = merge(base.personalInfo, body.personalInfo, PERSONAL_KEYS);
  personal.address = merge(base.personalInfo?.address, body.personalInfo?.address, ADDRESS_KEYS);
  const employment = merge(base.employmentInfo, body.employmentInfo, EMPLOYMENT_KEYS);
  return { personalInfo: personal, employmentInfo: employment };
};

const loadOwn = async (req) => {
  const app = await LoanApplication.findOne({ _id: req.params.id, customer: req.user._id });
  if (!app) throw new ApiError(404, 'Application not found');
  return app;
};

// POST /api/applications  -> creates a DRAFT
export const createApplication = asyncHandler(async (req, res) => {
  const { productId, requestedAmount, termMonths, purpose } = req.body;
  const product = await LoanProduct.findOne({ _id: productId, isActive: true });
  if (!product) throw new ApiError(404, 'Loan product not found or not available');
  assertWithinProduct(product, requestedAmount, termMonths);

  const profile = await CustomerProfile.findOne({ user: req.user._id });
  const snap = applyBody(snapshotFromProfile(req.user, profile), req.body);

  const app = await LoanApplication.create({
    customer: req.user._id,
    product: product._id,
    requestedAmount,
    termMonths,
    purpose,
    ...snap,
    status: S.DRAFT,
    statusHistory: [{ status: S.DRAFT, changedBy: req.user._id, note: 'Draft created' }],
  });

  await logAudit({ req, action: 'APPLICATION_CREATED', entity: 'LoanApplication', entityId: app._id });
  res.status(201).json({ success: true, data: app });
});

// GET /api/applications
export const listApplications = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'updatedAt', 'requestedAmount', 'status', 'submittedAt']);
  const filter = { customer: req.user._id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) filter.applicationNumber = { $regex: escapeRegex(req.query.search), $options: 'i' };

  const [data, total] = await Promise.all([
    LoanApplication.find(filter).populate('product', 'name code type interestRate').sort(sort).skip(skip).limit(limit),
    LoanApplication.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/applications/summary  (counts per status, for dashboard cards)
export const summary = asyncHandler(async (req, res) => {
  const rows = await LoanApplication.aggregate([
    { $match: { customer: req.user._id } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  res.json({ success: true, data: { total: rows.reduce((a, r) => a + r.count, 0), byStatus } });
});

// GET /api/applications/:id
export const getApplication = asyncHandler(async (req, res) => {
  const app = await LoanApplication.findOne({ _id: req.params.id, customer: req.user._id })
    .populate('product')
    .populate('assignedOfficer', 'name email');
  if (!app) throw new ApiError(404, 'Application not found');
  const documents = await LoanDocument.find({ application: app._id }).sort('-createdAt');
  res.json({ success: true, data: { ...app.toObject(), documents } });
});

// PUT /api/applications/:id  (DRAFT only)
export const updateApplication = asyncHandler(async (req, res) => {
  const app = await loadOwn(req);
  if (app.status !== S.DRAFT) throw new ApiError(409, 'Only draft applications can be edited');

  const product = await LoanProduct.findById(app.product);
  const amount = req.body.requestedAmount ?? app.requestedAmount;
  const term = req.body.termMonths ?? app.termMonths;
  assertWithinProduct(product, amount, term);

  app.requestedAmount = amount;
  app.termMonths = term;
  if (req.body.purpose !== undefined) app.purpose = req.body.purpose;
  const snap = applyBody({ personalInfo: app.personalInfo?.toObject?.() ?? {}, employmentInfo: app.employmentInfo?.toObject?.() ?? {} }, req.body);
  app.personalInfo = snap.personalInfo;
  app.employmentInfo = snap.employmentInfo;
  await app.save();

  await logAudit({ req, action: 'APPLICATION_UPDATED', entity: 'LoanApplication', entityId: app._id });
  res.json({ success: true, data: app });
});

// DELETE /api/applications/:id  (DRAFT only)
export const deleteApplication = asyncHandler(async (req, res) => {
  const app = await loadOwn(req);
  if (app.status !== S.DRAFT) throw new ApiError(409, 'Only draft applications can be deleted');

  const docs = await LoanDocument.find({ application: app._id });
  docs.forEach((d) => removeFile(path.join(getUploadDir(), d.storedName)));
  await LoanDocument.deleteMany({ application: app._id });
  await app.deleteOne();

  await logAudit({ req, action: 'APPLICATION_DELETED', entity: 'LoanApplication', entityId: app._id });
  res.json({ success: true, message: 'Draft deleted' });
});

// POST /api/applications/:id/submit
export const submitApplication = asyncHandler(async (req, res) => {
  const app = await loadOwn(req);
  if (app.status !== S.DRAFT) throw new ApiError(409, 'This application has already been submitted');

  const product = await LoanProduct.findById(app.product);
  if (!product?.isActive) throw new ApiError(409, 'This loan product is no longer available');
  assertWithinProduct(product, app.requestedAmount, app.termMonths);

  const docs = await LoanDocument.find({ application: app._id });
  assertSubmittable(app, product, new Set(docs.map((d) => d.type)));

  app.applicationNumber = await generateApplicationNumber();
  app.submittedAt = new Date();
  changeStatus(app, S.SUBMITTED, req.user._id, 'Submitted by customer');

  // Step 6 of the workflow: the system assigns a Loan Officer automatically
  const officerId = await pickOfficer();
  if (officerId) {
    app.assignedOfficer = officerId;
    changeStatus(app, S.UNDER_REVIEW, req.user._id, 'Auto-assigned to a loan officer');
  }
  await app.save();

  await logAudit({ req, action: 'APPLICATION_SUBMITTED', entity: 'LoanApplication', entityId: app._id, details: { applicationNumber: app.applicationNumber, assignedOfficer: officerId } });
  await notify(req.user._id, {
    title: 'Application submitted',
    message: `Your application ${app.applicationNumber} was received${officerId ? ' and is now under review.' : '. It will be assigned to an officer soon.'}`,
    type: 'success',
    link: `/customer/applications/${app._id}`,
  });
  if (officerId) {
    await notify(officerId, {
      title: 'New application assigned',
      message: `Application ${app.applicationNumber} was assigned to you.`,
      link: `/officer/applications/${app._id}`,
    });
  }
  res.json({ success: true, data: app });
});

// POST /api/applications/:id/resubmit-documents  (after the officer asked for more documents)
export const resubmitDocuments = asyncHandler(async (req, res) => {
  const app = await loadOwn(req);
  if (app.status !== S.ADDITIONAL_DOCUMENTS_REQUIRED) throw new ApiError(409, 'No additional documents were requested for this application');

  const since = app.additionalDocumentsRequest?.at || app.updatedAt;
  const fresh = await LoanDocument.countDocuments({ application: app._id, createdAt: { $gt: since } });
  if (!fresh) throw new ApiError(422, 'Please upload the requested documents first');

  changeStatus(app, S.UNDER_REVIEW, req.user._id, 'Customer uploaded additional documents');
  await app.save();

  await logAudit({ req, action: 'DOCUMENTS_RESUBMITTED', entity: 'LoanApplication', entityId: app._id });
  if (app.assignedOfficer) {
    await notify(app.assignedOfficer, {
      title: 'Documents received',
      message: `The customer uploaded additional documents for ${app.applicationNumber}.`,
      link: `/officer/applications/${app._id}`,
    });
  }
  res.json({ success: true, data: app });
});
