import crypto from 'crypto';
import User from '../models/User.js';
import CustomerProfile from '../models/CustomerProfile.js';
import LoanOfficerProfile from '../models/LoanOfficerProfile.js';
import LoanApplication from '../models/LoanApplication.js';
import LoanAgreement from '../models/LoanAgreement.js';
import Notification from '../models/Notification.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';
import { logAudit } from '../services/auditService.js';
import { notify } from '../services/notificationService.js';
import { APPLICATION_STATUS as S, ROLES } from '../constants.js';

const OPEN = [S.UNDER_REVIEW, S.ADDITIONAL_DOCUMENTS_REQUIRED, S.PENDING_APPROVAL, S.RETURNED_TO_OFFICER];

const newEmployeeId = async () => {
  for (let i = 0; i < 5; i++) {
    const id = `EMP-${crypto.randomInt(0, 10000).toString().padStart(4, '0')}`;
    if (!(await LoanOfficerProfile.exists({ employeeId: id }))) return id;
  }
  throw new ApiError(500, 'Could not generate an employee id');
};

const loadUser = async (id) => {
  const u = await User.findById(id);
  if (!u) throw new ApiError(404, 'User not found');
  return u;
};

// GET /api/admin/users
export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'name', 'email', 'lastLoginAt', 'role']);
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.active === 'true') filter.isActive = true;
  if (req.query.active === 'false') filter.isActive = false;
  if (req.query.search) {
    const rx = { $regex: escapeRegex(req.query.search), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const [data, total] = await Promise.all([User.find(filter).sort(sort).skip(skip).limit(limit), User.countDocuments(filter)]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/admin/users/:id
export const getUser = asyncHandler(async (req, res) => {
  const user = await loadUser(req.params.id);
  let profile = null;
  let stats = {};
  if (user.role === ROLES.CUSTOMER) {
    profile = await CustomerProfile.findOne({ user: user._id });
    stats = { applications: await LoanApplication.countDocuments({ customer: user._id }), loans: await LoanAgreement.countDocuments({ customer: user._id }) };
  } else if (user.role === ROLES.LOAN_OFFICER) {
    profile = await LoanOfficerProfile.findOne({ user: user._id });
    stats = { assignedApplications: await LoanApplication.countDocuments({ assignedOfficer: user._id }), openApplications: await LoanApplication.countDocuments({ assignedOfficer: user._id, status: { $in: OPEN } }) };
  }
  res.json({ success: true, data: { user, profile, stats } });
});

// POST /api/admin/users
export const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role, department, branch, employeeId, maxActiveApplications } = req.body;
  if (await User.exists({ email: email.toLowerCase() })) throw new ApiError(409, 'An account with this email already exists');

  const user = await User.create({ name, email, password, phone, role });
  let profile = null;
  try {
    if (role === ROLES.CUSTOMER) profile = await CustomerProfile.create({ user: user._id });
    if (role === ROLES.LOAN_OFFICER) {
      profile = await LoanOfficerProfile.create({ user: user._id, employeeId: employeeId || (await newEmployeeId()), department, branch, maxActiveApplications });
    }
  } catch (err) {
    await user.deleteOne(); // no account without its profile
    throw err;
  }
  await logAudit({ req, action: 'USER_CREATED', entity: 'User', entityId: user._id, details: { role, email: user.email } });
  res.status(201).json({ success: true, data: { user, profile } });
});

// PUT /api/admin/users/:id   (role cannot be changed here)
export const updateUser = asyncHandler(async (req, res) => {
  const b = req.body;
  const user = await loadUser(req.params.id);
  if (b.role !== undefined && b.role !== user.role) throw new ApiError(422, 'A user role cannot be changed. Create a new account instead.');

  if (b.email !== undefined && b.email.toLowerCase() !== user.email) {
    if (await User.exists({ email: b.email.toLowerCase(), _id: { $ne: user._id } })) throw new ApiError(409, 'This email is already used');
    user.email = b.email;
  }
  if (b.name !== undefined) user.name = b.name;
  if (b.phone !== undefined) user.phone = b.phone;
  await user.save();

  let profile = null;
  if (user.role === ROLES.LOAN_OFFICER) {
    profile = await LoanOfficerProfile.findOne({ user: user._id });
    for (const k of ['department', 'branch', 'maxActiveApplications']) if (b[k] !== undefined && profile) profile.set(k, b[k]);
    if (profile) await profile.save();
  }
  await logAudit({ req, action: 'USER_UPDATED', entity: 'User', entityId: user._id });
  res.json({ success: true, data: { user, profile } });
});

// PATCH /api/admin/users/:id/status  { isActive }
export const setStatus = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  const user = await loadUser(req.params.id);
  if (String(user._id) === String(req.user._id)) throw new ApiError(409, 'You cannot deactivate your own account');
  if (!isActive && user.role === ROLES.ADMIN && (await User.countDocuments({ role: ROLES.ADMIN, isActive: true })) <= 1) {
    throw new ApiError(409, 'At least one active admin is required');
  }
  user.isActive = isActive;
  await user.save({ validateBeforeSave: false });

  let warning;
  if (!isActive && user.role === ROLES.LOAN_OFFICER) {
    const open = await LoanApplication.countDocuments({ assignedOfficer: user._id, status: { $in: OPEN } });
    if (open) warning = `${open} open application(s) are still assigned to this officer. Reassign them.`;
  }
  await logAudit({ req, action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', entity: 'User', entityId: user._id });
  res.json({ success: true, data: user, ...(warning && { warning }) });
});

// POST /api/admin/users/:id/reset-password  { newPassword }
export const resetPassword = asyncHandler(async (req, res) => {
  const user = await loadUser(req.params.id);
  user.password = req.body.newPassword;
  await user.save();
  await logAudit({ req, action: 'PASSWORD_RESET_BY_ADMIN', entity: 'User', entityId: user._id });
  await notify(user._id, { title: 'Password changed', message: 'An administrator reset your password.', type: 'warning' });
  res.json({ success: true, message: 'Password reset' });
});

// DELETE /api/admin/users/:id   (only users with no business records)
export const deleteUser = asyncHandler(async (req, res) => {
  const user = await loadUser(req.params.id);
  if (String(user._id) === String(req.user._id)) throw new ApiError(409, 'You cannot delete your own account');
  if (user.role === ROLES.ADMIN && (await User.countDocuments({ role: ROLES.ADMIN, isActive: true })) <= 1) throw new ApiError(409, 'At least one active admin is required');

  const hasRecords =
    (await LoanApplication.exists({ $or: [{ customer: user._id }, { assignedOfficer: user._id }] })) ||
    (await LoanAgreement.exists({ customer: user._id }));
  if (hasRecords) throw new ApiError(409, 'This user has loan records and cannot be deleted. Deactivate the account instead.');

  await Promise.all([CustomerProfile.deleteOne({ user: user._id }), LoanOfficerProfile.deleteOne({ user: user._id }), Notification.deleteMany({ user: user._id })]);
  await user.deleteOne();
  await logAudit({ req, action: 'USER_DELETED', entity: 'User', entityId: user._id, details: { email: user.email, role: user.role } });
  res.json({ success: true, message: 'User deleted' });
});

// GET /api/admin/officers   (for the "assign to officer" dropdown, with workload)
export const listOfficers = asyncHandler(async (_req, res) => {
  const officers = await User.find({ role: ROLES.LOAN_OFFICER, isActive: true }).sort('name');
  const [profiles, loads] = await Promise.all([
    LoanOfficerProfile.find({ user: { $in: officers.map((o) => o._id) } }),
    LoanApplication.aggregate([{ $match: { assignedOfficer: { $in: officers.map((o) => o._id) }, status: { $in: OPEN } } }, { $group: { _id: '$assignedOfficer', n: { $sum: 1 } } }]),
  ]);
  const p = new Map(profiles.map((x) => [String(x.user), x]));
  const l = new Map(loads.map((x) => [String(x._id), x.n]));
  res.json({ success: true, data: officers.map((o) => ({ _id: o._id, name: o.name, email: o.email, employeeId: p.get(String(o._id))?.employeeId, capacity: p.get(String(o._id))?.maxActiveApplications ?? 30, openApplications: l.get(String(o._id)) || 0 })) });
});
