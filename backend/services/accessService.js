import { ROLES } from '../constants.js';

// Who may see an application (used by customer, officer and admin routes)
export const canAccessApplication = (user, app) => {
  if (user.role === ROLES.ADMIN) return true;
  if (user.role === ROLES.CUSTOMER) return String(app.customer?._id || app.customer) === String(user._id);
  if (user.role === ROLES.LOAN_OFFICER) return String(app.assignedOfficer?._id || app.assignedOfficer) === String(user._id);
  return false;
};
