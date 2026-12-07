
import { Router } from 'express';
import { body } from 'express-validator';

import {
  getCustomerProfile,
  updateCustomerProfile,
} from '../controllers/customerController.js';

import {
  protect,
  authorize,
} from '../middleware/auth.js';

import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';

const router = Router();

// Protect all customer routes
router.use(protect, authorize(ROLES.CUSTOMER));
// GET CUSTOMER PROFILE
router.get('/profile', getCustomerProfile);

// UPDATE CUSTOMER PROFILE
router.put(
  '/profile',
  [
    body('name')
      .optional()
      .isString()
      .trim()
      .notEmpty(),

    body('phone')
      .optional()
      .isString()
      .trim()
      .isLength({ min: 6, max: 20 }),

    body('dateOfBirth')
      .optional({ nullable: true })
      .isISO8601(),

    body('gender')
      .optional({ nullable: true })
      .isIn(['male', 'female', 'other']),

    body('maritalStatus')
      .optional({ nullable: true })
      .isIn(['single', 'married', 'divorced', 'widowed']),

    body('nationalId')
      .optional({ nullable: true })
      .isString()
      .trim()
      .isLength({ max: 50 }),

    body('monthlyExpenses')
      .optional()
      .isFloat({ min: 0 }),

    body('existingDebts')
      .optional()
      .isFloat({ min: 0 }),

    body('address')
      .optional()
      .isObject(),

    body('address.street')
      .optional({ nullable: true })
      .isString()
      .trim(),

    body('address.city')
      .optional({ nullable: true })
      .isString()
      .trim(),

    body('address.province')
      .optional({ nullable: true })
      .isString()
      .trim(),

    body('address.country')
      .optional({ nullable: true })
      .isString()
      .trim(),

    body('employment')
      .optional()
      .isObject(),

    body('employment.status')
      .optional({ nullable: true })
      .isIn([
        'employed',
        'self_employed',
        'business_owner',
        'unemployed',
        'retired',
      ]),

    body('employment.employer')
      .optional({ nullable: true })
      .isString()
      .trim(),

    body('employment.position')
      .optional({ nullable: true })
      .isString()
      .trim(),

    body('employment.yearsEmployed')
      .optional({ nullable: true })
      .isFloat({ min: 0 }),

    body('employment.monthlyIncome')
      .optional({ nullable: true })
      .isFloat({ min: 0 }),
  ],
  validate,
  updateCustomerProfile
);

export default router;
