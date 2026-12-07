import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.js';
import { ROLES } from '../constants.js';
import { listLoans, getLoan, acceptAgreement, declineAgreement, payRepayment, paymentHistory, receipt } from '../controllers/loanController.js';
const router = Router(); router.use(protect, authorize(ROLES.CUSTOMER));
router.get('/', listLoans); router.get('/:id', getLoan); router.post('/:id/accept', acceptAgreement); router.post('/:id/decline', declineAgreement);
router.post('/:id/repayments/:rid/pay', payRepayment); router.get('/:id/payments', paymentHistory); router.get('/:id/repayments/:rid/receipt', receipt);
export default router;
