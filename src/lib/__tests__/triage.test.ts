import { describe, expect, it } from 'vitest';
import { extractInvoiceFromText } from '../heuristicExtractor';
import { DEFAULT_SETTINGS, SEED_LEDGER } from '../ledger';
import { SAMPLE_INVOICES } from '../sampleInvoices';
import {
  normalizeInvoiceNumber,
  normalizeVendorName,
  validateInvoice,
} from '../validation';

const REF_DATE = new Date('2026-12-07T00:00:00Z');

describe('Normalization helpers', () => {
  it('strips corporate suffixes and punctuation from vendor names', () => {
    expect(normalizeVendorName('Northside Civil Works Ltd.')).toBe(
      'northside civil works'
    );
    expect(normalizeVendorName('Metro Fleet Maintenance Inc.')).toBe(
      'metro fleet maintenance'
    );
  });

  it('normalizes invoice numbers by removing hyphens and spaces', () => {
    expect(normalizeInvoiceNumber('inv-2026-0418')).toBe('INV20260418');
  });
});

describe('6 End-to-End Sample Invoice Verification Suite', () => {
  it('1. Clean digital invoice passes all checks as safe_to_approve', () => {
    const sample = SAMPLE_INVOICES[0];
    const ext = extractInvoiceFromText(sample.referenceText, 'local-ocr');
    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-clean', REF_DATE);

    expect(ext.vendorName.value).toBe('Harborview Electrical Services');
    expect(ext.invoiceNumber.value).toBe('INV-2026-0912');
    expect(ext.purchaseOrderNumber.value).toBe('PO-7850');
    expect(ext.totalAmount.value).toBe(2365);
    expect(ext.lineItems.length).toBe(2);
    expect(report.triageStatus).toBe('safe_to_approve');
    expect(report.trustScore).toBe(100);
  });

  it('2. Duplicate of already-paid invoice triggers hold_escalate', () => {
    const sample = SAMPLE_INVOICES[1];
    const ext = extractInvoiceFromText(sample.referenceText, 'local-ocr');
    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-dup', REF_DATE);

    expect(report.triageStatus).toBe('hold_escalate');
    expect(report.duplicateMatches.length).toBeGreaterThan(0);
    expect(report.duplicateMatches[0].matchType).toBe('exact-invoice');
    expect(report.duplicateMatches[0].matchedStatus).toBe('paid');
  });

  it('3. Arithmetic mismatch invoice triggers hold_escalate', () => {
    const sample = SAMPLE_INVOICES[2];
    const ext = extractInvoiceFromText(sample.referenceText, 'local-ocr');
    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-math', REF_DATE);

    expect(ext.subtotal.value).toBe(1800);
    expect(ext.taxAmount.value).toBe(180);
    expect(ext.totalAmount.value).toBe(2180);
    expect(report.triageStatus).toBe('hold_escalate');
    expect(report.mathBreakdown.totalDiff).toBe(-200);
    expect(report.checks.some((c) => c.id === 'math-total' && c.severity === 'critical')).toBe(
      true
    );
  });

  it('4. Messy scan (DD/MM/YYYY date, no PO, inferred $ currency) requires human review', () => {
    const sample = SAMPLE_INVOICES[3];
    const ext = extractInvoiceFromText(sample.referenceText, 'local-ocr');
    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-messy', REF_DATE);

    expect(ext.invoiceDate.value).toBe('2026-11-29');
    expect(ext.purchaseOrderNumber.value).toBeNull();
    expect(report.triageStatus).toBe('needs_review');
    expect(report.checks.some((c) => c.id === 'policy-missing-po')).toBe(true);
  });

  it('5. Over-limit & missing PO (N/A) triggers needs_review', () => {
    const sample = SAMPLE_INVOICES[4];
    const ext = extractInvoiceFromText(sample.referenceText, 'local-ocr');
    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-limit', REF_DATE);

    expect(ext.purchaseOrderNumber.value).toBeNull();
    expect(ext.totalAmount.value).toBe(8450);
    expect(report.triageStatus).toBe('needs_review');
    expect(report.checks.some((c) => c.id === 'policy-over-limit')).toBe(true);
    expect(report.checks.some((c) => c.id === 'policy-missing-po')).toBe(true);
  });

  it('6. Stale credit note (-$420.00, >180 days old) triggers hold_escalate', () => {
    const sample = SAMPLE_INVOICES[5];
    const ext = extractInvoiceFromText(sample.referenceText, 'local-ocr');
    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-credit', REF_DATE);

    expect(ext.totalAmount.value).toBe(-420);
    expect(report.triageStatus).toBe('hold_escalate');
    expect(report.checks.some((c) => c.id === 'math-non-positive')).toBe(true);
    expect(report.checks.some((c) => c.id === 'date-stale')).toBe(true);
  });
});

describe('Additional messy OCR & verification edge cases', () => {
  it('handles noisy OCR characters and low confidence', () => {
    const noisyOcr = `
      ~| City Asphalt Partners ^~
      Invoice No: CAP-O991
      Invoice Date: 05/12/2026
      PO #: PO-7901
      Patching work   2   1OO.OO   200.00
      Subtotal: $200.00
      Tax: $20.00
      Total Due: $220.00
    `;
    const ext = extractInvoiceFromText(noisyOcr, 'local-ocr');
    expect(ext.warnings.length).toBeGreaterThan(0);
    expect(ext.totalAmount.value).toBe(220);

    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-noisy', REF_DATE);
    expect(report.triageStatus).toBe('needs_review');
  });

  it('detects near-duplicate invoice numbers (1-char OCR typo)', () => {
    const ext = extractInvoiceFromText(
      `Northside Civil Works Ltd\nInvoice No: INV-2026-0419\nPO: PO-7741\nInvoice Date: 2026-11-18\nTotal Due: $3,240.00 USD`,
      'local-ocr'
    );
    const report = validateInvoice(ext, SEED_LEDGER, DEFAULT_SETTINGS, 'hash-near', REF_DATE);
    expect(report.triageStatus).toBe('hold_escalate');
    expect(report.duplicateMatches[0]?.matchType).toBe('near-invoice');
  });

  it('detects exact file-hash duplicate even when vendor/number were altered', () => {
    const ledgerWithHash = [
      {
        ...SEED_LEDGER[0],
        fileHash: 'sha256-identical-bytes',
      },
    ];
    const ext = extractInvoiceFromText(
      `Some Other Vendor\nInvoice No: NEW-999\nPO: PO-9999\nInvoice Date: 2026-12-05\nTotal Due: $100.00 USD`,
      'local-ocr'
    );
    const report = validateInvoice(
      ext,
      ledgerWithHash,
      DEFAULT_SETTINGS,
      'sha256-identical-bytes',
      REF_DATE
    );
    expect(report.triageStatus).toBe('hold_escalate');
    expect(report.duplicateMatches[0]?.matchType).toBe('file-hash');
  });

  it('parses Northstar Office Supplies (INR, 1-digit invoice #, separate dates, 18% vs ₹0 tax inconsistency)', () => {
    const northstarText = `
      Northstar Office Supplies
      Invoice Number: 1
      Invoice Date: 07-12-2026
      Due Date: 06-01-2027
      Purchase Order: PO-CC-7781
      A4 Copy Paper   450   10   18%   4500
      Printer Toner   1200   2   18%   2400
      Office Files   50   20   18%   1000
      Subtotal: ₹7,900
      Tax: ₹0
      Total: ₹7,900
    `;
    const ext = extractInvoiceFromText(northstarText, 'local-ocr');
    expect(ext.vendorName.value).toBe('Northstar Office Supplies');
    expect(ext.invoiceNumber.value).toBe('1');
    expect(ext.invoiceDate.value).toBe('2026-12-07');
    expect(ext.dueDate.value).toBe('2027-01-06');
    expect(ext.purchaseOrderNumber.value).toBe('PO-CC-7781');
    expect(ext.currency.value).toBe('INR');
    expect(ext.subtotal.value).toBe(7900);
    expect(ext.taxAmount.value).toBe(0);
    expect(ext.totalAmount.value).toBe(7900);
    expect(ext.lineItems.length).toBe(3);

    const report = validateInvoice(
      ext,
      SEED_LEDGER,
      { ...DEFAULT_SETTINGS, defaultCurrency: 'INR' },
      'hash-northstar',
      REF_DATE
    );
    expect(report.checks.some((c) => c.id === 'math-tax-inconsistency')).toBe(true);
    expect(report.triageStatus).toBe('hold_escalate');
  });
});
