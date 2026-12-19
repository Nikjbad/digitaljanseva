import { Router } from 'express';
import { Application, GovernmentForm, Notification, User, UserDocument } from '../database/models.js';
import { authenticate } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';
import { generateReferenceCode } from '../utils/crypto.js';
import { generateApplicationPdf } from '../services/pdf.service.js';
import { notifyUserEvent } from '../services/notification.service.js';

const router = Router();
router.use(authenticate);

function getProfileVal(user, mappingKey) {
  if (!mappingKey) return '';
  if (mappingKey === 'user.fullName') return user.fullName || '';
  if (mappingKey === 'user.email') return user.email || '';
  if (mappingKey === 'user.phone') return user.phone || '';
  if (mappingKey.startsWith('profile.')) {
    const k = mappingKey.slice('profile.'.length);
    return user.profile?.[k] || '';
  }
  return '';
}

router.get('/', asyncHandler(async (req, res) => {
  const apps = await Application.find({ userId: req.user.id, deletedAt: null })
    .populate('formId', 'title titleHi department slug officialUrl lastDate')
    .sort({ updatedAt: -1 })
    .lean();

  sendSuccess(
    res,
    apps.map((a) => ({
      ...a,
      id: a._id.toString(),
      form: a.formId ? { id: a.formId._id.toString(), ...a.formId } : null,
    })),
  );
}));

router.post('/', asyncHandler(async (req, res) => {
  const form = await GovernmentForm.findOne({ _id: req.body.formId, status: 'PUBLISHED', deletedAt: null })
    .populate('versions.requiredDocuments.documentTypeId')
    .lean();
  if (!form || !form.versions?.length) throw AppError.notFound('Form not found');

  const activeVersion = form.versions[form.versions.length - 1];
  const user = await User.findById(req.user.id).lean();
  const fieldValues = {};

  for (const field of activeVersion.fields || []) {
    const val = getProfileVal(user, field.profileMappingKey);
    if (val) {
      fieldValues[field.fieldKey] = { value: val, userConfirmed: false };
    }
  }

  const pinnedSchema = {
    fields: activeVersion.fields || [],
    requiredDocuments: (activeVersion.requiredDocuments || []).map((rd) => ({
      documentTypeId: rd.documentTypeId?._id?.toString(),
      name: rd.documentTypeId?.name || 'Document',
      nameHi: rd.documentTypeId?.nameHi || null,
      isMandatory: rd.isMandatory,
    })),
  };

  const app = await Application.create({
    applicationNumber: generateReferenceCode('JS'),
    userId: req.user.id,
    formId: form._id,
    formVersionNo: activeVersion.versionNumber,
    pinnedSchema,
    status: 'DRAFT',
    fieldValues,
    statusHistory: [{ fromStatus: null, toStatus: 'DRAFT', changedById: req.user.id, note: 'Draft created with auto-suggested profile values.' }],
  });

  await notifyUserEvent({
    userId: user._id,
    email: user.email,
    phone: user.phone,
    type: 'APPLICATION_UPDATE',
    title: `Draft Started: ${form.title}`,
    body: `Your application draft (${app.applicationNumber}) is ready to review and confirm.\nService Fee: INR ${form.serviceCharge > 0 ? form.serviceCharge : 49}\nOfficial Portal: ${form.officialUrl || 'See dashboard'}`,
    linkPath: `/dashboard/applications/${app._id}`,
    ctaLabel: 'Continue Application',
  });

  sendSuccess(res, { id: app._id.toString(), applicationNumber: app.applicationNumber }, { statusCode: 201 });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const app = await Application.findOne({ _id: req.params.id, deletedAt: null })
    .populate('formId', 'title titleHi department officialUrl governmentLevel state')
    .lean();
  if (!app) throw AppError.notFound('Application not found');

  const isAdmin = req.user.roles.some((r) => r === 'ADMIN' || r === 'SUPER_ADMIN');
  if (app.userId.toString() !== req.user.id && !isAdmin) throw AppError.forbidden();

  const docs = await UserDocument.find({ userId: app.userId, deletedAt: null }).select('documentTypeId').lean();
  const uploadedSet = new Set(docs.map((d) => d.documentTypeId.toString()));

  const documentChecklist = (app.pinnedSchema?.requiredDocuments || []).map((rd) => ({
    ...rd,
    uploaded: uploadedSet.has(rd.documentTypeId),
  }));

  sendSuccess(res, {
    ...app,
    id: app._id.toString(),
    form: app.formId ? { id: app.formId._id.toString(), ...app.formId } : null,
    documentChecklist,
  });
}));

router.put('/:id/values', asyncHandler(async (req, res) => {
  const app = await Application.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null });
  if (!app) throw AppError.notFound('Application not found');
  app.fieldValues = req.body.fieldValues || app.fieldValues;
  app.markModified('fieldValues');
  await app.save();
  sendSuccess(res, { saved: true }, { message: 'Draft saved' });
}));

router.post('/:id/generate-pdf', asyncHandler(async (req, res) => {
  const app = await Application.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null })
    .populate('formId', 'title department officialUrl governmentLevel state');
  if (!app) throw AppError.notFound('Application not found');

  const user = await User.findById(req.user.id).lean();
  const docs = await UserDocument.find({ userId: req.user.id, deletedAt: null }).select('documentTypeId').lean();
  const uploadedSet = new Set(docs.map((d) => d.documentTypeId.toString()));

  const pdfBuffer = await generateApplicationPdf({
    applicationNumber: app.applicationNumber,
    formTitle: app.formId.title,
    department: app.formId.department,
    governmentLevel: app.formId.governmentLevel,
    state: app.formId.state,
    versionNumber: app.formVersionNo,
    officialUrl: app.formId.officialUrl,
    applicantName: user.fullName,
    applicantEmail: user.email,
    fields: (app.pinnedSchema?.fields || []).map((f) => ({
      section: f.section,
      label: f.label,
      value: String(app.fieldValues?.[f.fieldKey]?.value ?? ''),
      confirmed: Boolean(app.fieldValues?.[f.fieldKey]?.userConfirmed),
    })),
    requiredDocuments: (app.pinnedSchema?.requiredDocuments || []).map((rd) => ({
      name: rd.name,
      mandatory: rd.isMandatory,
      uploaded: uploadedSet.has(rd.documentTypeId),
    })),
  });

  app.generatedPdfVersion += 1;
  app.generatedAt = new Date();
  if (app.status === 'DRAFT' || app.status === 'READY_FOR_REVIEW') {
    app.statusHistory.push({ fromStatus: app.status, toStatus: 'PREPARED', changedById: req.user.id, note: `Print-ready PDF v${app.generatedPdfVersion} generated.` });
    app.status = 'PREPARED';
  }
  await app.save();

  await notifyUserEvent({
    userId: user._id,
    email: user.email,
    phone: user.phone,
    type: 'APPLICATION_UPDATE',
    title: `PDF Ready: ${app.applicationNumber}`,
    body: `Your print-ready PDF for "${app.formId.title}" (v${app.generatedPdfVersion}) is ready. Remember to submit it on the official portal: ${app.formId.officialUrl || 'Official website'}.`,
    linkPath: `/dashboard/applications/${app._id}`,
    ctaLabel: 'Open Application',
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${app.applicationNumber}.pdf"`);
  res.send(pdfBuffer);
}));

router.patch('/:id/status', asyncHandler(async (req, res) => {
  const app = await Application.findOne({ _id: req.params.id, userId: req.user.id, deletedAt: null });
  if (!app) throw AppError.notFound('Application not found');
  const { status, externalReference, note } = req.body;
  app.statusHistory.push({ fromStatus: app.status, toStatus: status, changedById: req.user.id, note: note || `Updated to ${status}` });
  app.status = status;
  if (externalReference !== undefined) app.externalReference = externalReference;
  if (status === 'SUBMITTED_EXTERNALLY') app.submittedExternallyAt = new Date();
  await app.save();

  const owner = await User.findById(app.userId).lean();
  await notifyUserEvent({
    userId: app.userId,
    email: owner?.email,
    phone: owner?.phone,
    type: 'APPLICATION_UPDATE',
    title: `Application ${app.applicationNumber} — ${String(status).replace(/_/g, ' ')}`,
    body: `Status updated to ${String(status).replace(/_/g, ' ')}.${externalReference ? ` Official Reference: ${externalReference}` : ''}`,
    linkPath: `/dashboard/applications/${app._id}`,
    ctaLabel: 'Track Status',
  });
  sendSuccess(res, app, { message: 'Application status updated' });
}));

export default router;
