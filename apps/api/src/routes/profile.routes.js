import { Router } from 'express';
import { Application, RefreshToken, User, UserDocument } from '../database/models.js';
import { authenticate, recordAuditLog } from '../middleware/auth.js';
import { asyncHandler, sendSuccess } from '../utils/errors.js';
import { storageService } from '../services/storage.service.js';
import { notifyUserEvent } from '../services/notification.service.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).lean();
  sendSuccess(res, { ...user, id: user._id.toString() });
}));

router.put('/', asyncHandler(async (req, res) => {
  const { fullName, phone, ...profileFields } = req.body;
  const update = {
    ...(fullName ? { fullName } : {}),
    ...(phone ? { phone } : {}),
    profile: {
      fatherName: profileFields.fatherName || null,
      motherName: profileFields.motherName || null,
      dateOfBirth: profileFields.dateOfBirth || null,
      gender: profileFields.gender || null,
      category: profileFields.category || null,
      addressLine1: profileFields.addressLine1 || null,
      addressLine2: profileFields.addressLine2 || null,
      villageOrCity: profileFields.villageOrCity || null,
      state: profileFields.state || null,
      district: profileFields.district || null,
      pinCode: profileFields.pinCode || null,
      occupation: profileFields.occupation || null,
    },
  };
  const updated = await User.findByIdAndUpdate(req.user.id, update, { new: true });
  await recordAuditLog({ action: 'PROFILE_UPDATE', resourceType: 'user', resourceId: req.user.id, req });
  await notifyUserEvent({
    userId: req.user.id,
    email: req.user.email,
    type: 'SYSTEM_ANNOUNCEMENT',
    title: 'Profile Updated',
    body: 'Your DigitalJanSeva profile details were updated. These details will help auto-fill future applications.',
    linkPath: '/dashboard/profile',
    sendEmail: false,
  });
  sendSuccess(res, updated, { message: 'Profile saved successfully' });
}));

router.get('/export', asyncHandler(async (req, res) => {
  const [account, documents, applications] = await Promise.all([
    User.findById(req.user.id).lean(),
    UserDocument.find({ userId: req.user.id, deletedAt: null }).select('-encryptionIv -encryptionAuthTag').lean(),
    Application.find({ userId: req.user.id, deletedAt: null }).lean(),
  ]);
  sendSuccess(res, { exportedAt: new Date().toISOString(), account, documents, applications });
}));

router.delete('/account', asyncHandler(async (req, res) => {
  const docs = await UserDocument.find({ userId: req.user.id });
  for (const d of docs) {
    await storageService.deletePrivateObject(d);
    d.deletedAt = new Date();
    await d.save();
  }
  await RefreshToken.updateMany({ userId: req.user.id }, { revokedAt: new Date() });
  const oldEmail = req.user.email;
  const oldName = req.user.fullName;
  await User.findByIdAndUpdate(req.user.id, {
    email: `deleted-${req.user.id}@deleted.digitaljanseva.local`,
    phone: undefined,
    fullName: 'Deleted User',
    status: 'DELETED',
    deletedAt: new Date(),
  });
  await recordAuditLog({ action: 'ACCOUNT_DELETED_DPDP', resourceType: 'user', resourceId: req.user.id, req });
  await notifyUserEvent({
    userId: null,
    email: oldEmail,
    type: 'SECURITY_ALERT',
    title: 'Account & Documents Deleted',
    body: `Namaste ${oldName}, as requested, your DigitalJanSeva account and stored documents have been permanently deleted.`,
    linkPath: '/',
    ctaLabel: 'Visit DigitalJanSeva',
  });
  sendSuccess(res, { deleted: true }, { message: 'Account and stored documents deleted.' });
}));

export default router;
