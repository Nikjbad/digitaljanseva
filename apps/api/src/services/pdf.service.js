import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

function clean(text) {
  return String(text ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
    .trim();
}

function wrapText(text, maxChars) {
  const words = clean(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim();
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : ['-'];
}

export async function generateApplicationPdf(input) {
  const doc = await PDFDocument.create();
  doc.setTitle(`DigitalJanSeva Application - ${input.applicationNumber}`);
  doc.setAuthor('DigitalJanSeva');

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const brand = rgb(0.09, 0.42, 0.31);
  const mint = rgb(0.86, 0.94, 0.9);
  const ink = rgb(0.09, 0.09, 0.09);
  const muted = rgb(0.4, 0.4, 0.4);
  const border = rgb(0.88, 0.89, 0.91);

  const W = 595.28;
  const H = 841.89;
  const M = 42;
  const CW = W - M * 2;
  let page = doc.addPage([W, H]);
  let y = H - M;

  const ensure = (need) => {
    if (y - need < M + 40) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };

  page.drawRectangle({ x: M, y: y - 60, width: CW, height: 60, color: brand });
  page.drawText('DIGITALJANSEVA', { x: M + 16, y: y - 24, size: 17, font: bold, color: rgb(1, 1, 1) });
  page.drawText("India's Unified Digital Citizen Service Platform", { x: M + 16, y: y - 40, size: 9, font: regular, color: mint });
  page.drawText(`Ref: ${clean(input.applicationNumber)}`, { x: W - M - 190, y: y - 26, size: 10, font: bold, color: rgb(1, 1, 1) });
  page.drawText(`Schema v${input.versionNumber} | ${new Date().toISOString().slice(0, 10)}`, { x: W - M - 190, y: y - 41, size: 8.5, font: regular, color: mint });
  y -= 78;

  page.drawRectangle({ x: M, y: y - 34, width: CW, height: 34, color: mint, borderColor: brand, borderWidth: 0.75 });
  page.drawText('IMPORTANT: This PDF is PREPARED on DigitalJanSeva. It is NOT yet submitted to any government portal.', { x: M + 10, y: y - 14, size: 8, font: bold, color: brand });
  page.drawText('Verify all entries and submit on the official government website or authorized Jan Seva Kendra.', { x: M + 10, y: y - 26, size: 7.5, font: regular, color: ink });
  y -= 50;

  page.drawText(clean(input.formTitle), { x: M, y, size: 14, font: bold, color: ink });
  y -= 16;
  page.drawText(clean(`Department: ${input.department} | Level: ${input.governmentLevel}${input.state ? ` (${input.state})` : ''}`), { x: M, y, size: 8.5, font: regular, color: muted });
  y -= 13;
  page.drawText(clean(`Applicant: ${input.applicantName} (${input.applicantEmail})`), { x: M, y, size: 8.5, font: regular, color: muted });
  if (input.officialUrl) {
    y -= 12;
    page.drawText(clean(`Official Portal: ${input.officialUrl}`), { x: M, y, size: 8, font: regular, color: brand });
  }
  y -= 20;

  const grouped = new Map();
  for (const f of input.fields) {
    if (!grouped.has(f.section)) grouped.set(f.section, []);
    grouped.get(f.section).push(f);
  }

  for (const [section, fields] of grouped.entries()) {
    ensure(46);
    page.drawText(clean(section.toUpperCase()), { x: M, y, size: 9.5, font: bold, color: brand });
    y -= 14;
    for (const f of fields) {
      const lines = wrapText(f.value || '-', 54);
      const rh = Math.max(20, lines.length * 12 + 8);
      ensure(rh + 4);
      page.drawRectangle({ x: M, y: y - rh + 4, width: CW, height: rh, borderColor: border, borderWidth: 0.5 });
      page.drawText(clean(f.label).slice(0, 38), { x: M + 8, y: y - 10, size: 8.5, font: bold, color: ink });
      lines.forEach((line, i) => page.drawText(line, { x: M + 215, y: y - 10 - i * 12, size: 8.5, font: regular, color: ink }));
      page.drawText(f.confirmed ? 'OK' : 'REVIEW', { x: W - M - 40, y: y - 10, size: 7, font: bold, color: f.confirmed ? brand : muted });
      y -= rh;
    }
    y -= 14;
  }

  if (input.requiredDocuments?.length) {
    ensure(54);
    page.drawText('DOCUMENT CHECKLIST', { x: M, y, size: 9.5, font: bold, color: brand });
    y -= 16;
    for (const d of input.requiredDocuments) {
      ensure(18);
      const tag = d.uploaded ? '[UPLOADED]' : d.mandatory ? '[MISSING]' : '[OPTIONAL]';
      page.drawText(clean(`${tag}  ${d.name}`), { x: M + 6, y, size: 8.5, font: regular, color: d.uploaded ? brand : ink });
      y -= 14;
    }
    y -= 16;
  }

  ensure(70);
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.75, color: border });
  y -= 16;
  page.drawText('APPLICANT DECLARATION', { x: M, y, size: 9, font: bold, color: brand });
  y -= 13;
  page.drawText('I confirm that all details above have been reviewed by me and are accurate to the best of my knowledge.', { x: M, y, size: 8, font: regular, color: muted });
  y -= 30;
  page.drawLine({ start: { x: M, y }, end: { x: M + 160, y }, thickness: 0.75, color: muted });
  page.drawLine({ start: { x: W - M - 120, y }, end: { x: W - M, y }, thickness: 0.75, color: muted });
  y -= 11;
  page.drawText('Applicant Signature', { x: M, y, size: 8, font: regular, color: muted });
  page.drawText('Date', { x: W - M - 120, y, size: 8, font: regular, color: muted });

  doc.getPages().forEach((p, idx, all) => {
    p.drawText(`DigitalJanSeva | ${clean(input.applicationNumber)} | Page ${idx + 1} of ${all.length}`, { x: M, y: 20, size: 7.5, font: regular, color: muted });
  });

  return Buffer.from(await doc.save());
}
