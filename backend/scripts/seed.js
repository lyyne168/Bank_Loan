import mongoose from 'mongoose';
import User from '../models/User.js';
import LoanOfficerProfile from '../models/LoanOfficerProfile.js';
import LoanProduct from '../models/LoanProduct.js';
import SystemSetting from '../models/SystemSetting.js';
import { ROLES } from '../constants.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: path.resolve(__dirname, '../../.env')
});

const need = (k) => {
  if (!process.env[k]) throw new Error(`Set ${k} in .env before seeding`);
  return process.env[k];
};

const upsertUser = async ({ name, email, password, role }) => {
  let user = await User.findOne({ email: email.toLowerCase() });
  if (!user) user = await User.create({ name, email, password, role });
  return user;
};

const run = async () => {
  await mongoose.connect(need('MONGO_URI'));

  await upsertUser({ name: 'System Admin', email: need('SEED_ADMIN_EMAIL'), password: need('SEED_ADMIN_PASSWORD'), role: ROLES.ADMIN });

  const officer = await upsertUser({ name: 'Default Loan Officer', email: need('SEED_OFFICER_EMAIL'), password: need('SEED_OFFICER_PASSWORD'), role: ROLES.LOAN_OFFICER });
  await LoanOfficerProfile.updateOne({ user: officer._id }, { $setOnInsert: { user: officer._id, employeeId: 'EMP-0001' } }, { upsert: true });

  const products = [
    { name: 'Personal Loan', code: 'PL', type: 'personal', description: 'Flexible loan for personal needs.', minAmount: 500, maxAmount: 20000, interestRate: 14, minTermMonths: 6, maxTermMonths: 48, processingFeePercent: 1, minMonthlyIncome: 300, requiredDocuments: ['national_id', 'proof_of_income', 'bank_statement'] },
    { name: 'Home Loan', code: 'HL', type: 'home', description: 'Finance the purchase or renovation of a home.', minAmount: 10000, maxAmount: 300000, interestRate: 9, minTermMonths: 60, maxTermMonths: 240, processingFeePercent: 1.5, minMonthlyIncome: 800, requiredDocuments: ['national_id', 'proof_of_income', 'proof_of_address', 'collateral'] },
    { name: 'Auto Loan', code: 'AL', type: 'auto', description: 'Finance a new or used vehicle.', minAmount: 2000, maxAmount: 80000, interestRate: 11, minTermMonths: 12, maxTermMonths: 84, processingFeePercent: 1, minMonthlyIncome: 500, requiredDocuments: ['national_id', 'proof_of_income', 'collateral'] },
    { name: 'Business Loan', code: 'BL', type: 'business', description: 'Working capital and growth financing for businesses.', minAmount: 3000, maxAmount: 150000, interestRate: 12, minTermMonths: 12, maxTermMonths: 120, processingFeePercent: 1.5, minMonthlyIncome: 600, requiredDocuments: ['national_id', 'bank_statement', 'proof_of_address', 'other'] },
  ];
  for (const p of products) await LoanProduct.updateOne({ code: p.code }, { $setOnInsert: p }, { upsert: true });

  const settings = [
    { key: 'maxDebtToIncomeRatio', value: 40, description: 'Maximum DTI % allowed for approval' },
    { key: 'lateFeePercent', value: 2, description: 'Late fee % of installment' },
    { key: 'gracePeriodDays', value: 5, description: 'Days after due date before OVERDUE' },
  ];
  for (const s of settings) await SystemSetting.updateOne({ key: s.key }, { $setOnInsert: s }, { upsert: true });

  console.log('Seed complete: admin, loan officer, loan products, settings.');
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e.message); process.exit(1); });
