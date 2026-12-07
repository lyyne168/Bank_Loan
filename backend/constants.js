// Single source of truth for roles and status lifecycles (from the User Flow, page 5)
export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  LOAN_OFFICER: 'loan_officer',
  ADMIN: 'admin',
});

export const APPLICATION_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  ADDITIONAL_DOCUMENTS_REQUIRED: 'ADDITIONAL_DOCUMENTS_REQUIRED',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  RETURNED_TO_OFFICER: 'RETURNED_TO_OFFICER', // Admin asked for more information
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
});

// Which status may move to which (enforced in services during later phases)
export const APPLICATION_TRANSITIONS = Object.freeze({
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['PENDING_APPROVAL', 'ADDITIONAL_DOCUMENTS_REQUIRED'],
  ADDITIONAL_DOCUMENTS_REQUIRED: ['UNDER_REVIEW'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'RETURNED_TO_OFFICER'],
  RETURNED_TO_OFFICER: ['UNDER_REVIEW', 'PENDING_APPROVAL'],
  APPROVED: ['ACTIVE'],
  REJECTED: [],
  ACTIVE: ['COMPLETED'],
  COMPLETED: [],
});

export const LOAN_STATUS = Object.freeze({
  PENDING_ACCEPTANCE: 'PENDING_ACCEPTANCE',
  ACCEPTED: 'ACCEPTED',
  DECLINED: 'DECLINED',
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  DEFAULTED: 'DEFAULTED',
});

export const REPAYMENT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  PAID: 'PAID',
  PARTIAL: 'PARTIAL',
  OVERDUE: 'OVERDUE',
  FAILED: 'FAILED',
});

export const DOCUMENT_TYPES = ['national_id', 'proof_of_income', 'bank_statement', 'proof_of_address', 'employment_letter', 'collateral', 'other'];
export const DOCUMENT_STATUS = ['pending', 'verified', 'rejected'];
export const RECOMMENDATION = ['approve', 'reject', 'more_info'];
