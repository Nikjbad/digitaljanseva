import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from './mongoose.js';
import {
  Coupon,
  DocumentType,
  FormCategory,
  GovernmentForm,
  KnowledgeDocument,
  Operator,
  User,
} from './models.js';
import { chunkTextForRag } from '../services/ai.service.js';
import {
  CATEGORIES_CATALOG,
  DOCUMENT_TYPES_CATALOG,
  SERVICES_CATALOG,
} from './servicesCatalog.js';

async function seed() {
  await connectDatabase();
  console.log(`Seeding DigitalJanSeva MongoDB (${SERVICES_CATALOG.length} services)...`);

  // 1. Document Types
  const dtMap = new Map();
  for (const dt of DOCUMENT_TYPES_CATALOG) {
    const rec = await DocumentType.findOneAndUpdate({ code: dt.code }, dt, { upsert: true, new: true });
    dtMap.set(dt.code, rec._id);
  }

  // 2. Categories (12 categories)
  const catMap = new Map();
  for (const c of CATEGORIES_CATALOG) {
    const rec = await FormCategory.findOneAndUpdate({ slug: c.slug }, c, { upsert: true, new: true });
    catMap.set(c.slug, rec._id);
  }

  // 3. Remove any legacy slug collisions if needed and bulk upsert all 165 services
  const bulkOps = SERVICES_CATALOG.map((s) => {
    const reqDocs = s.reqDocs
      .map((code) => ({ documentTypeId: dtMap.get(code), isMandatory: true }))
      .filter((d) => Boolean(d.documentTypeId));

    return {
      updateOne: {
        filter: { slug: s.slug },
        update: {
          $set: {
            title: s.title,
            titleHi: s.titleHi,
            shortDescription: s.shortDescription,
            description: s.description,
            categoryId: catMap.get(s.categorySlug),
            governmentLevel: s.governmentLevel,
            state: s.state,
            department: s.department,
            officialUrl: s.officialUrl,
            govtFee: s.govtFee,
            serviceCharge: s.serviceCharge,
            eligibilityRules: s.eligibilityRules,
            instructions: s.instructions,
            status: 'PUBLISHED',
            isPopular: s.isPopular,
            currentVersionNo: 1,
            versions: [
              {
                versionNumber: 1,
                changeSummary: 'Verified DigitalJanSeva catalog',
                fields: s.fields,
                requiredDocuments: reqDocs,
                publishedAt: new Date(),
              },
            ],
            lastVerifiedAt: new Date(),
            deletedAt: null,
          },
        },
        upsert: true,
      },
    };
  });

  const bulkResult = await GovernmentForm.bulkWrite(bulkOps);
  // Ensure no legacy document in MongoDB has a zero DigitalJanSeva service charge
  await GovernmentForm.updateMany(
    { $or: [{ serviceCharge: { $lte: 0 } }, { serviceCharge: null }] },
    { $set: { serviceCharge: 49 } },
  );
  const totalPublished = await GovernmentForm.countDocuments({ status: 'PUBLISHED', deletedAt: null });
  console.log(`Services synced: matched=${bulkResult.matchedCount}, upserted=${bulkResult.upsertedCount}, total published=${totalPublished}`);

  // 4. Demo Accounts (DEV ONLY — change/remove before real public launch)
  const pwHash = await bcrypt.hash('DigitalJanSeva@123', 10);
  await User.findOneAndUpdate(
    { email: 'admin@digitaljanseva.local' },
    { fullName: 'DigitalJanSeva Admin', passwordHash: pwHash, roles: ['SUPER_ADMIN', 'ADMIN'], emailVerified: true, status: 'ACTIVE' },
    { upsert: true, new: true },
  );

  const opUser = await User.findOneAndUpdate(
    { email: 'operator@digitaljanseva.local' },
    { fullName: 'Ramesh Verma (Demo Operator)', passwordHash: pwHash, roles: ['OPERATOR'], emailVerified: true, status: 'ACTIVE' },
    { upsert: true, new: true },
  );

  await Operator.findOneAndUpdate(
    { userId: opUser._id },
    {
      businessName: 'Verma Digital Jan Seva Kendra',
      registrationCode: 'DJS-DEMO-001',
      status: 'APPROVED',
      commissionPercent: 15,
      state: 'Uttar Pradesh',
      district: 'Lucknow',
      approvedAt: new Date(),
    },
    { upsert: true, new: true },
  );

  await User.findOneAndUpdate(
    { email: 'citizen@digitaljanseva.local' },
    {
      fullName: 'Priya Sharma (Demo Citizen)',
      passwordHash: pwHash,
      roles: ['USER'],
      emailVerified: true,
      status: 'ACTIVE',
      profile: {
        fatherName: 'Rajesh Sharma',
        motherName: 'Sunita Sharma',
        dateOfBirth: '2001-05-14',
        gender: 'FEMALE',
        category: 'OBC',
        addressLine1: 'House 42, Sector 12',
        state: 'Uttar Pradesh',
        district: 'Prayagraj',
        pinCode: '211001',
      },
    },
    { upsert: true, new: true },
  );

  // 5. Verified RAG Knowledge Base Articles
  const kbItems = [
    {
      title: 'About DigitalJanSeva Platform',
      category: 'Platform Guide',
      sourceUrl: 'https://services.india.gov.in/',
      content: 'DigitalJanSeva brings 160+ Indian Central and State government services into one simple bilingual platform. Citizens can browse schemes, store private documents (ImageKit signed URLs), auto-fill draft forms, and download print-ready A4 PDF checklists. DigitalJanSeva does NOT automatically submit forms to external government portals.',
    },
    {
      title: 'PAN Card & Aadhaar Services Guide',
      category: 'Identity',
      sourceUrl: 'https://myaadhaar.uidai.gov.in/',
      content: 'For PAN Card Form 49A, instant e-PAN, or Aadhaar updates, always match spelling of your name, father name, and date of birth across documents. Official portals: Protean (NSDL), incometax.gov.in, and myaadhaar.uidai.gov.in.',
    },
    {
      title: 'Ayushman Bharat PM-JAY & ABHA Health Card',
      category: 'Health',
      sourceUrl: 'https://beneficiary.nha.gov.in/',
      content: 'Eligible families and senior citizens (70+) can check status and prepare documents for Ayushman Bharat PM-JAY / Vay Vandana Card using Aadhaar and Ration Card via beneficiary.nha.gov.in. ABHA Health ID is free at abha.abdm.gov.in.',
    },
    {
      title: 'Scholarship & Student Services (NSP, UP, Bihar, MahaDBT)',
      category: 'Scholarships',
      sourceUrl: 'https://scholarships.gov.in/',
      content: 'Keep Aadhaar Card, previous marksheet, Income Certificate, Caste Certificate (if OBC/SC/ST), and Aadhaar-seeded Bank Passbook ready for scholarships. Also create your free DigiLocker and APAAR/ABC ID.',
    },
    {
      title: 'PM-KISAN, Udyam MSME & PM Surya Ghar Schemes',
      category: 'Welfare Schemes',
      sourceUrl: 'https://www.india.gov.in/',
      content: 'Farmers can prepare PM-KISAN, PMFBY, and KCC checklists (pmkisan.gov.in, pmfby.gov.in). Small businesses can register Udyam MSME at udyamregistration.gov.in. Rooftop solar subsidies are available on pmsuryaghar.gov.in.',
    },
    {
      title: 'UP CM Kamal Yojana (Mukhyamantri Karmasheel Atmanirbhar Mahila Labh Yojana)',
      category: 'Women & Child Welfare',
      sourceUrl: 'https://cmkamal.up.gov.in/',
      content: 'UP CM Kamal Yojana supports women entrepreneurs aged 18–60 years in Uttar Pradesh via cmkamal.up.gov.in. Applicants should prepare Aadhaar Card (mobile-linked), UP Family ID, Voter ID (EPIC) or Form-6 reference, Bank Passbook, and Passport Photograph. Verify latest grant installments and loan terms directly on cmkamal.up.gov.in.',
    },
  ];

  for (const kb of kbItems) {
    const chunks = chunkTextForRag(kb.content).map((c, idx) => ({ chunkIndex: idx, content: c }));
    await KnowledgeDocument.findOneAndUpdate(
      { title: kb.title },
      { ...kb, chunks, isVerified: true, lastVerifiedAt: new Date() },
      { upsert: true },
    );
  }

  await Coupon.findOneAndUpdate(
    { code: 'WELCOME20' },
    { description: '20% off assistance fee', discountType: 'PERCENT', discountValue: 20, maxDiscount: 25, isActive: true },
    { upsert: true },
  );

  console.log('Seed complete! Demo accounts:');
  console.log('  Admin:    admin@digitaljanseva.local    / DigitalJanSeva@123');
  console.log('  Operator: operator@digitaljanseva.local / DigitalJanSeva@123');
  console.log('  Citizen:  citizen@digitaljanseva.local  / DigitalJanSeva@123');
  await disconnectDatabase();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
