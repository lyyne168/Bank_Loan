import { Router } from 'express';
import { param } from 'express-validator';
import { listNotifications, unreadCount, markRead, markAllRead, deleteNotification } from '../controllers/notificationController.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
const id = [param('id').isMongoId().withMessage('Invalid notification id')];

router.use(protect); // every role has its own notifications
router.get('/', listNotifications);
router.get('/unread-count', unreadCount);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', id, validate, markRead);
router.delete('/:id', id, validate, deleteNotification);
export default router;
