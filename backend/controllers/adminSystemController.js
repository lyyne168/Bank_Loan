import AuditLog from '../models/AuditLog.js';
import SystemSetting from '../models/SystemSetting.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';
import { parseRange } from '../utils/dates.js';
import { SETTING_RULES, getSetting } from '../services/settingsService.js';
import { logAudit } from '../services/auditService.js';

// GET /api/admin/audit-logs
export const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt', 'action']);
  const filter = {};
  if (req.query.action) filter.action = { $regex: escapeRegex(req.query.action), $options: 'i' };
  if (req.query.actor) filter.actor = req.query.actor;
  if (req.query.actorRole) filter.actorRole = req.query.actorRole;
  if (req.query.entity) filter.entity = req.query.entity;
  const range = parseRange(req.query.from, req.query.to);
  if (range) filter.createdAt = range;
  const [data, total] = await Promise.all([
    AuditLog.find(filter).populate('actor', 'name email role').sort(sort).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/admin/settings
export const getSettings = asyncHandler(async (_req, res) => {
  const data = await Promise.all(
    Object.entries(SETTING_RULES).map(async ([key, rule]) => ({ key, value: await getSetting(key), description: rule.description, min: rule.min, max: rule.max }))
  );
  res.json({ success: true, data });
});

// PUT /api/admin/settings/:key  { value }
export const updateSetting = asyncHandler(async (req, res) => {
  const rule = SETTING_RULES[req.params.key];
  if (!rule) throw new ApiError(404, `Unknown setting. Valid keys: ${Object.keys(SETTING_RULES).join(', ')}`);
  const value = Number(req.body.value);
  if (!Number.isFinite(value) || value < rule.min || value > rule.max) throw new ApiError(422, `Value must be a number between ${rule.min} and ${rule.max}`);

  const before = await getSetting(req.params.key);
  const s = await SystemSetting.findOneAndUpdate({ key: req.params.key }, { $set: { value, description: rule.description, updatedBy: req.user._id } }, { upsert: true, returnDocument: 'after' });
  await logAudit({ req, action: 'SETTING_UPDATED', entity: 'SystemSetting', entityId: s._id, details: { key: req.params.key, from: before, to: value } });
  res.json({ success: true, data: s });
});

// GET /api/admin/notifications
export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['createdAt']);
  const filter = {};
  if (req.query.type) filter.type = req.query.type;
  if (req.query.user) filter.user = req.query.user;
  if (req.query.isRead === 'true') filter.isRead = true;
  if (req.query.isRead === 'false') filter.isRead = false;
  if (req.query.search) {
    const rx = { $regex: escapeRegex(req.query.search), $options: 'i' };
    const matchingUsers = await User.find({ $or: [{ name: rx }, { email: rx }, { phone: rx }] }).select('_id');
    filter.$or = [{ title: rx }, { message: rx }, { user: { $in: matchingUsers.map((u) => u._id) } }];
  }
  const [data, total] = await Promise.all([
    Notification.find(filter).populate('user', 'name email role').sort(sort).skip(skip).limit(limit),
    Notification.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// POST /api/admin/notifications  { audience: all|customer|loan_officer|admin|user, userId, title, message, type }
export const broadcast = asyncHandler(async (req, res) => {
  const { audience, userId, title, message, type = 'info' } = req.body;
  const filter = { isActive: true };
  if (audience === 'user') {
    if (!userId) throw new ApiError(422, 'userId is required when audience is "user"');
    filter._id = userId;
  } else if (audience !== 'all') filter.role = audience;

  const users = await User.find(filter).select('_id');
  if (!users.length) throw new ApiError(404, 'No active users match this audience');
  await Notification.insertMany(users.map((u) => ({ user: u._id, title, message, type })));
  await logAudit({ req, action: 'NOTIFICATION_BROADCAST', details: { audience, recipients: users.length, title } });
  res.status(201).json({ success: true, data: { recipients: users.length } });
});

// DELETE /api/admin/notifications/:id
export const deleteNotification = asyncHandler(async (req, res) => {
  const n = await Notification.findByIdAndDelete(req.params.id);
  if (!n) throw new ApiError(404, 'Notification not found');
  await logAudit({ req, action: 'NOTIFICATION_DELETED', entity: 'Notification', entityId: n._id });
  res.json({ success: true, message: 'Notification deleted' });
});
