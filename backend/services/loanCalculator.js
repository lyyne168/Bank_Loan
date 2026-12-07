import ApiError from '../utils/ApiError.js';
export const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
export const monthlyPayment = (principal, annualRate, months) => {
  if (![principal, annualRate, months].every(Number.isFinite) || principal <= 0 || annualRate < 0 || months <= 0) throw new ApiError(422, 'Invalid loan calculation inputs');
  const r = annualRate / 1200;
  return round2(r === 0 ? principal / months : principal * r / (1 - Math.pow(1 + r, -months)));
};
