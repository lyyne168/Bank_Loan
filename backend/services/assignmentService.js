import User from '../models/User.js';
import LoanOfficerProfile from '../models/LoanOfficerProfile.js';
import LoanApplication from '../models/LoanApplication.js';
import { ROLES, APPLICATION_STATUS as S } from '../constants.js';

const OPEN = [S.UNDER_REVIEW, S.ADDITIONAL_DOCUMENTS_REQUIRED, S.PENDING_APPROVAL, S.RETURNED_TO_OFFICER];

// Least-loaded active officer who is under their capacity. Returns user id or null.
export const pickOfficer = async () => {
  const officers = await User.find({ role: ROLES.LOAN_OFFICER, isActive: true }).select('_id');
  if (!officers.length) return null;
  const ids = officers.map((o) => o._id);

  const counts = await LoanApplication.aggregate([
    { $match: { assignedOfficer: { $in: ids }, status: { $in: OPEN } } },
    { $group: { _id: '$assignedOfficer', n: { $sum: 1 } } },
  ]);
  const load = new Map(counts.map((c) => [String(c._id), c.n]));
  const profiles = await LoanOfficerProfile.find({ user: { $in: ids } });
  const cap = new Map(profiles.map((p) => [String(p.user), p.maxActiveApplications]));

  let best = null;
  for (const id of ids) {
    const n = load.get(String(id)) || 0;
    if (n >= (cap.get(String(id)) ?? 30)) continue;
    if (!best || n < best.n) best = { id, n };
  }
  return best ? best.id : null;
};
