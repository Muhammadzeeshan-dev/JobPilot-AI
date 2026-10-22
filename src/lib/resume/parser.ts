import { inflateRawSync, inflateSync } from 'node:zlib';

export const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Strips directory traversal sequences and unsafe characters from filenames.
 */
export function sanitizeResumeFileName(fileName: string): string {
  return fileName
    .replace(/^.*[\\/]/, '') // Strip directory paths
    .replace(/[^a-zA-Z0-9._-]/g, '_') // Replace non-alphanumeric chars
    .slice(0, 100);
}

/**
 * Extracts plain text from DOCX (PKZip XML) buffer using Node's built-in zlib.
 */
export function extractTextFromDocx(buffer: Buffer): string {
  // Find local file headers (0x04034b50 -> 'PK\x03\x04')
  let offset = 0;
  const len = buffer.length;

  while (offset < len - 30) {
    if (
      buffer[offset] === 0x50 &&
      buffer[offset + 1] === 0x4b &&
      buffer[offset + 2] === 0x03 &&
      buffer[offset + 3] === 0x04
    ) {
      const compressionMethod = buffer.readUInt16LE(offset + 8);
      const compressedSize = buffer.readUInt32LE(offset + 18);
      const fileNameLen = buffer.readUInt16LE(offset + 26);
      const extraFieldLen = buffer.readUInt16LE(offset + 28);

      const fileNameStart = offset + 30;
      const fileName = buffer.toString('utf-8', fileNameStart, fileNameStart + fileNameLen);
      const dataStart = fileNameStart + fileNameLen + extraFieldLen;

      if (fileName === 'word/document.xml' && dataStart + compressedSize <= len) {
        const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);
        let xmlContent: string;

        if (compressionMethod === 8) {
          // DEFLATE
          const decompressed = inflateRawSync(compressedData);
          xmlContent = decompressed.toString('utf-8');
        } else if (compressionMethod === 0) {
          // Stored uncompressed
          xmlContent = compressedData.toString('utf-8');
        } else {
          xmlContent = '';
        }

        // Convert <w:p> to newlines and extract all <w:t> text nodes
        return xmlContent
          .replace(/<\/w:p>/gi, '\n')
          .replace(/<w:br[^>]*>/gi, '\n')
          .replace(/<w:tab[^>]*>/gi, '\t')
          .replace(/<w:t[^>]*>(.*?)<\/w:t>/gi, '$1')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .trim();
      }

      // Advance
      offset = dataStart + compressedSize;
    } else {
      offset++;
    }
  }

  // Fallback: search for XML patterns in raw buffer if zip index was fragmented
  const str = buffer.toString('latin1');
  const docXmlIndex = str.indexOf('word/document.xml');
  if (docXmlIndex !== -1) {
    try {
      const slice = buffer.subarray(Math.max(0, docXmlIndex - 30));
      const textMatches = slice.toString('utf-8').match(/<w:t[^>]*>(.*?)<\/w:t>/gi);
      if (textMatches && textMatches.length > 0) {
        return textMatches
          .map((m) => m.replace(/<[^>]+>/g, ''))
          .join(' ')
          .trim();
      }
    } catch {
      // Ignore fallback error
    }
  }

  return '';
}

/**
 * Extracts plain text from PDF buffer by decompressing FlateDecode streams
 * and parsing text drawing operators (Tj, TJ, ').
 */
export function extractTextFromPdf(buffer: Buffer): string {
  const textChunks: string[] = [];
  const rawString = buffer.toString('latin1');

  // Find all streams: stream ... endstream
  const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(rawString)) !== null) {
    const streamContent = match[1];
    const streamBuffer = Buffer.from(streamContent, 'latin1');

    let decompressed: Buffer | null = null;
    try {
      decompressed = inflateSync(streamBuffer);
    } catch {
      try {
        decompressed = inflateRawSync(streamBuffer);
      } catch {
        // Not a compressed stream or not deflate; check as raw text
        decompressed = streamBuffer;
      }
    }

    if (decompressed) {
      const decompStr = decompressed.toString('latin1');

      // Look for text operators between BT and ET
      const btEtRegex = /BT[\s\S]*?ET/g;
      let btMatch: RegExpExecArray | null;

      while ((btMatch = btEtRegex.exec(decompStr)) !== null) {
        const block = btMatch[0];

        // 1. (Text) Tj or (Text) '
        const tjRegex = /\(([\s\S]*?)\)\s*(?:Tj|'|")/g;
        let tjMatch: RegExpExecArray | null;
        while ((tjMatch = tjRegex.exec(block)) !== null) {
          textChunks.push(unescapePdfString(tjMatch[1]));
        }

        // 2. [(T1) 120 (T2)] TJ
        const arrayTjRegex = /\[([\s\S]*?)\]\s*TJ/g;
        let arrayMatch: RegExpExecArray | null;
        while ((arrayMatch = arrayTjRegex.exec(block)) !== null) {
          const inner = arrayMatch[1];
          const partRegex = /\(([\s\S]*?)\)/g;
          let partMatch: RegExpExecArray | null;
          const subParts: string[] = [];
          while ((partMatch = partRegex.exec(inner)) !== null) {
            subParts.push(unescapePdfString(partMatch[1]));
          }
          if (subParts.length > 0) {
            textChunks.push(subParts.join(''));
          }
        }
      }
    }
  }

  // If no streams yielded text, scan for raw parentheses text strings as fallback
  if (textChunks.length === 0) {
    const rawTjRegex = /\(([\w\s.,@:;/\-+_]{3,100})\)\s*(?:Tj|'|")/g;
    let rMatch: RegExpExecArray | null;
    while ((rMatch = rawTjRegex.exec(rawString)) !== null) {
      textChunks.push(unescapePdfString(rMatch[1]));
    }
  }

  return textChunks.join('\n').replace(/[\r\n]{2,}/g, '\n').trim();
}

/**
 * Decodes standard PDF literal string escape characters.
 */
function unescapePdfString(str: string): string {
  return str
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\b/g, '\b')
    .replace(/\\f/g, '\f')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

/**
 * Securely extracts text from untrusted resume documents (PDF, DOCX, TXT/MD).
 * Enforces size limits and safe in-memory execution.
 */
export async function extractTextFromResume(
  fileBuffer: Buffer | Uint8Array,
  fileName: string
): Promise<{ text: string; format: 'pdf' | 'docx' | 'text'; sizeBytes: number }> {
  const buf = Buffer.isBuffer(fileBuffer) ? fileBuffer : Buffer.from(fileBuffer);

  // 1. File size safety limit
  if (buf.length > MAX_RESUME_SIZE_BYTES) {
    throw new Error(
      `Resume file exceeds maximum allowed limit of 5 MB (received ${(
        buf.length /
        (1024 * 1024)
      ).toFixed(2)} MB)`
    );
  }

  if (buf.length === 0) {
    throw new Error('Uploaded file is empty (0 bytes).');
  }

  const nameLower = fileName.toLowerCase();

  // 2. Identify by magic bytes and extension
  const isPdf =
    buf.subarray(0, 4).toString('latin1') === '%PDF' || nameLower.endsWith('.pdf');
  const isDocx =
    (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) ||
    nameLower.endsWith('.docx');

  let text = '';
  let format: 'pdf' | 'docx' | 'text';

  if (isDocx) {
    format = 'docx';
    text = extractTextFromDocx(buf);
  } else if (isPdf) {
    format = 'pdf';
    text = extractTextFromPdf(buf);
  } else {
    // Plain text / Markdown
    format = 'text';
    text = buf.toString('utf-8').trim();
  }

  return {
    text: text.trim(),
    format,
    sizeBytes: buf.length,
  };
}
