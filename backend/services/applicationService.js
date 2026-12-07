import { APPLICATION_TRANSITIONS } from '../constants.js';
import ApiError from '../utils/ApiError.js';

// Moves an application along the lifecycle and records history. Caller must save().
export const changeStatus = (app, to, by, note) => {
  const allowed = APPLICATION_TRANSITIONS[app.status] || [];
  if (!allowed.includes(to)) throw new ApiError(409, `Cannot change status from ${app.status} to ${to}`);
  app.status = to;
  app.statusHistory.push({ status: to, changedBy: by, note });
};

export const assertWithinProduct = (product, amount, term) => {
  if (amount < product.minAmount || amount > product.maxAmount) {
    throw new ApiError(422, `Amount must be between ${product.minAmount} and ${product.maxAmount} for ${product.name}`);
  }
  if (term < product.minTermMonths || term > product.maxTermMonths) {
    throw new ApiError(422, `Term must be between ${product.minTermMonths} and ${product.maxTermMonths} months for ${product.name}`);
  }
};

const ageFrom = (dob) => {
  const d = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
};

// Everything that must be true before a customer can submit
export const assertSubmittable = (app, product, uploadedTypes) => {
  const p = app.personalInfo || {};
  const e = app.employmentInfo || {};
  const missing = [];
  if (!p.fullName) missing.push('full name');
  if (!p.dateOfBirth) missing.push('date of birth');
  if (!p.nationalId) missing.push('national ID');
  if (!p.address?.city) missing.push('address (city)');
  if (!e.status) missing.push('employment status');
  if (e.monthlyIncome === undefined || e.monthlyIncome === null) missing.push('monthly income');
  if (missing.length) throw new ApiError(422, `Please complete: ${missing.join(', ')}`, missing.map((m) => ({ field: m, message: 'Required' })));

  if (ageFrom(p.dateOfBirth) < product.minAge) throw new ApiError(422, `You must be at least ${product.minAge} years old for this product`);
  if (e.monthlyIncome < product.minMonthlyIncome) throw new ApiError(422, `Minimum monthly income for this product is ${product.minMonthlyIncome}`);

  const lacking = (product.requiredDocuments || []).filter((t) => !uploadedTypes.has(t));
  if (lacking.length) throw new ApiError(422, `Missing required documents: ${lacking.join(', ')}`, lacking.map((t) => ({ field: t, message: 'Document required' })));
};
