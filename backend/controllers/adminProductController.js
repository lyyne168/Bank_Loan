import LoanProduct from '../models/LoanProduct.js';
import LoanApplication from '../models/LoanApplication.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';
import { logAudit } from '../services/auditService.js';

const FIELDS = ['name', 'code', 'type', 'description', 'minAmount', 'maxAmount', 'interestRate', 'minTermMonths', 'maxTermMonths', 'processingFeePercent', 'minMonthlyIncome', 'minAge', 'requiredDocuments', 'isActive'];

export const listProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['name', 'createdAt', 'interestRate', 'maxAmount'], 'name');
  const filter = {};
  if (req.query.type) filter.type = req.query.type;
  if (req.query.active === 'true') filter.isActive = true;
  if (req.query.active === 'false') filter.isActive = false;
  if (req.query.search) filter.name = { $regex: escapeRegex(req.query.search), $options: 'i' };
  const [data, total] = await Promise.all([LoanProduct.find(filter).sort(sort).skip(skip).limit(limit), LoanProduct.countDocuments(filter)]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

export const getProduct = asyncHandler(async (req, res) => {
  const p = await LoanProduct.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Loan product not found');
  res.json({ success: true, data: p });
});

export const createProduct = asyncHandler(async (req, res) => {
  const body = Object.fromEntries(FIELDS.filter((k) => req.body[k] !== undefined).map((k) => [k, req.body[k]]));
  const p = await LoanProduct.create(body);
  await logAudit({ req, action: 'PRODUCT_CREATED', entity: 'LoanProduct', entityId: p._id, details: { code: p.code } });
  res.status(201).json({ success: true, data: p });
});

// Changes apply to new applications only; existing agreements keep their agreed terms
export const updateProduct = asyncHandler(async (req, res) => {
  const p = await LoanProduct.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Loan product not found');
  for (const k of FIELDS) if (req.body[k] !== undefined) p.set(k, req.body[k]);
  await p.save();
  await logAudit({ req, action: 'PRODUCT_UPDATED', entity: 'LoanProduct', entityId: p._id, details: { changed: Object.keys(req.body) } });
  res.json({ success: true, data: p });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const p = await LoanProduct.findById(req.params.id);
  if (!p) throw new ApiError(404, 'Loan product not found');
  if (await LoanApplication.exists({ product: p._id })) throw new ApiError(409, 'This product has applications and cannot be deleted. Set isActive to false instead.');
  await p.deleteOne();
  await logAudit({ req, action: 'PRODUCT_DELETED', entity: 'LoanProduct', entityId: p._id, details: { code: p.code } });
  res.json({ success: true, message: 'Product deleted' });
});
