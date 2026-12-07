import { Router } from 'express';
import { param } from 'express-validator';
import { downloadDocument, deleteDocument } from '../controllers/documentController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../constants.js';

const router = Router();
const docId = [param('docId').isMongoId().withMessage('Invalid document id')];

router.use(protect);
router.get('/:docId/download', docId, validate, downloadDocument); // access is checked per role inside
router.delete('/:docId', authorize(ROLES.CUSTOMER), docId, validate, deleteDocument);
export default router;
