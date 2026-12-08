import type { CsvFormat, StatementData } from '../types/ledger';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  // Guard spreadsheet formula injection (=, +, -, @ at start) for text fields
  const needsFormulaGuard =
    typeof value === 'string' && /^[=+\-@\t\r]/.test(str);
  const safe = needsFormulaGuard ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatNum(value: number): string {
  return (Number.isFinite(value) ? value : 0).toFixed(2);
}

function sanitizeFilename(name: string): string {
  return (name || 'statement')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'statement';
}

export function buildCsvContent(
  statement: StatementData,
  format: CsvFormat,
  signsFlipped: boolean,
): string {
  const lines: string[] = [];

  if (format === 'standard' || format === 'excel') {
    lines.push('Date,Description,Withdrawal (Debit),Deposit (Credit),Running Balance');
    for (const row of statement.transactions) {
      // Standard: Debit shown as negative when not flipped (or positive column values);
      // flipping +/- signs inverts Debit & Credit sign polarity cleanly.
      const debitVal =
        row.debit === 0
          ? ''
          : formatNum(signsFlipped ? row.debit : -row.debit);
      const creditVal =
        row.credit === 0
          ? ''
          : formatNum(signsFlipped ? -row.credit : row.credit);

      lines.push(
        [
          escapeCsvCell(row.date),
          escapeCsvCell(row.description),
          debitVal,
          creditVal,
          formatNum(row.balance),
        ].join(','),
      );
    }
  } else if (format === 'quickbooks') {
    // Standard QuickBooks Online 3-column CSV: Date,Description,Amount
    lines.push('Date,Description,Amount');
    for (const row of statement.transactions) {
      const net = row.credit - row.debit;
      const signedNet = signsFlipped ? -net : net;
      lines.push(
        [
          escapeCsvCell(row.date),
          escapeCsvCell(row.description),
          formatNum(signedNet),
        ].join(','),
      );
    }
  } else {
    // Standard Xero Bank Statement CSV: *Date,*Amount,Payee,Description
    lines.push('*Date,*Amount,Payee,Description');
    for (const row of statement.transactions) {
      const net = row.credit - row.debit;
      const signedNet = signsFlipped ? -net : net;
      const payee = row.description.split(/\s{2,}|\s-\s/)[0]?.slice(0, 48) ?? '';
      lines.push(
        [
          escapeCsvCell(row.date),
          formatNum(signedNet),
          escapeCsvCell(payee),
          escapeCsvCell(row.description),
        ].join(','),
      );
    }
  }

  const csvBody = lines.join('\r\n');
  // Excel-compatible CSV includes UTF-8 BOM so Excel opens special characters and columns cleanly
  return format === 'excel' ? `\uFEFF${csvBody}` : csvBody;
}

export function downloadStatementCsv(
  statement: StatementData,
  format: CsvFormat,
  signsFlipped: boolean,
): void {
  const content = buildCsvContent(statement, format, signsFlipped);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const baseName = sanitizeFilename(statement.bankName);
  link.href = url;
  link.download = `${baseName}-${format}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
