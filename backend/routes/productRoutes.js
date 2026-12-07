import { Router } from 'express';
import { param } from 'express-validator';
import { listProducts, getProduct } from '../controllers/productController.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.get('/', listProducts);
router.get('/:id', [param('id').isMongoId().withMessage('Invalid product id')], validate, getProduct);
export default router;
