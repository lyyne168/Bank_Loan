import mongoose from 'mongoose';
import { DOCUMENT_TYPES, DOCUMENT_STATUS } from '../constants.js';

const loanDocumentSchema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: 'LoanApplication', required: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: DOCUMENT_TYPES, required: true },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    status: { type: String, enum: DOCUMENT_STATUS, default: 'pending' },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: Date,
    remarks: String,
  },
  { timestamps: true }
);

export default mongoose.model('LoanDocument', loanDocumentSchema);
