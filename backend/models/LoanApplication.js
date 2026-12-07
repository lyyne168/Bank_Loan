import mongoose from 'mongoose';
import { APPLICATION_STATUS } from '../constants.js';

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: Object.values(APPLICATION_STATUS), required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: String,
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const loanApplicationSchema = new mongoose.Schema(
  {
    applicationNumber: { type: String, unique: true, sparse: true }, // generated on submit
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'LoanProduct', required: true },
    assignedOfficer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },

    requestedAmount: { type: Number, required: true, min: 1 },
    termMonths: { type: Number, required: true, min: 1 },
    purpose: { type: String, trim: true, maxlength: 500 },

    // Snapshot of customer data at the time of application
    personalInfo: {
      fullName: String,
      dateOfBirth: Date,
      gender: String,
      maritalStatus: String,
      nationalId: String,
      phone: String,
      address: { street: String, city: String, province: String, country: String },
    },
    employmentInfo: {
      status: String,
      employer: String,
      position: String,
      yearsEmployed: Number,
      monthlyIncome: Number,
      monthlyExpenses: Number,
      existingDebts: Number,
    },

    status: { type: String, enum: Object.values(APPLICATION_STATUS), default: APPLICATION_STATUS.DRAFT, index: true },
    statusHistory: [statusHistorySchema],

    // Requests made to the customer / officer
    additionalDocumentsRequest: { message: String, requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: Date },
    adminInfoRequest: { message: String, requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: Date },

    // Final admin decision
    decision: {
      decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      decidedAt: Date,
      outcome: { type: String, enum: ['approved', 'rejected'] },
      rejectionReason: String,
      notes: String,
      approvedAmount: Number,
      approvedInterestRate: Number,
      approvedTermMonths: Number,
    },

    submittedAt: Date,
  },
  { timestamps: true }
);

loanApplicationSchema.index({ customer: 1, status: 1 });
loanApplicationSchema.index({ assignedOfficer: 1, status: 1 });
loanApplicationSchema.index({ createdAt: -1 });

export default mongoose.model('LoanApplication', loanApplicationSchema);
