import {
  CheckCategory,
  CheckSeverity,
  CouncilSettings,
  DuplicateMatch,
  InvoiceExtraction,
  LedgerRecord,
  MathBreakdown,
  TriageStatus,
  ValidationCheck,
  ValidationReport,
} from './types';

const CORPORATE_SUFFIXES =
  /\b(pty|ltd|limited|llc|inc|incorporated|corp|corporation|co|company|plc|gmbh|services|group)\b/gi;

export function normalizeVendorName(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(CORPORATE_SUFFIXES, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeInvoiceNumber(inv: string | null | undefined): string {
  if (!inv) return '';
  return inv
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

function stripLeadingZeros(alnum: string): string {
  return alnum.replace(/^([A-Z]*)0+(\d+)$/, '$1$2');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

export function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const d = new Date(Date.UTC(year, month, day));
    if (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month &&
      d.getUTCDate() === day
    ) {
      return d;
    }
    return null;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function daysBetween(a: Date, b: Date): number {
  const msPerDay = 86_400_000;
  return Math.round((a.getTime() - b.getTime()) / msPerDay);
}

function makeCheck(
  id: string,
  category: CheckCategory,
  severity: CheckSeverity,
  title: string,
  detail: string,
  affectedFields: string[] = []
): ValidationCheck {
  return { id, category, severity, title, detail, affectedFields };
}

function checkDuplicates(
  extraction: InvoiceExtraction,
  ledger: LedgerRecord[],
  fileHash?: string
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = [];
  const normVendor = normalizeVendorName(extraction.vendorName.value);
  const normInv = normalizeInvoiceNumber(extraction.invoiceNumber.value);
  const strippedInv = stripLeadingZeros(normInv);
  const total = extraction.totalAmount.value;
  const invDate = parseIsoDate(extraction.invoiceDate.value);

  for (const record of ledger) {
    if (fileHash && record.fileHash && record.fileHash === fileHash) {
      matches.push({
        matchedRecordId: record.id,
        matchedInvoiceNumber: record.invoiceNumber,
        matchedVendorName: record.vendorName,
        matchedDate: record.invoiceDate,
        matchedTotal: record.totalAmount,
        matchedCurrency: record.currency,
        matchedStatus: record.status,
        matchType: 'file-hash',
        reason: 'Exact file SHA-256 hash matches an existing ledger entry.',
      });
      continue;
    }

    const recVendor = record.vendorNormalized || normalizeVendorName(record.vendorName);
    const recInv = record.invoiceNumberNormalized || normalizeInvoiceNumber(record.invoiceNumber);
    const sameVendor =
      Boolean(normVendor && recVendor) &&
      (normVendor === recVendor ||
        normVendor.includes(recVendor) ||
        recVendor.includes(normVendor));

    if (sameVendor && normInv && recInv && normInv === recInv) {
      matches.push({
        matchedRecordId: record.id,
        matchedInvoiceNumber: record.invoiceNumber,
        matchedVendorName: record.vendorName,
        matchedDate: record.invoiceDate,
        matchedTotal: record.totalAmount,
        matchedCurrency: record.currency,
        matchedStatus: record.status,
        matchType: 'exact-invoice',
        reason: `Invoice number "${record.invoiceNumber}" already recorded (${record.status}) for ${record.vendorName}.`,
      });
      continue;
    }

    if (
      sameVendor &&
      normInv.length >= 4 &&
      recInv.length >= 4 &&
      (strippedInv === stripLeadingZeros(recInv) || levenshtein(normInv, recInv) <= 1)
    ) {
      matches.push({
        matchedRecordId: record.id,
        matchedInvoiceNumber: record.invoiceNumber,
        matchedVendorName: record.vendorName,
        matchedDate: record.invoiceDate,
        matchedTotal: record.totalAmount,
        matchedCurrency: record.currency,
        matchedStatus: record.status,
        matchType: 'near-invoice',
        reason: `Invoice number closely resembles "${record.invoiceNumber}" (${record.status}) for ${record.vendorName} — possible OCR character confusion or re-issued invoice.`,
      });
      continue;
    }

    if (sameVendor && total !== null && Math.abs(total - record.totalAmount) <= 0.01) {
      const recDate = parseIsoDate(record.invoiceDate);
      const dayDiff = invDate && recDate ? Math.abs(daysBetween(invDate, recDate)) : null;
      if (dayDiff === null || dayDiff <= 14) {
        matches.push({
          matchedRecordId: record.id,
          matchedInvoiceNumber: record.invoiceNumber,
          matchedVendorName: record.vendorName,
          matchedDate: record.invoiceDate,
          matchedTotal: record.totalAmount,
          matchedCurrency: record.currency,
          matchedStatus: record.status,
          matchType: 'vendor-amount-date',
          reason:
            dayDiff !== null
              ? `Same vendor and exact total (${record.currency} ${record.totalAmount.toFixed(2)}) within ${dayDiff} day(s) of "${record.invoiceNumber}".`
              : `Same vendor and exact total (${record.currency} ${record.totalAmount.toFixed(2)}) as "${record.invoiceNumber}".`,
        });
      }
    }
  }

  return matches;
}

function checkArithmetic(extraction: InvoiceExtraction): {
  checks: ValidationCheck[];
  breakdown: MathBreakdown;
} {
  const checks: ValidationCheck[] = [];
  const items = extraction.lineItems;
  let lineItemErrors = 0;
  let lineItemsSum: number | null = null;

  if (items.length > 0) {
    let runningSum = 0;
    let hasAnyLineTotal = false;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.lineTotal !== null) {
        runningSum += item.lineTotal;
        hasAnyLineTotal = true;
      }
      if (
        item.quantity !== null &&
        item.unitPrice !== null &&
        item.lineTotal !== null
      ) {
        const expected = roundMoney(item.quantity * item.unitPrice);
        const diff = Math.abs(expected - item.lineTotal);
        if (diff > 0.05) {
          lineItemErrors++;
        }
      }
    }

    if (hasAnyLineTotal) {
      lineItemsSum = roundMoney(runningSum);
    }
  }

  if (lineItemErrors > 0) {
    checks.push(
      makeCheck(
        'math-line-items',
        'arithmetic',
        'critical',
        'Line item math mismatch',
        `${lineItemErrors} line item(s) have quantity × unit price differing from line total by more than 0.05.`,
        ['lineItems']
      )
    );
  }

  const subtotal = extraction.subtotal.value;
  const tax = extraction.taxAmount.value;
  const total = extraction.totalAmount.value;

  let subtotalDiff: number | null = null;
  if (lineItemsSum !== null && subtotal !== null) {
    subtotalDiff = roundMoney(lineItemsSum - subtotal);
    if (Math.abs(subtotalDiff) > 0.05) {
      checks.push(
        makeCheck(
          'math-subtotal',
          'arithmetic',
          'critical',
          'Line items do not sum to subtotal',
          `Line items sum to ${lineItemsSum.toFixed(2)}, but extracted subtotal is ${subtotal.toFixed(2)} (difference ${subtotalDiff.toFixed(2)}).`,
          ['lineItems', 'subtotal']
        )
      );
    }
  } else if (lineItemsSum !== null && subtotal === null && total !== null) {
    const inferredDiff = roundMoney(lineItemsSum + (tax ?? 0) - total);
    if (Math.abs(inferredDiff) > 0.05) {
      checks.push(
        makeCheck(
          'math-lines-to-total',
          'arithmetic',
          'warning',
          'Line items + tax differs from total',
          `Line items (${lineItemsSum.toFixed(2)}) + tax (${(tax ?? 0).toFixed(2)}) differs from total (${total.toFixed(2)}) by ${inferredDiff.toFixed(2)}.`,
          ['lineItems', 'totalAmount']
        )
      );
    }
  }

  let totalDiff: number | null = null;
  if (subtotal !== null && total !== null) {
    const expectedTotal = roundMoney(subtotal + (tax ?? 0));
    totalDiff = roundMoney(expectedTotal - total);
    if (Math.abs(totalDiff) > 0.05) {
      checks.push(
        makeCheck(
          'math-total',
          'arithmetic',
          'critical',
          'Subtotal + tax does not equal total',
          `Subtotal (${subtotal.toFixed(2)}) + tax (${(tax ?? 0).toFixed(2)}) = ${expectedTotal.toFixed(2)}, which differs from invoice total ${total.toFixed(2)}.`,
          ['subtotal', 'taxAmount', 'totalAmount']
        )
      );
    }
  }

  if (total !== null && total <= 0) {
    checks.push(
      makeCheck(
        'math-non-positive',
        'arithmetic',
        'critical',
        'Non-positive total amount',
        `Total amount is ${total.toFixed(2)}. Credit notes or zero-value invoices require manual clerk handling.`,
        ['totalAmount']
      )
    );
  }

  // Check line-item tax rates vs summary taxAmount (e.g. 18% printed on items while summary tax is 0)
  const taxedItems = items.filter(
    (item) => item.taxRate !== null && item.taxRate !== undefined && item.taxRate > 0 && item.lineTotal !== null
  );
  if (taxedItems.length > 0 && tax !== null) {
    const expectedLineTax = roundMoney(
      taxedItems.reduce(
        (sum, item) => sum + ((item.lineTotal ?? 0) * (item.taxRate ?? 0)) / 100,
        0
      )
    );
    if (expectedLineTax > 0.5 && Math.abs(expectedLineTax - tax) > 1.0) {
      checks.push(
        makeCheck(
          'math-tax-inconsistency',
          'arithmetic',
          'critical',
          'Line-item tax rate inconsistent with tax summary',
          `Line items specify tax rates implying ~${expectedLineTax.toFixed(2)} in tax, but invoice tax summary shows ${tax.toFixed(2)}. Investigate before approval.`,
          ['taxAmount', 'lineItems']
        )
      );
    }
  }

  if (checks.length === 0 && total !== null) {
    checks.push(
      makeCheck(
        'math-pass',
        'arithmetic',
        'pass',
        'Arithmetic verified',
        subtotal !== null
          ? `Totals reconcile cleanly (${subtotal.toFixed(2)} + ${(tax ?? 0).toFixed(2)} = ${total.toFixed(2)}).`
          : `Total amount (${total.toFixed(2)}) present with no detected line-item discrepancies.`
      )
    );
  }

  return {
    checks,
    breakdown: {
      lineItemsSum,
      subtotalDiff,
      totalDiff,
      lineItemErrors,
    },
  };
}

export function validateInvoice(
  extraction: InvoiceExtraction,
  ledger: LedgerRecord[],
  settings: CouncilSettings,
  fileHash?: string,
  referenceDate: Date = new Date()
): ValidationReport {
  const checks: ValidationCheck[] = [];

  // 1. Duplicate Detection
  const duplicateMatches = checkDuplicates(extraction, ledger, fileHash);
  if (duplicateMatches.length > 0) {
    const hasCriticalDup = duplicateMatches.some(
      (m) =>
        m.matchType === 'file-hash' ||
        m.matchType === 'exact-invoice' ||
        m.matchType === 'near-invoice'
    );
    checks.push(
      makeCheck(
        'dup-match',
        'duplicate',
        hasCriticalDup ? 'critical' : 'warning',
        hasCriticalDup ? 'Potential duplicate invoice detected' : 'Possible duplicate amount/vendor match',
        duplicateMatches[0].reason,
        ['vendorName', 'invoiceNumber', 'totalAmount']
      )
    );
  } else {
    checks.push(
      makeCheck(
        'dup-clear',
        'duplicate',
        'pass',
        'No duplicate in ledger',
        `Checked against ${ledger.length} historical council invoice record(s).`
      )
    );
  }

  // 2. Completeness
  const missingCritical: string[] = [];
  if (!extraction.vendorName.value?.trim()) missingCritical.push('vendorName');
  if (!extraction.invoiceNumber.value?.trim()) missingCritical.push('invoiceNumber');
  if (!extraction.invoiceDate.value?.trim()) missingCritical.push('invoiceDate');
  if (extraction.totalAmount.value === null) missingCritical.push('totalAmount');

  if (missingCritical.length > 0) {
    checks.push(
      makeCheck(
        'comp-missing',
        'completeness',
        'critical',
        'Missing mandatory invoice fields',
        `Missing: ${missingCritical.join(', ')}. Clerk must inspect the source document and fill these fields.`,
        missingCritical
      )
    );
  } else {
    checks.push(
      makeCheck(
        'comp-pass',
        'completeness',
        'pass',
        'All mandatory fields extracted',
        'Vendor, invoice number, invoice date, and total amount are all populated.'
      )
    );
  }

  if (extraction.lineItems.length === 0) {
    checks.push(
      makeCheck(
        'comp-no-lines',
        'completeness',
        'warning',
        'No line items extracted',
        'Line-item breakdown could not be parsed automatically; verify goods/services against the source PDF.',
        ['lineItems']
      )
    );
  }

  // 3. Arithmetic
  const { checks: mathChecks, breakdown: mathBreakdown } = checkArithmetic(extraction);
  checks.push(...mathChecks);

  // 4. Date Sanity
  const invDate = parseIsoDate(extraction.invoiceDate.value);
  const dueDate = parseIsoDate(extraction.dueDate.value);
  if (extraction.invoiceDate.value && !invDate) {
    checks.push(
      makeCheck(
        'date-invalid',
        'dates',
        'critical',
        'Unrecognized invoice date format',
        `Extracted date "${extraction.invoiceDate.value}" could not be parsed as YYYY-MM-DD.`,
        ['invoiceDate']
      )
    );
  } else if (invDate) {
    const daysAhead = daysBetween(invDate, referenceDate);
    const daysOld = daysBetween(referenceDate, invDate);

    if (daysAhead > 3) {
      checks.push(
        makeCheck(
          'date-future',
          'dates',
          'warning',
          'Future-dated invoice',
          `Invoice date (${extraction.invoiceDate.value}) is ${daysAhead} days in the future.`,
          ['invoiceDate']
        )
      );
    } else if (daysOld > 180) {
      checks.push(
        makeCheck(
          'date-stale',
          'dates',
          'warning',
          'Stale invoice (> 180 days old)',
          `Invoice date (${extraction.invoiceDate.value}) is ${daysOld} days old. Verify it has not been settled under another reference.`,
          ['invoiceDate']
        )
      );
    }

    if (dueDate && daysBetween(dueDate, invDate) < 0) {
      checks.push(
        makeCheck(
          'date-due-before-issue',
          'dates',
          'warning',
          'Due date precedes invoice date',
          `Due date (${extraction.dueDate.value}) is earlier than invoice date (${extraction.invoiceDate.value}).`,
          ['invoiceDate', 'dueDate']
        )
      );
    }
  }

  // 5. Confidence Audit (skip fields verified/edited by clerk)
  const coreFieldChecks: Array<[string, { value: unknown; confidence: number; editedByClerk?: boolean }]> = [
    ['vendorName', extraction.vendorName],
    ['invoiceNumber', extraction.invoiceNumber],
    ['invoiceDate', extraction.invoiceDate],
    ['totalAmount', extraction.totalAmount],
  ];

  const veryLowConf = coreFieldChecks
    .filter(([, f]) => f.value !== null && f.value !== '' && !f.editedByClerk && f.confidence < 0.55)
    .map(([k]) => k);
  const moderateLowConf = coreFieldChecks
    .filter(
      ([, f]) =>
        f.value !== null &&
        f.value !== '' &&
        !f.editedByClerk &&
        f.confidence >= 0.55 &&
        f.confidence < 0.78
    )
    .map(([k]) => k);

  if (veryLowConf.length > 0) {
    checks.push(
      makeCheck(
        'conf-very-low',
        'confidence',
        'critical',
        'Low-confidence OCR on critical fields',
        `Extraction confidence below 55% for: ${veryLowConf.join(', ')}. Inspect the source document and confirm values.`,
        veryLowConf
      )
    );
  } else if (moderateLowConf.length > 0) {
    checks.push(
      makeCheck(
        'conf-moderate',
        'confidence',
        'warning',
        'Moderate extraction confidence',
        `Please spot-check ${moderateLowConf.join(', ')} (confidence between 55% and 78%).`,
        moderateLowConf
      )
    );
  } else {
    checks.push(
      makeCheck(
        'conf-pass',
        'confidence',
        'pass',
        'Field confidence acceptable',
        'Core extracted fields meet confidence thresholds or were verified by a clerk.'
      )
    );
  }

  // 6. Council Policy Rules
  const total = extraction.totalAmount.value;
  if (settings.requirePurchaseOrder && !extraction.purchaseOrderNumber.value?.trim()) {
    checks.push(
      makeCheck(
        'policy-missing-po',
        'policy',
        'warning',
        'Missing Purchase Order (PO) number',
        'Council policy requires a PO number before fast-track payment approval.',
        ['purchaseOrderNumber']
      )
    );
  }

  if (total !== null && total > settings.autoApproveLimit) {
    checks.push(
      makeCheck(
        'policy-over-limit',
        'policy',
        'warning',
        'Exceeds fast-track approval threshold',
        `Total (${total.toFixed(2)}) exceeds the ${settings.defaultCurrency} ${settings.autoApproveLimit.toLocaleString()} clerk auto-approve limit and requires supervisor review.`,
        ['totalAmount']
      )
    );
  }

  if (
    extraction.currency.value &&
    settings.defaultCurrency &&
    extraction.currency.value.toUpperCase() !== settings.defaultCurrency.toUpperCase()
  ) {
    checks.push(
      makeCheck(
        'policy-currency',
        'policy',
        'warning',
        'Foreign currency invoice',
        `Invoice currency is ${extraction.currency.value}, whereas council default is ${settings.defaultCurrency}.`,
        ['currency']
      )
    );
  }

  if (extraction.warnings.length > 0) {
    checks.push(
      makeCheck(
        'ocr-warnings',
        'confidence',
        'warning',
        'Extractor raised advisory notes',
        extraction.warnings.join(' ')
      )
    );
  }

  // Compute Triage Status & Trust Score
  const criticalCount = checks.filter((c) => c.severity === 'critical').length;
  const warningCount = checks.filter((c) => c.severity === 'warning').length;

  let triageStatus: TriageStatus = 'safe_to_approve';
  if (criticalCount > 0) {
    triageStatus = 'hold_escalate';
  } else if (warningCount > 0) {
    triageStatus = 'needs_review';
  }

  let trustScore = 100 - criticalCount * 32 - warningCount * 11;
  if (duplicateMatches.length > 0) {
    trustScore -= 15;
  }
  trustScore = Math.max(0, Math.min(100, trustScore));

  let summaryReason = 'All duplicate, arithmetic, completeness, and council policy checks passed.';
  if (triageStatus === 'hold_escalate') {
    const firstCritical = checks.find((c) => c.severity === 'critical');
    summaryReason = firstCritical
      ? `Hold / Escalate: ${firstCritical.title}.`
      : 'Hold / Escalate due to critical validation failure.';
  } else if (triageStatus === 'needs_review') {
    const firstWarn = checks.find((c) => c.severity === 'warning');
    summaryReason = firstWarn
      ? `Needs human look (${warningCount} flag${warningCount > 1 ? 's' : ''}): ${firstWarn.title}.`
      : 'Needs human review before payment.';
  }

  return {
    triageStatus,
    trustScore,
    summaryReason,
    checks,
    duplicateMatches,
    mathBreakdown,
  };
}
