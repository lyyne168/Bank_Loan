import crypto from 'crypto';
import LoanApplication from '../models/LoanApplication.js';
import ApiError from './ApiError.js';

export const generateApplicationNumber = async () => {
  for (let i = 0; i < 5; i++) {
    const n = `APP-${new Date().getFullYear()}-${crypto.randomInt(0, 1000000).toString().padStart(6, '0')}`;
    if (!(await LoanApplication.exists({ applicationNumber: n }))) return n;
  }
  throw new ApiError(500, 'Could not generate an application number. Please try again.');
};
