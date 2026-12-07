import SystemSetting from '../models/SystemSetting.js';
export const SETTING_RULES = Object.freeze({
  maxDebtToIncomeRatio: { description: 'Maximum debt-to-income ratio percentage', min: 1, max: 100, default: 50 },
  maxLoanTermMonths: { description: 'Maximum loan term in months', min: 1, max: 600, default: 120 },
  overdueGraceDays: { description: 'Days after due date before overdue status', min: 0, max: 90, default: 0 },
});
export const getSetting = async (key) => {
  const rule = SETTING_RULES[key];
  if (!rule) return undefined;
  const setting = await SystemSetting.findOne({ key }).lean();
  return setting?.value ?? rule.default;
};
