import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptBuffer, decryptBuffer, signDownloadToken, verifyDownloadToken, generateNumericOtp, sha256 } from '../src/utils/crypto.js';
import { chunkTextForRag, scoreChunkRelevance } from '../src/services/ai.service.js';
import { generateApplicationPdf } from '../src/services/pdf.service.js';

test('AES-256-GCM encryption/decryption roundtrip', () => {
  const plain = Buffer.from('Citizen document test data');
  const { encrypted, iv, authTag } = encryptBuffer(plain);
  assert.equal(encrypted.equals(plain), false);
  assert.equal(decryptBuffer(encrypted, iv, authTag).toString('utf8'), plain.toString('utf8'));
});

test('Signed download tokens verify valid and reject expired/tampered', () => {
  const token = signDownloadToken({ documentId: 'abc', actorId: 'u1', expiresAt: Date.now() + 60000 });
  assert.equal(verifyDownloadToken(token)?.documentId, 'abc');
  assert.equal(verifyDownloadToken(`${token}bad`), null);
  const expired = signDownloadToken({ documentId: 'abc', actorId: 'u1', expiresAt: Date.now() - 100 });
  assert.equal(verifyDownloadToken(expired), null);
});

test('OTP and SHA-256 generation', () => {
  assert.match(generateNumericOtp(6), /^\d{6}$/);
  assert.equal(sha256('jansathi').length, 64);
});

test('RAG chunking and relevance scoring', () => {
  const chunks = chunkTextForRag('Scholarship document checklist. '.repeat(35), 250, 40);
  assert.ok(chunks.length > 2);
  const high = scoreChunkRelevance('PAN card documents', 'Aadhaar, photo and signature for Form 49A PAN card', 'PAN Card Guide');
  const low = scoreChunkRelevance('PAN card documents', 'Khatauni land record for farmers', 'PM-KISAN');
  assert.ok(high > low);
});

test('PDF generation produces valid A4 PDF buffer', async () => {
  const buf = await generateApplicationPdf({
    applicationNumber: 'JS-2026-TEST01',
    formTitle: 'New PAN Card Application (Form 49A)',
    department: 'Income Tax Department',
    governmentLevel: 'CENTRAL',
    versionNumber: 1,
    officialUrl: 'https://www.onlineservices.nsdl.com/',
    applicantName: 'Test Citizen',
    applicantEmail: 'test@jansathi.local',
    fields: [{ section: 'Personal', label: 'Full Name', value: 'Test Citizen', confirmed: true }],
    requiredDocuments: [{ name: 'Aadhaar Card', mandatory: true, uploaded: true }],
  });
  assert.equal(buf.slice(0, 4).toString('utf8'), '%PDF');
  assert.ok(buf.length > 1000);
});
