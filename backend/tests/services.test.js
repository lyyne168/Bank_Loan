import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyPayment, round2 } from '../services/loanCalculator.js';
import { computeMetrics } from '../services/assessmentService.js';

test('monthly payment handles zero interest and rounds to cents', () => {
  assert.equal(monthlyPayment(1200, 0, 12), 100);
  assert.equal(monthlyPayment(10000, 12, 12), 888.49);
});

test('loan calculator rejects invalid values', () => {
  assert.throws(() => monthlyPayment(-1, 5, 12), /Invalid loan calculation inputs/);
  assert.throws(() => monthlyPayment(1000, -5, 12), /Invalid loan calculation inputs/);
});

test('assessment metrics calculates DTI and capacity', () => {
  const result = computeMetrics({ verifiedMonthlyIncome: 2000, monthlyExpenses: 500, existingDebts: 200, proposedInstallment: 300 });
  assert.equal(result.debtToIncomeRatio, 50);
  assert.equal(result.repaymentCapacity, 'strong');
});

test('round2 normalizes money to cents', () => assert.equal(round2(10.236), 10.24));
