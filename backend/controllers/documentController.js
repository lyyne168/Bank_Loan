import path from 'path';
import fs from 'fs';
import LoanApplication from '../models/LoanApplication.js';
import LoanDocument from '../models/LoanDocument.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getUploadDir, hasValidSignature, removeFile } from '../middleware/upload.js';
import { canAccessApplication } from '../services/accessService.js';
import { logAudit } from '../services/auditService.js';
import { APPLICATION_STATUS as S, DOCUMENT_TYPES } from '../constants.js';

const MAX_DOCS = 20;
const EDITABLE = [S.DRAFT, S.ADDITIONAL_DOCUMENTS_REQUIRED];

// POST /api/applications/:id/documents  (multipart: type + file)
export const uploadDocument = asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw new ApiError(400, 'No file uploaded. Send the file in the "file" field.');
  const filePath = path.join(getUploadDir(), file.filename);

  try {
    const app = await LoanApplication.findOne({ _id: req.params.id, customer: req.user._id });
    if (!app) throw new ApiError(404, 'Application not found');
    if (!EDITABLE.includes(app.status)) throw new ApiError(409, 'Documents can only be added to a draft or when more documents are requested');
    if (!DOCUMENT_TYPES.includes(req.body.type)) throw new ApiError(422, `Document type must be one of: ${DOCUMENT_TYPES.join(', ')}`);
    if (!hasValidSignature(filePath)) throw new ApiError(400, 'The file content does not match a valid PDF, JPG or PNG');
    if ((await LoanDocument.countDocuments({ application: app._id })) >= MAX_DOCS) throw new ApiError(409, `Maximum ${MAX_DOCS} documents per application`);

    const doc = await LoanDocument.create({
      application: app._id,
      customer: req.user._id,
      type: req.body.type,
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
    });
    await logAudit({ req, action: 'DOCUMENT_UPLOADED', entity: 'LoanDocument', entityId: doc._id, details: { type: doc.type } });
    res.status(201).json({ success: true, data: doc });
  } catch (err) {
    removeFile(filePath); // never keep a rejected upload on disk
    throw err;
  }
});

// GET /api/applications/:id/documents
export const listDocuments = asyncHandler(async (req, res) => {
  const app = await LoanApplication.findOne({ _id: req.params.id, customer: req.user._id }).select('_id');
  if (!app) throw new ApiError(404, 'Application not found');
  const data = await LoanDocument.find({ application: app._id }).sort('-createdAt');
  res.json({ success: true, data });
});

// GET /api/documents/:docId/download  (customer owner, assigned officer, or admin)
export const downloadDocument = asyncHandler(async (req, res) => {
  const doc = await LoanDocument.findById(req.params.docId);
  if (!doc) throw new ApiError(404, 'Document not found');
  const app = await LoanApplication.findById(doc.application).select('customer assignedOfficer');
  if (!app || !canAccessApplication(req.user, app)) throw new ApiError(403, 'You do not have access to this document');

  const filePath = path.join(getUploadDir(), doc.storedName);
  if (!fs.existsSync(filePath)) throw new ApiError(404, 'The file is no longer available');
  await logAudit({ req, action: 'DOCUMENT_DOWNLOADED', entity: 'LoanDocument', entityId: doc._id });
  res.download(filePath, doc.originalName);
});

// DELETE /api/documents/:docId  (customer only, while editable and not yet verified)
export const deleteDocument = asyncHandler(async (req, res) => {
  const doc = await LoanDocument.findOne({ _id: req.params.docId, customer: req.user._id });
  if (!doc) throw new ApiError(404, 'Document not found');
  const app = await LoanApplication.findById(doc.application).select('status');
  if (!app || !EDITABLE.includes(app.status)) throw new ApiError(409, 'Documents can no longer be removed from this application');
  if (doc.status === 'verified') throw new ApiError(409, 'A verified document cannot be removed');

  removeFile(path.join(getUploadDir(), doc.storedName));
  await doc.deleteOne();
  await logAudit({ req, action: 'DOCUMENT_DELETED', entity: 'LoanDocument', entityId: doc._id });
  res.json({ success: true, message: 'Document removed' });
});
