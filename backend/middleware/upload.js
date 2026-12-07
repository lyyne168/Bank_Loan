import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import ApiError from '../utils/ApiError.js';

export const getUploadDir = () => {
  const dir = path.resolve(process.env.UPLOAD_DIR || 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const ALLOWED = { 'application/pdf': ['.pdf'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'] };

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, getUploadDir()),
  filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED[file.mimetype] || !ALLOWED[file.mimetype].includes(ext)) {
    return cb(new ApiError(400, 'Only PDF, JPG and PNG files are allowed'));
  }
  cb(null, true);
};

export const uploadSingle = multer({
  storage,
  fileFilter,
  limits: { fileSize: (Number(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024, files: 1 },
}).single('file');

// Checks the real file content (not just the name/mime the client claimed)
export const hasValidSignature = (filePath) => {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(8);
  fs.readSync(fd, buf, 0, 8, 0);
  fs.closeSync(fd);
  const isPdf = buf.subarray(0, 4).toString() === '%PDF';
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf.subarray(1, 4).toString() === 'PNG';
  return isPdf || isJpg || isPng;
};

export const removeFile = (filePath) => {
  try { fs.unlinkSync(filePath); } catch { /* already gone */ }
};
