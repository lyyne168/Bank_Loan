
import { randomInt } from 'node:crypto';
import LoanAgreement from '../models/LoanAgreement.js';
import ApiError from '../utils/ApiError.js';
import LoanRepayment from '../models/LoanRepayment.js';

// Generate a unique loan number
const generateLoanNumber = async () => {
  for (let i = 0; i < 5; i++) {
    const number = `LN-${new Date().getFullYear()}-${randomInt(0, 1000000)
      .toString()
      .padStart(6, '0')}`;

    const exists = await LoanAgreement.exists({ loanNumber: number });

    if (!exists) return number;
  }

  throw new ApiError(500, 'Could not generate a loan number. Please try again.');
};

// Calculate monthly loan installment
export const calculateInstallment = (principal, annualRate, months) => {
  const monthlyRate = annualRate / 100 / 12;

  if (monthlyRate === 0) {
    return Math.round((principal / months + Number.EPSILON) * 100) / 100;
  }

  const payment = (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));
  return Math.round((payment + Number.EPSILON) * 100) / 100;
};

// Create loan agreement after application approval
export const createAgreement = async ({
  application,
  product,
  terms,
}) => {
  if (!application || !product || !terms) {
    throw new ApiError(400, 'Application, product and loan terms are required');
  }

  const { amount, term, rate } = terms;

  if (
    !Number.isFinite(amount) ||
    !Number.isFinite(term) ||
    !Number.isFinite(rate) ||
    amount <= 0 ||
    term <= 0 ||
    rate < 0
  ) {
    throw new ApiError(422, 'Invalid loan terms');
  }

  const existing = await LoanAgreement.findOne({
    application: application._id,
  });

  if (existing) {
    throw new ApiError(409, 'A loan agreement already exists for this application');
  }

  const monthlyInstallment = calculateInstallment(
    amount,
    rate,
    term
  );

  const totalPayableBeforeFee = monthlyInstallment * term;
  const totalInterest = totalPayableBeforeFee - amount;

  const processingFee =
    amount * (product.processingFeePercent || 0) / 100;

  const totalPayable = totalPayableBeforeFee + processingFee;

  const loanNumber = await generateLoanNumber();

  const agreement = await LoanAgreement.create({
    loanNumber,
    application: application._id,
    customer: application.customer,
    product: product._id,
    principal: amount,
    interestRate: rate,
    termMonths: term,
    processingFee,
    monthlyInstallment,
    totalInterest,
    totalPayable,
    outstandingBalance: totalPayable,
  });

  return agreement;
};

// Disburse the approved agreement and create its repayment schedule.
export const disburseAgreement = async ({ agreement, method, reference, firstPaymentDate, by }) => {
  if (!agreement) throw new ApiError(404, 'Loan agreement not found');
  if (agreement.status !== 'ACCEPTED') throw new ApiError(409, 'Customer must accept the agreement before disbursement');
  if (!['bank_transfer', 'cash', 'cheque'].includes(method)) throw new ApiError(422, 'Invalid disbursement method');
  const firstDue = new Date(firstPaymentDate);
  if (!firstPaymentDate || Number.isNaN(firstDue.getTime())) throw new ApiError(422, 'A valid first payment date is required');
  const existing = await LoanRepayment.countDocuments({ agreement: agreement._id });
  if (existing) throw new ApiError(409, 'Repayment schedule already exists');
  const monthlyRate = agreement.interestRate / 1200;
  let balance = agreement.principal;
  const schedule = [];
  for (let i = 1; i <= agreement.termMonths; i++) {
    const interest = Math.round((balance * monthlyRate + Number.EPSILON) * 100) / 100;
    const principalDue = i === agreement.termMonths ? balance : Math.min(balance, Math.round((agreement.monthlyInstallment - interest + Number.EPSILON) * 100) / 100);
    const amountDue = Math.round((principalDue + interest + Number.EPSILON) * 100) / 100;
    balance = Math.max(0, Math.round((balance - principalDue + Number.EPSILON) * 100) / 100);
    const dueDate = new Date(firstDue); dueDate.setMonth(dueDate.getMonth() + i - 1);
    schedule.push({ agreement: agreement._id, customer: agreement.customer, installmentNumber: i, dueDate, principalDue, interestDue: interest, amountDue, balanceAfter: balance });
  }
  await LoanRepayment.insertMany(schedule);
  agreement.status = 'ACTIVE'; agreement.disbursedAt = new Date(); agreement.disbursedBy = by;
  agreement.disbursementMethod = method; agreement.disbursementReference = reference; agreement.firstPaymentDate = firstDue;
  await agreement.save();
  return agreement;
};
