import type {
  ExtractedStatement,
  ExtractedTransaction,
} from './statementExtractor.ts';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseMoney(raw: string | undefined): number | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned === '--') {
    return null;
  }

  let negative = false;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    negative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (cleaned.endsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(0, -1).trim();
  }
  if (cleaned.startsWith('-')) {
    negative = !negative;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).trim();
  }

  // Remove currency symbols, spaces, and thousands commas
  cleaned = cleaned.replace(/[$€£¥₹,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num)) return null;
  return round2(negative ? -num : num);
}

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function detectDelimiter(text: string, hintExt?: string): string {
  if (hintExt === '.tsv') return '\t';
  const sampleLines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 20);

  const candidates = ['\t', ',', ';', '|'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => parseCsvRows(line, delim)[0]?.length ?? 1);
    const multiColLines = counts.filter((c) => c >= 2);
    if (multiColLines.length === 0) continue;

    // Reward consistency and breadth of column count
    const freq = new Map<number, number>();
    for (const c of multiColLines) {
      freq.set(c, (freq.get(c) ?? 0) + 1);
    }
    const maxConsistency = Math.max(...freq.values());
    const score = maxConsistency * 10 + multiColLines.length;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9\s/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ColumnMap {
  dateIdx: number;
  descIdx: number;
  payeeIdx: number;
  debitIdx: number;
  creditIdx: number;
  amountIdx: number;
  typeIdx: number;
  balanceIdx: number;
}

function matchColumns(headerRow: string[]): ColumnMap | null {
  const norm = headerRow.map(normalizeHeader);

  const findIdx = (patterns: RegExp[]): number => {
    for (const pattern of patterns) {
      const idx = norm.findIndex((h) => pattern.test(h));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const dateIdx = findIdx([
    /^(trans(action)?\s*)?date$/,
    /^post(ed|ing)?\s*date$/,
    /^value\s*date$/,
    /date/,
  ]);

  const descIdx = findIdx([
    /^description$/,
    /^memo$/,
    /^details?$/,
    /^narrative$/,
    /^particulars$/,
    /^transaction\s*description$/,
    /description|memo|narrative|details/,
  ]);

  const payeeIdx = findIdx([/^payee$/, /^merchant$/, /^name$/]);

  const debitIdx = findIdx([
    /^withdrawal(\s*debit)?$/,
    /^debit(\s*amount)?$/,
    /^withdrawals?$/,
    /^paid\s*out$/,
    /^money\s*out$/,
    /^outflow$/,
    /^dr$/,
    /debit|withdrawal/,
  ]);

  const creditIdx = findIdx([
    /^deposit(\s*credit)?$/,
    /^credit(\s*amount)?$/,
    /^deposits?$/,
    /^paid\s*in$/,
    /^money\s*in$/,
    /^inflow$/,
    /^cr$/,
    /credit|deposit/,
  ]);

  const amountIdx = findIdx([
    /^amount$/,
    /^transaction\s*amount$/,
    /^net(\s*amount)?$/,
    /^value$/,
    /amount/,
  ]);

  const typeIdx = findIdx([/^type$/, /^dr\s*cr$/, /^transaction\s*type$/]);

  const balanceIdx = findIdx([
    /^running\s*bal(ance)?$/,
    /^balance$/,
    /^ending\s*balance$/,
    /balance|\bbal\b/,
  ]);

  const hasFinancialCol =
    debitIdx !== -1 || creditIdx !== -1 || amountIdx !== -1;

  if (dateIdx === -1 || !hasFinancialCol) {
    return null;
  }

  return {
    dateIdx,
    descIdx: descIdx !== -1 ? descIdx : payeeIdx,
    payeeIdx,
    debitIdx,
    creditIdx,
    amountIdx,
    typeIdx,
    balanceIdx,
  };
}

function tryNormalizeDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const slashMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    const [, a, b, y] = slashMatch;
    const year = y.length === 2 ? `20${y}` : y;
    const mNum = Number.parseInt(a, 10);
    const dNum = Number.parseInt(b, 10);
    // Keep YYYY-MM-DD if clearly MM/DD/YYYY (month <= 12)
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${year}-${a.padStart(2, '0')}-${b.padStart(2, '0')}`;
    }
  }
  return s;
}

function isLikelyDateCell(raw: string): boolean {
  const s = raw.trim();
  if (!s || s.length > 32) return false;
  return (
    /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s) ||
    /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(s) ||
    /^[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4}/.test(s) ||
    /^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}/.test(s)
  );
}

export function parseStructuredTabularStatement(
  textContent: string,
  fileName?: string,
  hintExt?: string,
): ExtractedStatement | null {
  const delimiter = detectDelimiter(textContent, hintExt);
  const rows = parseCsvRows(textContent, delimiter);
  if (rows.length < 2) return null;

  let headerRowIdx = -1;
  let cols: ColumnMap | null = null;

  const scanLimit = Math.min(rows.length, 30);
  for (let i = 0; i < scanLimit; i++) {
    const candidate = matchColumns(rows[i]);
    if (candidate) {
      headerRowIdx = i;
      cols = candidate;
      break;
    }
  }

  if (headerRowIdx === -1 || !cols) {
    return null;
  }

  // Extract optional preamble metadata (Opening/Closing balance, account mask)
  let preambleOpening: number | null = null;
  let preambleClosing: number | null = null;
  let bankName = '';
  let accountMask = '';

  for (let i = 0; i < headerRowIdx; i++) {
    const lineJoined = rows[i].join(' ').trim();
    const lower = lineJoined.toLowerCase();
    if (!bankName && lineJoined && !/balance|summary|date|account/i.test(lower)) {
      bankName = lineJoined.slice(0, 64);
    }
    const acctMatch = lineJoined.match(/(?:account|acct)[^0-9]*([*•xX]{0,8}\d{4})/i);
    if (acctMatch && !accountMask) {
      accountMask = `•••• ${acctMatch[1].slice(-4)}`;
    }
    if (/opening|beginning|starting/i.test(lower) && /balance/i.test(lower)) {
      for (const cell of rows[i]) {
        const val = parseMoney(cell);
        if (val !== null) {
          preambleOpening = val;
        }
      }
    }
    if (/closing|ending/i.test(lower) && /balance/i.test(lower)) {
      for (const cell of rows[i]) {
        const val = parseMoney(cell);
        if (val !== null) {
          preambleClosing = val;
        }
      }
    }
  }

  const parsedTxs: Array<{
    date: string;
    description: string;
    debit: number;
    credit: number;
    balance: number | null;
  }> = [];

  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const dateRaw = r[cols.dateIdx] ?? '';
    if (!isLikelyDateCell(dateRaw)) {
      // Check if summary footer row mentions ending balance
      const joined = r.join(' ').toLowerCase();
      if (/ending|closing/i.test(joined) && /balance/i.test(joined)) {
        for (const cell of r) {
          const val = parseMoney(cell);
          if (val !== null) preambleClosing = val;
        }
      }
      continue;
    }

    const descRaw =
      (cols.descIdx !== -1 ? r[cols.descIdx] : '') ||
      (cols.payeeIdx !== -1 ? r[cols.payeeIdx] : '') ||
      'Transaction';

    let debit = 0;
    let credit = 0;

    if (cols.debitIdx !== -1 || cols.creditIdx !== -1) {
      const dVal = cols.debitIdx !== -1 ? parseMoney(r[cols.debitIdx]) : null;
      const cVal = cols.creditIdx !== -1 ? parseMoney(r[cols.creditIdx]) : null;
      if (dVal !== null && dVal !== 0) {
        debit = Math.abs(dVal);
      }
      if (cVal !== null && cVal !== 0) {
        credit = Math.abs(cVal);
      }
    } else if (cols.amountIdx !== -1) {
      const amt = parseMoney(r[cols.amountIdx]);
      if (amt === null) continue;
      const typeRaw = cols.typeIdx !== -1 ? (r[cols.typeIdx] ?? '').toLowerCase() : '';

      if (/debit|withdrawal|\bdr\b|out|charge/.test(typeRaw)) {
        debit = Math.abs(amt);
      } else if (/credit|deposit|\bcr\b|in|refund/.test(typeRaw)) {
        credit = Math.abs(amt);
      } else if (amt < 0) {
        debit = Math.abs(amt);
      } else {
        credit = amt;
      }
    }

    const balVal =
      cols.balanceIdx !== -1 ? parseMoney(r[cols.balanceIdx]) : null;

    parsedTxs.push({
      date: tryNormalizeDate(dateRaw),
      description: descRaw.replace(/\s+/g, ' ').trim(),
      debit,
      credit,
      balance: balVal,
    });
  }

  if (parsedTxs.length === 0) {
    return null;
  }

  // Detect reverse-chronological ordering (common in bank CSV exports)
  const hasAllBalances = parsedTxs.every((t) => t.balance !== null);
  let shouldReverse = false;

  if (parsedTxs.length >= 2) {
    if (hasAllBalances) {
      let forwardMatches = 0;
      let reverseMatches = 0;
      for (let i = 1; i < parsedTxs.length; i++) {
        const prev = parsedTxs[i - 1];
        const curr = parsedTxs[i];
        if (
          Math.abs((prev.balance ?? 0) - curr.debit + curr.credit - (curr.balance ?? 0)) < 0.015
        ) {
          forwardMatches += 1;
        }
        if (
          Math.abs((curr.balance ?? 0) - prev.debit + prev.credit - (prev.balance ?? 0)) < 0.015
        ) {
          reverseMatches += 1;
        }
      }
      if (reverseMatches > forwardMatches) {
        shouldReverse = true;
      }
    } else {
      const firstDate = parsedTxs[0].date;
      const lastDate = parsedTxs[parsedTxs.length - 1].date;
      if (firstDate > lastDate) {
        shouldReverse = true;
      }
    }
  }

  const ordered = shouldReverse ? [...parsedTxs].reverse() : parsedTxs;

  let openingBalance = preambleOpening;
  if (openingBalance === null) {
    if (ordered[0].balance !== null) {
      openingBalance = round2(
        ordered[0].balance + ordered[0].debit - ordered[0].credit,
      );
    } else {
      openingBalance = 0;
    }
  }

  let running = openingBalance;
  const transactions: ExtractedTransaction[] = ordered.map((t) => {
    const computed = round2(running - t.debit + t.credit);
    const balance = t.balance !== null ? t.balance : computed;
    running = balance;
    return {
      date: t.date,
      description: t.description,
      debit: t.debit,
      credit: t.credit,
      balance,
    };
  });

  const closingBalance =
    preambleClosing !== null
      ? preambleClosing
      : transactions[transactions.length - 1].balance;

  const firstPeriodDate = transactions[0].date;
  const lastPeriodDate = transactions[transactions.length - 1].date;
  const cleanFileTitle = fileName
    ? fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim()
    : '';

  return {
    bankName: bankName || cleanFileTitle || 'Imported Statement',
    accountMask,
    statementPeriod:
      firstPeriodDate && lastPeriodDate
        ? `${firstPeriodDate} – ${lastPeriodDate}`
        : '',
    currency: 'USD',
    openingBalance,
    closingBalance,
    pageCount: 1,
    transactions,
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function stripTagsToText(htmlFragment: string): string {
  return decodeHtmlEntities(
    htmlFragment
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

export function extractTextAndTablesFromHtml(html: string): {
  tableCsv: string;
  plainText: string;
} {
  // Strip non-content executable/styling blocks
  const sanitized = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ');

  const csvLines: string[] = [];
  const rowMatches = sanitized.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi);
  for (const rowMatch of rowMatches) {
    const rowHtml = rowMatch[1];
    const cells: string[] = [];
    const cellMatches = rowHtml.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi);
    for (const cellMatch of cellMatches) {
      const cellText = stripTagsToText(cellMatch[1]);
      if (/[",\n\r]/.test(cellText)) {
        cells.push(`"${cellText.replace(/"/g, '""')}"`);
      } else {
        cells.push(cellText);
      }
    }
    if (cells.some((c) => c.length > 0)) {
      csvLines.push(cells.join(','));
    }
  }

  const plainText = decodeHtmlEntities(
    sanitized
      .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article)\b[^>]*>/gi, '\n')
      .replace(/<\/t[dh]>/gi, ' | ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  );

  return {
    tableCsv: csvLines.join('\n'),
    plainText,
  };
}

