import LoanProduct from '../models/LoanProduct.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, pageMeta, escapeRegex } from '../utils/pagination.js';

// GET /api/products  (active products only)
export const listProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = getPagination(req.query, ['name', 'interestRate', 'minAmount', 'maxAmount', 'createdAt'], 'name');
  const filter = { isActive: true };
  if (req.query.type) filter.type = req.query.type;
  if (req.query.search) filter.name = { $regex: escapeRegex(req.query.search), $options: 'i' };

  const [data, total] = await Promise.all([
    LoanProduct.find(filter).sort(sort).skip(skip).limit(limit),
    LoanProduct.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
});

// GET /api/products/:id
export const getProduct = asyncHandler(async (req, res) => {
  const product = await LoanProduct.findOne({ _id: req.params.id, isActive: true });
  if (!product) throw new ApiError(404, 'Loan product not found');
  res.json({ success: true, data: product });
});
