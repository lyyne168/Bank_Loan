import { Router } from 'express';
import { body, param } from 'express-validator';
import {
  createApplication, listApplications, summary, getApplication, updateApplication,
  deleteApplication, submitApplication, resubmitDocuments,
} from '../controllers/applicationController.js';
import { uploadDocument, listDocuments } from '../controllers/documentController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadSingle } from '../middleware/upload.js';
import { ROLES } from '../constants.js';

const router = Router();
router.use(protect, authorize(ROLES.CUSTOMER));

const id = [param('id').isMongoId().withMessage('Invalid application id')];

const fields = (required) => {
  const opt = (c) => (required ? c : c.optional());
  return [
    opt(body('requestedAmount')).isFloat({ gt: 0 }).withMessage('Requested amount must be greater than 0').toFloat(),
    opt(body('termMonths')).isInt({ min: 1 }).withMessage('Term must be at least 1 month').toInt(),
    body('purpose').optional({ checkFalsy: true }).trim().isLength({ max: 500 }).withMessage('Purpose is too long'),
    body('personalInfo').optional().isObject().withMessage('personalInfo must be an object'),
    body('employmentInfo').optional().isObject().withMessage('employmentInfo must be an object'),
    body('employmentInfo.monthlyIncome').optional().isFloat({ min: 0 }).withMessage('Monthly income must be 0 or more').toFloat(),
    body('employmentInfo.monthlyExpenses').optional().isFloat({ min: 0 }).toFloat(),
    body('employmentInfo.existingDebts').optional().isFloat({ min: 0 }).toFloat(),
    body('employmentInfo.yearsEmployed').optional().isFloat({ min: 0 }).toFloat(),
  ];
};

router.get('/summary', summary);
router.get('/', listApplications);
router.post('/', [body('productId').isMongoId().withMessage('A valid productId is required'), ...fields(true)], validate, createApplication);

router.get('/:id', id, validate, getApplication);
router.put('/:id', [...id, ...fields(false)], validate, updateApplication);
router.delete('/:id', id, validate, deleteApplication);
router.post('/:id/submit', id, validate, submitApplication);
router.post('/:id/resubmit-documents', id, validate, resubmitDocuments);

router.get('/:id/documents', id, validate, listDocuments);
router.post('/:id/documents', id, validate, uploadSingle, uploadDocument);

export default router;
