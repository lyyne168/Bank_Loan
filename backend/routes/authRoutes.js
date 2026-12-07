import { Router } from 'express';
import { body } from 'express-validator';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { generateToken } from '../utils/generateToken.js';
const router = Router();
router.post('/register', [body('name').isString().trim().notEmpty().isLength({ max: 100 }), body('email').isEmail().normalizeEmail(), body('password').isString().isLength({ min: 8 }), body('phone').optional().isString().trim()], validate, asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  if (await User.exists({ email })) throw new ApiError(409, 'An account with this email already exists');
  const user = await User.create({ name, email, password, phone, role: 'customer' });
  res.status(201).json({ success: true, data: { user, token: generateToken(user._id) } });
}));
router.post('/login', [body('email').isEmail().normalizeEmail(), body('password').isString().notEmpty()], validate, asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+password');
  if (!user || !(await user.comparePassword(req.body.password))) throw new ApiError(401, 'Invalid email or password');
  if (!user.isActive) throw new ApiError(403, 'Your account has been deactivated');
  user.lastLoginAt = new Date(); await user.save();
  res.json({ success: true, data: { user, token: generateToken(user._id) } });
}));
export default router;
