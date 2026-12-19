import { Router } from 'express';
import { FormCategory, GovernmentForm } from '../database/models.js';
import { INDIAN_STATES_AND_UTS } from '../utils/constants.js';
import { authenticate, optionalAuth, requireRoles } from '../middleware/auth.js';
import { AppError, asyncHandler, sendSuccess } from '../utils/errors.js';

const router = Router();

router.get('/categories', asyncHandler(async (_req, res) => {
  const [cats, counts] = await Promise.all([
    FormCategory.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
    GovernmentForm.aggregate([
      { $match: { status: 'PUBLISHED', deletedAt: null } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]),
  ]);
  const map = new Map(counts.map((c) => [c._id.toString(), c.count]));
  sendSuccess(res, cats.map((c) => ({ ...c, id: c._id.toString(), formCount: map.get(c._id.toString()) || 0 })));
}));

router.get('/states', asyncHandler(async (_req, res) => {
  sendSuccess(res, INDIAN_STATES_AND_UTS.map((name) => ({ name })));
}));

router.get('/', optionalAuth, asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
  const search = String(req.query.search || '').trim();
  const categorySlug = String(req.query.category || '').trim();
  const level = String(req.query.level || '').toUpperCase();
  const state = String(req.query.state || '').trim();
  const popular = req.query.popular === 'true';
  const upcoming = req.query.upcoming === 'true';

  const filter = { deletedAt: null, status: 'PUBLISHED' };
  if (popular) filter.isPopular = true;
  if (level === 'CENTRAL' || level === 'STATE' || level === 'UT') filter.governmentLevel = level;
  if (state) filter.state = new RegExp(`^${state}$`, 'i');
  if (upcoming) filter.lastDate = { $gte: new Date() };
  if (categorySlug) {
    const cat = await FormCategory.findOne({ slug: categorySlug }).lean();
    if (!cat) return sendSuccess(res, [], { meta: { page, limit, total: 0, totalPages: 1 } });
    filter.categoryId = cat._id;
  }
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: rx }, { titleHi: rx }, { shortDescription: rx }, { department: rx }, { state: rx }];
  }

  const sort = upcoming ? { lastDate: 1 } : { isPopular: -1, createdAt: -1 };
  const [total, items] = await Promise.all([
    GovernmentForm.countDocuments(filter),
    GovernmentForm.find(filter)
      .populate('categoryId', 'name nameHi slug icon')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  sendSuccess(
    res,
    items.map((f) => ({
      ...f,
      id: f._id.toString(),
      category: f.categoryId ? { id: f.categoryId._id.toString(), name: f.categoryId.name, nameHi: f.categoryId.nameHi, slug: f.categoryId.slug } : null,
    })),
    { meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } },
  );
}));

router.get('/:idOrSlug', optionalAuth, asyncHandler(async (req, res) => {
  const key = req.params.idOrSlug;
  const isOid = /^[a-f0-9]{24}$/i.test(key);
  const form = await GovernmentForm.findOne({
    ...(isOid ? { _id: key } : { slug: key }),
    deletedAt: null,
  })
    .populate('categoryId', 'name nameHi slug')
    .populate('versions.requiredDocuments.documentTypeId')
    .lean();

  if (!form) throw AppError.notFound('Government service form not found');
  const activeVersion = form.versions?.[form.versions.length - 1] || null;
  if (activeVersion?.requiredDocuments) {
    activeVersion.requiredDocuments = activeVersion.requiredDocuments.map((rd) => ({
      isMandatory: rd.isMandatory,
      notes: rd.notes,
      documentType: rd.documentTypeId
        ? { id: rd.documentTypeId._id.toString(), name: rd.documentTypeId.name, nameHi: rd.documentTypeId.nameHi, category: rd.documentTypeId.category }
        : null,
    }));
  }

  sendSuccess(res, {
    ...form,
    id: form._id.toString(),
    category: form.categoryId ? { id: form.categoryId._id.toString(), name: form.categoryId.name, slug: form.categoryId.slug } : null,
    activeVersion,
  });
}));

router.post('/', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const created = await GovernmentForm.create({
    ...req.body,
    currentVersionNo: 1,
    versions: [{ versionNumber: 1, changeSummary: 'Initial version', fields: req.body.fields || [], requiredDocuments: req.body.requiredDocuments || [] }],
  });
  sendSuccess(res, created, { statusCode: 201 });
}));

export default router;
