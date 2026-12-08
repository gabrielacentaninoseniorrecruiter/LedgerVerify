import { GoogleGenAI, Type } from '@google/genai';
import { PDFDocument } from 'pdf-lib';
import * as XLSX from 'xlsx';
import { validatePolarLicenseKey } from './polarValidator.ts';
import {
  extractTextAndTablesFromHtml,
  parseStructuredTabularStatement,
} from './tabularParser.ts';

export interface ExtractedTransaction {
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface ExtractedStatement {
  bankName: string;
  accountMask: string;
  statementPeriod: string;
  currency: string;
  openingBalance: number;
  closingBalance: number;
  pageCount: number;
  transactions: ExtractedTransaction[];
}

export interface ExtractionRequestPayload {
  fileBase64?: string;
  textContent?: string;
  mimeType?: string;
  fileName?: string;
  licenseKey?: string;
  freePagesRemaining?: number;
}

export interface ExtractionHandlerResponse {
  statusCode: number;
  body: Record<string, unknown>;
}

type FileCategory = 'document_image' | 'delimited_text' | 'excel' | 'html';

const DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const TEXT_EXTENSIONS = new Set(['.csv', '.tsv', '.txt']);
const HTML_EXTENSIONS = new Set(['.html', '.htm']);
const EXCEL_EXTENSIONS = new Set(['.xlsx', '.xls']);
const DOCUMENT_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

function getFileExtension(fileName?: string): string {
  if (!fileName) return '';
  const idx = fileName.lastIndexOf('.');
  return idx !== -1 ? fileName.slice(idx).toLowerCase() : '';
}

function normalizeDocumentMime(rawMime: string, ext: string): string {
  const lower = rawMime.trim().toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  if (DOCUMENT_MIME_TYPES.has(lower)) return lower;
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return lower;
}

function resolveFileCategory(
  rawMime: string,
  ext: string,
): FileCategory | null {
  const lower = rawMime.trim().toLowerCase();

  if (EXCEL_EXTENSIONS.has(ext)) {
    return 'excel';
  }
  if (HTML_EXTENSIONS.has(ext) || lower === 'text/html') {
    return 'html';
  }
  if (TEXT_EXTENSIONS.has(ext)) {
    return 'delimited_text';
  }
  if (DOCUMENT_EXTENSIONS.has(ext) || DOCUMENT_MIME_TYPES.has(lower)) {
    return 'document_image';
  }
  if (
    lower === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    lower === 'application/vnd.ms-excel'
  ) {
    return ext === '.csv' ? 'delimited_text' : 'excel';
  }
  if (
    lower === 'text/csv' ||
    lower === 'application/csv' ||
    lower === 'text/tab-separated-values' ||
    lower === 'text/plain'
  ) {
    return 'delimited_text';
  }
  return null;
}

async function countDocumentPagesInMemory(
  bytes: Uint8Array,
  mimeType: string,
): Promise<number> {
  if (mimeType !== 'application/pdf') {
    return 1;
  }
  try {
    const pdfDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return Math.max(1, pdfDoc.getPageCount());
  } catch {
    return 1;
  }
}

function extractCsvFromExcelBytes(bytes: Buffer): string {
  const workbook = XLSX.read(bytes, {
    type: 'buffer',
    cellDates: false,
  });

  const sheetTexts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
    if (csv) {
      sheetTexts.push(csv);
    }
  }
  return sheetTexts.join('\n');
}

const STATEMENT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    bankName: {
      type: Type.STRING,
      description: 'Name of the bank or card issuer.',
    },
    accountMask: {
      type: Type.STRING,
      description: 'Masked account number such as •••• 4821.',
    },
    statementPeriod: {
      type: Type.STRING,
      description: 'Statement period date range.',
    },
    currency: {
      type: Type.STRING,
      description: 'Three-letter currency code such as USD, EUR, GBP.',
    },
    openingBalance: {
      type: Type.NUMBER,
      description: 'Starting balance before the first transaction.',
    },
    closingBalance: {
      type: Type.NUMBER,
      description: 'Ending balance after the last transaction.',
    },
    transactions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          date: { type: Type.STRING },
          description: { type: Type.STRING },
          debit: { type: Type.NUMBER },
          credit: { type: Type.NUMBER },
          balance: { type: Type.NUMBER },
        },
        required: ['date', 'description', 'debit', 'credit', 'balance'],
      },
    },
  },
  required: ['bankName', 'openingBalance', 'closingBalance', 'transactions'],
};

function sanitizeGeminiStatement(
  jsonText: string,
  pageCount: number,
): ExtractedStatement {
  const parsed = JSON.parse(jsonText) as Partial<ExtractedStatement>;
  const transactions: ExtractedTransaction[] = Array.isArray(parsed.transactions)
    ? parsed.transactions.map((tx) => ({
        date: typeof tx.date === 'string' ? tx.date.trim() : '',
        description:
          typeof tx.description === 'string' ? tx.description.trim() : '',
        debit: Number.isFinite(Number(tx.debit))
          ? Math.abs(Number(tx.debit))
          : 0,
        credit: Number.isFinite(Number(tx.credit))
          ? Math.abs(Number(tx.credit))
          : 0,
        balance: Number.isFinite(Number(tx.balance)) ? Number(tx.balance) : 0,
      }))
    : [];

  return {
    bankName:
      typeof parsed.bankName === 'string' && parsed.bankName.trim()
        ? parsed.bankName.trim()
        : 'Bank Statement',
    accountMask:
      typeof parsed.accountMask === 'string' ? parsed.accountMask.trim() : '',
    statementPeriod:
      typeof parsed.statementPeriod === 'string'
        ? parsed.statementPeriod.trim()
        : '',
    currency:
      typeof parsed.currency === 'string' && parsed.currency.trim()
        ? parsed.currency.trim().toUpperCase()
        : 'USD',
    openingBalance: Number.isFinite(Number(parsed.openingBalance))
      ? Number(parsed.openingBalance)
      : 0,
    closingBalance: Number.isFinite(Number(parsed.closingBalance))
      ? Number(parsed.closingBalance)
      : 0,
    pageCount,
    transactions,
  };
}

export async function processStatementInMemory(
  payload: ExtractionRequestPayload,
): Promise<ExtractionHandlerResponse> {
  const ext = getFileExtension(payload.fileName);
  const rawMime = typeof payload.mimeType === 'string' ? payload.mimeType : '';
  const category = resolveFileCategory(rawMime, ext);

  if (!category) {
    return {
      statusCode: 400,
      body: {
        error:
          'Unsupported or missing file. Upload a .csv, .tsv, .txt, .html, .xlsx, .xls, .pdf, .png, .jpg, or .webp bank statement.',
      },
    };
  }

  let rawBase64 = typeof payload.fileBase64 === 'string' ? payload.fileBase64 : '';
  let textContent =
    typeof payload.textContent === 'string' ? payload.textContent : '';

  if (rawBase64) {
    const commaIdx = rawBase64.indexOf(',');
    if (commaIdx !== -1 && rawBase64.slice(0, commaIdx).includes('base64')) {
      rawBase64 = rawBase64.slice(commaIdx + 1);
    }
  }

  let pageCount = 1;
  let mimeType = normalizeDocumentMime(rawMime, ext);
  let tabularText = '';
  let htmlPlainText = '';

  if (category === 'delimited_text' || category === 'html') {
    if (!textContent && rawBase64) {
      let decodedBuf: Buffer | null = Buffer.from(rawBase64, 'base64');
      if (decodedBuf.byteLength === 0 || decodedBuf.byteLength > MAX_BYTES) {
        decodedBuf = null;
        rawBase64 = '';
        return {
          statusCode: 400,
          body: { error: 'File must be between 1 byte and 10 MB.' },
        };
      }
      textContent = decodedBuf.toString('utf8');
      decodedBuf = null;
    }
    rawBase64 = '';

    if (!textContent.trim() || Buffer.byteLength(textContent, 'utf8') > MAX_BYTES) {
      textContent = '';
      return {
        statusCode: 400,
        body: { error: 'Statement file must be non-empty and under 10 MB.' },
      };
    }

    if (category === 'html') {
      const extracted = extractTextAndTablesFromHtml(textContent);
      tabularText = extracted.tableCsv || extracted.plainText;
      htmlPlainText = extracted.plainText;
    } else {
      tabularText = textContent;
    }
    textContent = '';
    pageCount = 1;
  } else if (category === 'excel') {
    if (!rawBase64) {
      return {
        statusCode: 400,
        body: { error: 'Missing spreadsheet file data.' },
      };
    }
    let excelBuf: Buffer | null = Buffer.from(rawBase64, 'base64');
    rawBase64 = '';
    if (excelBuf.byteLength === 0 || excelBuf.byteLength > MAX_BYTES) {
      excelBuf = null;
      return {
        statusCode: 400,
        body: { error: 'Spreadsheet must be between 1 byte and 10 MB.' },
      };
    }
    try {
      tabularText = extractCsvFromExcelBytes(excelBuf);
    } catch {
      excelBuf = null;
      return {
        statusCode: 400,
        body: {
          error:
            'Could not read this Excel file. Verify it is a valid .xlsx or .xls workbook.',
        },
      };
    }
    excelBuf = null;

    if (!tabularText.trim()) {
      return {
        statusCode: 400,
        body: { error: 'The uploaded Excel workbook contains no readable rows.' },
      };
    }
    pageCount = 1;
  } else {
    if (!rawBase64) {
      return {
        statusCode: 400,
        body: { error: 'Missing document or image file data.' },
      };
    }
    let fileBytes: Buffer | null = Buffer.from(rawBase64, 'base64');
    if (fileBytes.byteLength === 0 || fileBytes.byteLength > MAX_BYTES) {
      fileBytes = null;
      rawBase64 = '';
      return {
        statusCode: 400,
        body: {
          error: 'File must be between 1 byte and 10 MB.',
        },
      };
    }
    pageCount = await countDocumentPagesInMemory(fileBytes, mimeType);
    fileBytes = null;
  }

  const freePagesRemaining =
    typeof payload.freePagesRemaining === 'number' &&
    Number.isFinite(payload.freePagesRemaining)
      ? Math.min(5, Math.max(0, Math.floor(payload.freePagesRemaining)))
      : 0;
  const licenseKey =
    typeof payload.licenseKey === 'string' ? payload.licenseKey.trim() : '';

  let licenseUsageInfo: Record<string, unknown> | null = null;
  const requiresPaidValidation =
    Boolean(licenseKey) || pageCount > freePagesRemaining;

  if (requiresPaidValidation) {
    if (!licenseKey) {
      rawBase64 = '';
      tabularText = '';
      return {
        statusCode: 402,
        body: {
          error:
            freePagesRemaining > 0
              ? `This document has ${pageCount} page${pageCount === 1 ? '' : 's'}, which exceeds your ${freePagesRemaining} remaining free trial page${freePagesRemaining === 1 ? '' : 's'}. Enter a Polar.sh License Key to continue.`
              : 'Your 5 free trial pages have been used. Enter a Polar.sh License Key to convert additional pages.',
          code: 'TRIAL_LIMIT_REACHED',
          pageCount,
        },
      };
    }

    const polarResult = await validatePolarLicenseKey(licenseKey, pageCount);
    if (!polarResult.valid) {
      rawBase64 = '';
      tabularText = '';
      return {
        statusCode: polarResult.httpStatus ?? 403,
        body: {
          error: polarResult.error ?? 'License key validation failed.',
          code: 'LICENSE_INVALID',
          pageCount,
        },
      };
    }

    licenseUsageInfo = {
      status: polarResult.status,
      usage: polarResult.usage,
      limitUsage: polarResult.limitUsage,
      remainingUsage: polarResult.remainingUsage,
      expiresAt: polarResult.expiresAt,
    };
  }

  // For CSV, TSV, TXT, HTML, XLSX, XLS: try deterministic tabular parsing first
  if (
    category === 'delimited_text' ||
    category === 'excel' ||
    category === 'html'
  ) {
    const parsedDirect = parseStructuredTabularStatement(
      tabularText,
      payload.fileName,
      ext,
    );
    if (parsedDirect && parsedDirect.transactions.length > 0) {
      tabularText = '';
      htmlPlainText = '';
      return {
        statusCode: 200,
        body: {
          statement: parsedDirect,
          licenseUsage: licenseUsageInfo,
          zeroStorageCleared: true,
        },
      };
    }
  }
  let textForGemini = htmlPlainText || tabularText;
  tabularText = '';
  htmlPlainText = '';

  // Fallback for PDFs, images, and unstructured .txt/.csv/.html/.xlsx files -> Gemini extraction
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    rawBase64 = '';
    textForGemini = '';
    return {
      statusCode: 500,
      body: {
        error:
          'GEMINI_API_KEY is not configured on the server. Add it to your environment secrets.',
      },
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const extractionRules = `Extract all bank or card statement details and every transaction row from this statement (${pageCount} page${pageCount === 1 ? '' : 's'}).
Return strict JSON matching the schema.
Rules:
1. Order transactions chronologically from oldest to newest.
2. Normalize each transaction date to YYYY-MM-DD when the year is visible (otherwise keep MM/DD or printed format).
3. Keep descriptions clean on a single line.
4. "debit" must be a non-negative number representing withdrawals, debits, fees, or charges (0 if the row is a deposit/credit).
5. "credit" must be a non-negative number representing deposits, credits, or refunds (0 if the row is a withdrawal/debit).
6. "balance" must be the running account balance immediately after that transaction. If a row omits a printed running balance, compute it sequentially from the prior balance so every row has a numeric running balance.
7. Provide numeric "openingBalance" (balance before the first transaction) and "closingBalance" (ending balance after the last transaction).
8. Double-check every digit carefully so openingBalance - sum(debit) + sum(credit) equals closingBalance.`;

    const contents =
      category === 'document_image'
        ? {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: rawBase64,
                },
              },
              {
                text: extractionRules,
              },
            ],
          }
        : `${extractionRules}\n\nStatement text (${payload.fileName ?? 'uploaded file'}):\n${textForGemini.slice(0, 200_000)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction:
          'You are a precision financial statement extraction engine. Extract every transaction row accurately with zero hallucinated entries.',
        responseMimeType: 'application/json',
        responseSchema: STATEMENT_RESPONSE_SCHEMA,
      },
    });

    rawBase64 = '';
    textForGemini = '';

    const jsonText = (response.text ?? '').trim();
    if (!jsonText) {
      return {
        statusCode: 502,
        body: {
          error:
            'Could not extract structured data from this file. Please verify the statement formatting.',
        },
      };
    }

    const statement = sanitizeGeminiStatement(jsonText, pageCount);

    return {
      statusCode: 200,
      body: {
        statement,
        licenseUsage: licenseUsageInfo,
        zeroStorageCleared: true,
      },
    };
  } catch (err) {
    rawBase64 = '';
    textForGemini = '';
    const message =
      err instanceof Error ? err.message : 'Statement extraction failed.';
    return {
      statusCode: 500,
      body: {
        error: message,
      },
    };
  }
}
