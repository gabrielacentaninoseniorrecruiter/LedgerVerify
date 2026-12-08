import type { StatementData } from '../types/ledger';

export function createSampleStatement(): StatementData {
  return {
    bankName: 'First Republic Commercial Checking',
    accountMask: '•••• 4821',
    statementPeriod: 'Nov 1, 2026 – Nov 30, 2026',
    currency: 'USD',
    openingBalance: 14820.5,
    closingBalance: 19245.15,
    pageCount: 2,
    isSample: true,
    transactions: [
      {
        id: 'sample-1',
        date: '2026-11-02',
        description: 'Stripe Payout — Merchant Settlement #8841',
        debit: 0,
        credit: 4250.0,
        balance: 19070.5,
      },
      {
        id: 'sample-2',
        date: '2026-11-05',
        description: 'AWS Cloud Services — Monthly Infrastructure',
        debit: 412.85,
        credit: 0,
        balance: 18657.65,
      },
      {
        id: 'sample-3',
        date: '2026-11-09',
        description: 'Gusto Payroll Debit — Biweekly Run',
        debit: 3180.0,
        credit: 0,
        // Deliberate $10.00 OCR discrepancy in sample so user can see soft-yellow highlight & fix it live
        balance: 15487.65,
      },
      {
        id: 'sample-4',
        date: '2026-11-14',
        description: 'Acme Logistics Inc — Invoice #2049 ACH',
        debit: 0,
        credit: 4150.0,
        balance: 19627.65,
      },
      {
        id: 'sample-5',
        date: '2026-11-21',
        description: 'Pacific Gas & Electric — Commercial Utility',
        debit: 284.5,
        credit: 0,
        balance: 19343.15,
      },
      {
        id: 'sample-6',
        date: '2026-11-28',
        description: 'Figma Organization — Annual Seat Renewal',
        debit: 98.0,
        credit: 0,
        balance: 19245.15,
      },
    ],
  };
}
