import ApiError from '../utils/ApiError.js';
export const computeMetrics = ({ verifiedMonthlyIncome, monthlyExpenses = 0, existingDebts = 0, proposedInstallment = 0 }) => {
  const vals = [verifiedMonthlyIncome, monthlyExpenses, existingDebts, proposedInstallment];
  if (!vals.every(Number.isFinite) || verifiedMonthlyIncome <= 0 || monthlyExpenses < 0 || existingDebts < 0 || proposedInstallment < 0) throw new ApiError(422, 'Invalid assessment financial inputs');
  const debtToIncomeRatio = ((monthlyExpenses + existingDebts + proposedInstallment) / verifiedMonthlyIncome) * 100;
  const disposable = verifiedMonthlyIncome - monthlyExpenses - existingDebts - proposedInstallment;
  return { debtToIncomeRatio: Math.round(debtToIncomeRatio * 100) / 100, repaymentCapacity: disposable >= verifiedMonthlyIncome * 0.3 ? 'strong' : disposable > 0 ? 'adequate' : 'weak' };
};
