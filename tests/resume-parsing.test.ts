import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, deflateSync } from 'node:zlib';
import {
  extractTextFromResume,
  sanitizeResumeFileName,
  MAX_RESUME_SIZE_BYTES,
} from '../src/lib/resume/parser.ts';
import { extractCandidateProfileFromText } from '../src/lib/resume/extractor.ts';

test('Resume Security: Enforces 5MB maximum file size limit', async () => {
  const oversizedBuffer = Buffer.alloc(MAX_RESUME_SIZE_BYTES + 1024);

  await assert.rejects(
    async () => {
      await extractTextFromResume(oversizedBuffer, 'huge_resume.pdf');
    },
    {
      name: 'Error',
      message: /exceeds maximum allowed limit of 5 MB/i,
    }
  );
});

test('Resume Security: Rejects empty (0-byte) files cleanly', async () => {
  const emptyBuffer = Buffer.alloc(0);

  await assert.rejects(
    async () => {
      await extractTextFromResume(emptyBuffer, 'empty.pdf');
    },
    {
      name: 'Error',
      message: /file is empty/i,
    }
  );
});

test('Resume Security: sanitizeResumeFileName strips directory traversal and dangerous characters', () => {
  assert.equal(sanitizeResumeFileName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeResumeFileName('C:\\Windows\\System32\\cmd.exe'), 'cmd.exe');
  assert.equal(sanitizeResumeFileName('my resume (v1) #2?.pdf'), 'my_resume__v1___2_.pdf');
});

test('Resume Parser: Extracts text accurately from in-memory plain text / markdown files', async () => {
  const rawContent = `
Muhammad Zeeshan
muhammad.zeeshan@example.com | +92 300 1234567 | Lahore, Pakistan
Full Stack Developer | React, TypeScript, Next.js, Node.js

EDUCATION:
BS in Computer Science, Fast NUCES (2020 - 2024)

TECHNICAL SKILLS:
Frontend: React, Next.js, TypeScript, Tailwind, Redux, HTML, CSS
Backend: Node.js, Express, PostgreSQL, MongoDB, REST, GraphQL
Tools: Git, Docker, Linux, CI/CD

EXPERIENCE:
Software Engineer at CloudTech (2022 - Present)
- Developed scalable microservices with Node.js and PostgreSQL.
- Built responsive UI dashboards with React and TypeScript.
`;

  const buffer = Buffer.from(rawContent, 'utf-8');
  const result = await extractTextFromResume(buffer, 'resume.txt');

  assert.equal(result.format, 'text');
  assert.ok(result.text.includes('Muhammad Zeeshan'));
  assert.ok(result.text.includes('muhammad.zeeshan@example.com'));
  assert.ok(result.text.includes('BS in Computer Science'));
});

test('Resume Parser: Extracts text accurately from real in-memory DOCX (PKZip XML)', async () => {
  // Synthesize a valid DOCX zip archive containing word/document.xml
  const xmlContent = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Ayesha Khan</w:t></w:r></w:p>
    <w:p><w:r><w:t>ayesha.khan@example.com</w:t></w:r></w:p>
    <w:p><w:r><w:t>Frontend Engineer with 3+ years of experience in React, Next.js, and TypeScript.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Education: Bachelor of Science in Software Engineering</w:t></w:r></w:p>
  </w:body>
</w:document>`;

  const xmlBuffer = Buffer.from(xmlContent, 'utf-8');
  const compressedXml = deflateRawSync(xmlBuffer);

  const fileName = 'word/document.xml';
  const fileNameBuffer = Buffer.from(fileName, 'utf-8');

  // Construct PKZip local file header
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0); // PK\x03\x04
  header.writeUInt16LE(20, 4); // version needed
  header.writeUInt16LE(0, 6); // flags
  header.writeUInt16LE(8, 8); // compression method (8 = deflate)
  header.writeUInt16LE(0, 10); // time
  header.writeUInt16LE(0, 12); // date
  header.writeUInt32LE(0, 14); // crc32 (dummy)
  header.writeUInt32LE(compressedXml.length, 18); // compressed size
  header.writeUInt32LE(xmlBuffer.length, 22); // uncompressed size
  header.writeUInt16LE(fileNameBuffer.length, 26); // file name length
  header.writeUInt16LE(0, 28); // extra field length

  const docxBuffer = Buffer.concat([header, fileNameBuffer, compressedXml]);

  const result = await extractTextFromResume(docxBuffer, 'ayesha_resume.docx');

  assert.equal(result.format, 'docx');
  assert.ok(result.text.includes('Ayesha Khan'));
  assert.ok(result.text.includes('ayesha.khan@example.com'));
  assert.ok(result.text.includes('Frontend Engineer'));
  assert.ok(result.text.includes('React'));
});

test('Resume Parser: Extracts text accurately from in-memory PDF streams', async () => {
  // Construct a minimal valid PDF with a compressed text stream
  const textStream = `
BT
/F1 12 Tf
72 712 Td
(Muhammad Bilal) Tj
0 -20 Td
(bilal@example.com) Tj
0 -20 Td
[(Backend Engineer ) -10 (specializing in Python, PostgreSQL, and Docker)] TJ
ET
`;
  const compressedStream = deflateSync(Buffer.from(textStream, 'latin1'));

  const pdfString = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /Contents 4 0 R >>
endobj
4 0 obj
<< /Length ${compressedStream.length} /Filter /FlateDecode >>
stream
${compressedStream.toString('latin1')}
endstream
endobj
xref
0 5
trailer
<< /Root 1 0 R >>
%%EOF`;

  const pdfBuffer = Buffer.from(pdfString, 'latin1');
  const result = await extractTextFromResume(pdfBuffer, 'bilal_resume.pdf');

  assert.equal(result.format, 'pdf');
  assert.ok(result.text.includes('Muhammad Bilal'));
  assert.ok(result.text.includes('bilal@example.com'));
  assert.ok(result.text.includes('Backend Engineer'));
  assert.ok(result.text.includes('Python'));
});

test('Candidate Extractor: Correctly parses candidate attributes and assigns honest confidence scores', () => {
  const sampleText = `
Zeeshan Tariq
zeeshan.tariq@gmail.com
+92 321 9876543
Full Stack Engineer | React & Node.js

Summary:
Energetic Software Engineer with 4 years of experience building scalable applications.

Education:
Bachelor of Science in Computer Science - 2021

Core Skills:
React, TypeScript, Next.js, Node.js, Express, PostgreSQL, MongoDB, Docker, Git, REST API, Tailwind
`;

  const extracted = extractCandidateProfileFromText(sampleText, 'resume.pdf', 1024);

  assert.equal(extracted.fullName, 'Zeeshan Tariq');
  assert.equal(extracted.confidence.name, 'confirmed');

  assert.equal(extracted.email, 'zeeshan.tariq@gmail.com');
  assert.equal(extracted.confidence.email, 'confirmed');

  assert.equal(extracted.experienceYears, 4);
  assert.equal(extracted.confidence.experience, 'confirmed');

  assert.ok(extracted.skills.includes('React'));
  assert.ok(extracted.skills.includes('TypeScript'));
  assert.ok(extracted.skills.includes('PostgreSQL'));
  assert.ok(extracted.skills.includes('Docker'));
  assert.equal(extracted.confidence.skills, 'confirmed');

  assert.ok(extracted.education?.includes('Bachelor of Science in Computer Science'));
  assert.equal(extracted.confidence.education, 'confirmed');
});

test('Candidate Extractor: Assigns needs_review / low when information is missing instead of fabricating', () => {
  const sparseText = `
Document with minimal notes.
No name or email provided.
Random notes about project management.
`;

  const extracted = extractCandidateProfileFromText(sparseText, 'sparse.txt', 80);

  // Email was not found
  assert.equal(extracted.email, undefined);
  assert.equal(extracted.confidence.email, 'low');

  // Education was not found
  assert.equal(extracted.education, undefined);
  assert.equal(extracted.confidence.education, 'low');

  // Skills: zero found
  assert.equal(extracted.skills.length, 0);
  assert.equal(extracted.confidence.skills, 'low');

  // Name flagged as needs_review because no clear name line was found
  assert.equal(extracted.confidence.name, 'needs_review');
});
