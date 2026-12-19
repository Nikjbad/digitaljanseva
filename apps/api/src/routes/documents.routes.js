import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { DocumentType, UserDocument } from '../database/models.js';
import { env } from '../config/env.js';
import { authenticate, optionalAuth, recordAuditLog } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { storageService } from '../services/storage.service.js';
import { signDownloadToken, verifyDownloadToken } from '../utils/crypto.js';
import { notifyUserEvent } from '../services/notification.service.js';

const router = Router();
const ALLOWED_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadBytes },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIMES.has(file.mimetype) || !ALLOWED_EXTS.has(ext)) {
      return cb(new Error('Only PDF, JPG, JPEG, and PNG files are allowed.'));
    }
    cb(null, true);
  },
});

function verifyMagicBytes(buf, mime) {
  if (buf.length < 4) return false;
  if (mime === 'application/pdf') return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  if (mime === 'image/jpeg' || mime === 'image/jpg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  return false;
}

router.get('/types', optionalAuth, asyncHandler(async (_req, res) => {
  const types = await DocumentType.find().sort({ category: 1, name: 1 });
  sendSuccess(res, types);
}));

// Signed local stream endpoint (used when STORAGE_DRIVER=local; ImageKit serves its own signed URL)
router.get('/download/:token', asyncHandler(async (req, res) => {
  const payload = verifyDownloadToken(req.params.token);
  if (!payload) throw AppError.unauthorized('Download link expired or invalid');
  const doc = await UserDocument.findOne({ _id: payload.documentId, deletedAt: null });
  if (!doc) throw AppError.notFound('Document not found');

  const buf = await storageService.getLocalDecryptedBuffer(doc);
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Content-Disposition', `inline; filename="${doc.originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  res.setHeader('Cache-Control', 'no-store, private');
  res.send(buf);
}));

router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const docs = await UserDocument.find({ userId: req.user.id, customerId: null, deletedAt: null })
    .populate('documentTypeId')
    .sort({ createdAt: -1 });
  sendSuccess(
    res,
    docs.map((d) => ({
      id: d._id.toString(),
      displayName: d.displayName,
      originalFilename: d.originalFilename,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      storageDriver: d.storageDriver,
      isEncrypted: d.isEncrypted,
      verificationStatus: d.verificationStatus,
      createdAt: d.createdAt,
      documentType: d.documentTypeId
        ? {
            id: d.documentTypeId._id.toString(),
            name: d.documentTypeId.name,
            nameHi: d.documentTypeId.nameHi,
            category: d.documentTypeId.category,
          }
        : null,
    })),
  );
}));

router.post('/upload', upload.single('file'), asyncHandler(async (req, res) => {
  const file = req.file;
  if (!file) throw AppError.badRequest('Select a PDF, JPG, JPEG, or PNG file');
  if (!verifyMagicBytes(file.buffer, file.mimetype)) {
    throw AppError.badRequest('File content does not match declared file type');
  }
  const { documentTypeId, displayName } = req.body;
  const docType = await DocumentType.findById(documentTypeId);
  if (!docType) throw AppError.notFound('Invalid document type');

  const stored = await storageService.putPrivateObject({
    fileName: file.originalname,
    buffer: file.buffer,
    folder: `users/${req.user.id}`,
    encryptLocal: docType.isSensitive,
  });

  const doc = await UserDocument.create({
    userId: req.user.id,
    documentTypeId: docType._id,
    displayName: String(displayName || file.originalname).trim(),
    originalFilename: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    ...stored,
    verificationStatus: 'UPLOADED',
    accessLogs: [{ actorId: req.user.id, action: 'UPLOAD', ipAddress: req.ip }],
  });

  await notifyUserEvent({
    userId: req.user.id,
    email: req.user.email,
    type: 'DOCUMENT_UPDATE',
    title: 'Document Uploaded Securely',
    body: `"${doc.displayName}" (${docType.name}) has been saved privately in your Document Vault.`,
    linkPath: '/dashboard/documents',
    ctaLabel: 'View Document Vault',
    sendEmail: true,
    sendWhatsApp: false,
  });

  sendSuccess(res, doc, { statusCode: 201, message: `Document uploaded via ${stored.storageDriver}` });
}));

router.get('/:id/signed-url', asyncHandler(async (req, res) => {
  const doc = await UserDocument.findOne({ _id: req.params.id, deletedAt: null });
  if (!doc) throw AppError.notFound('Document not found');
  const isAdmin = req.user.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
  if (doc.userId.toString() !== req.user.id && !isAdmin) throw AppError.forbidden();

  doc.accessLogs.push({ actorId: req.user.id, action: 'SIGNED_URL', ipAddress: req.ip });
  await doc.save();

  if (doc.storageDriver === 'imagekit') {
    const ikUrl = storageService.getImageKitSignedUrl(doc.storageKey);
    if (!ikUrl) throw AppError.badRequest('ImageKit is not configured in .env');
    return sendSuccess(res, { url: ikUrl, driver: 'imagekit', expiresInSeconds: env.signedUrlExpiresSeconds });
  }

  const expiresAt = Date.now() + env.signedUrlExpiresSeconds * 1000;
  const token = signDownloadToken({ documentId: doc._id.toString(), actorId: req.user.id, expiresAt });
  sendSuccess(res, {
    url: `${env.apiUrl}${env.apiPrefix}/documents/download/${token}`,
    driver: 'local',
    expiresInSeconds: env.signedUrlExpiresSeconds,
  });
}));

router.patch('/:id/confirm', asyncHandler(async (req, res) => {
  const doc = await UserDocument.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id, deletedAt: null },
    { verificationStatus: 'USER_CONFIRMED' },
    { new: true },
  );
  if (!doc) throw AppError.notFound('Document not found');
  sendSuccess(res, doc, { message: 'Marked as confirmed by you' });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const doc = await UserDocument.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null });
  if (!doc) throw AppError.notFound('Document not found');
  await storageService.deletePrivateObject(doc);
  doc.deletedAt = new Date();
  await doc.save();
  await recordAuditLog({ action: 'DOCUMENT_DELETE', resourceType: 'document', resourceId: doc._id, req });
  await notifyUserEvent({
    userId: req.user.id,
    email: req.user.email,
    type: 'SECURITY_ALERT',
    title: 'Document Deleted from Vault',
    body: `"${doc.displayName}" was permanently removed from your DigitalJanSeva Document Vault.`,
    linkPath: '/dashboard/documents',
    ctaLabel: 'Manage Documents',
    sendEmail: true,
  });
  sendSuccess(res, { deleted: true });
}));

export default router;
