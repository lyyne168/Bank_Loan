
import ApiError from './ApiError.js';

export const parseRange = (from, to) => {
  if (!from && !to) return null;

  const range = {};

  if (from) {
    const start = new Date(from);

    if (Number.isNaN(start.getTime())) {
      throw new ApiError(400, 'Invalid start date');
    }

    start.setHours(0, 0, 0, 0);
    range.$gte = start;
  }

  if (to) {
    const end = new Date(to);

    if (Number.isNaN(end.getTime())) {
      throw new ApiError(400, 'Invalid end date');
    }

    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }

  if (from && to && range.$gte > range.$lte) {
    throw new ApiError(400, 'Start date cannot be after end date');
  }

  return range;
};

export const lastMonthKeys = (count = 6) => {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
};
