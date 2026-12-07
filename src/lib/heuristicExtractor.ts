import {
  ExtractedField,
  ExtractionMethod,
  InvoiceExtraction,
  LineItem,
} from './types';

function field<T>(
  value: T | null,
  confidence: number,
  sourceSnippet?: string
): ExtractedField<T> {
  return {
    value,
    confidence: Math.max(0, Math.min(1, Number(confidence.toFixed(2)))),
    ...(sourceSnippet ? { sourceSnippet: sourceSnippet.slice(0, 140) } : {}),
  };
}

function parseMoney(raw: string | null | undefined): number | null {
  if (!raw) return null;
  let cleaned = raw
    .replace(/[Oo](?=\d|\.\d)/g, '0')
    .replace(/[Il](?=\d)/g, '1')
    .replace(/[^0-9.,-]/g, '')
    .trim();

  if (!cleaned) return null;
  // Handle European 1.234,56 vs US/Indian 1,234.56 / 1,23,456
  if (/^\d{1,3}(\.\d{3})+,\d{2}$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

const MONTHS: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

export function normalizeDateString(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();

  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  const dmyText = /^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/.exec(s);
  if (dmyText) {
    const m = MONTHS[dmyText[2].toLowerCase()];
    if (m) return `${dmyText[3]}-${m}-${dmyText[1].padStart(2, '0')}`;
  }

  const mdyText = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (mdyText) {
    const m = MONTHS[mdyText[1].toLowerCase()];
    if (m) return `${mdyText[3]}-${m}-${mdyText[2].padStart(2, '0')}`;
  }

  const slash = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(s);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const y = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
    // If first part > 12, definitely DD/MM/YYYY; if second > 12, MM/DD/YYYY; otherwise default DD/MM/YYYY
    if (a > 12 && b <= 12) {
      return `${y}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
    }
    if (b > 12 && a <= 12) {
      return `${y}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
    }
    if (a <= 12 && b <= 12) {
      return `${y}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
    }
  }

  return null;
}

const DATE_PATTERN =
  '(\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\d{1,2}[-/]\\d{1,2}[-/]\\d{2,4}|\\d{1,2}\\s+[A-Za-z]{3,9},?\\s+\\d{4}|[A-Za-z]{3,9}\\s+\\d{1,2},?\\s+\\d{4})';

function detectCurrency(text: string): ExtractedField<string> {
  if (/\bINR\b|₹|\bRs\.?\s*\d/i.test(text)) return field('INR', 0.92, 'Detected INR / ₹');
  if (/\bAUD\b|A\$/i.test(text)) return field('AUD', 0.88, 'Detected AUD / A$');
  if (/\bGBP\b|£/.test(text)) return field('GBP', 0.9, 'Detected GBP / £');
  if (/\bEUR\b|€/.test(text)) return field('EUR', 0.9, 'Detected EUR / €');
  if (/\bCAD\b|C\$/i.test(text)) return field('CAD', 0.88, 'Detected CAD / C$');
  if (/\bUSD\b|US\$/i.test(text)) return field('USD', 0.92, 'Detected USD / US$');
  if (/\$/.test(text)) return field('USD', 0.72, 'Detected "$" symbol (assumed USD)');
  return field<string>(null, 0.3);
}

const MONEY_TOKEN_REGEX =
  /[-+]?(?:[$£€₹]\s*[0-9OoIl][0-9OoIl,]*(?:[.,]\d{1,2})?|[0-9OoIl][0-9OoIl,]*[.,]\d{2}|(?:[$£€₹]\s*)?0)\b/g;

function extractLabeledAmount(
  lines: string[],
  labelRegex: RegExp,
  excludeRegex?: RegExp
): { value: number | null; snippet?: string; confidence: number } {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!labelRegex.test(line)) continue;
    if (excludeRegex && excludeRegex.test(line)) continue;

    const moneyMatches = line.match(MONEY_TOKEN_REGEX);
    if (moneyMatches && moneyMatches.length > 0) {
      const parsed = parseMoney(moneyMatches[moneyMatches.length - 1]);
      if (parsed !== null) {
        return { value: parsed, snippet: line, confidence: 0.86 };
      }
    }
    // Check next line if amount wrapped onto the following line
    if (i + 1 < lines.length) {
      const nextMatches = lines[i + 1].match(MONEY_TOKEN_REGEX);
      if (nextMatches && nextMatches.length > 0) {
        const parsed = parseMoney(nextMatches[nextMatches.length - 1]);
        if (parsed !== null) {
          return {
            value: parsed,
            snippet: `${line} ${lines[i + 1]}`,
            confidence: 0.76,
          };
        }
      }
    }
  }
  return { value: null, confidence: 0 };
}

function parseLineItems(lines: string[]): { items: LineItem[]; warnings: string[] } {
  const items: LineItem[] = [];
  const warnings: string[] = [];

  const ignoreLine =
    /^(sub\s*-?total|total|grand\s+total|amount\s+due|balance\s+due|tax|vat|gst|invoice|date|due\s+date|bill\s+to|ship\s+to|remit|page\s+\d|po\s|p\.o\.|abn|ein|description\s+)/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.length < 6 || ignoreLine.test(line)) continue;

    // Pattern A1: Description  Num1  Num2  Tax%  Amount (e.g. "A4 Copy Paper  450  10  18%  4500" or with decimals/currency)
    const rowWithTax =
      /^(.{3,80}?)\s+[$£€₹]?(\d[\d,]*(?:\.\d{1,2})?)\s+(?:x\s+)?[$£€₹]?(\d[\d,]*(?:\.\d{1,2})?)\s+(\d+(?:\.\d+)?)\s*%\s+[$£€₹]?(\d[\d,]*(?:\.\d{1,2})?)$/i.exec(
        line
      );
    if (rowWithTax) {
      const desc = rowWithTax[1].replace(/\s{2,}/g, ' ').trim();
      const num1 = parseMoney(rowWithTax[2]);
      const num2 = parseMoney(rowWithTax[3]);
      const taxRate = Number(rowWithTax[4]);
      const lineTotal = parseMoney(rowWithTax[5]);
      if (desc && !ignoreLine.test(desc) && num1 !== null && num2 !== null) {
        items.push({
          id: `li-${items.length + 1}`,
          description: desc,
          quantity: num2,
          unitPrice: num1,
          lineTotal,
          taxRate: Number.isFinite(taxRate) ? taxRate : null,
          confidence: 0.84,
        });
        continue;
      }
    }

    // Pattern A2: Description   Qty   UnitPrice   LineTotal (with optional decimals and currency symbols)
    const fullRow =
      /^(.{3,80}?)\s+(\d+(?:\.\d+)?)\s+(?:x\s+)?[$£€₹]?(\d[\d,]*(?:\.\d{1,2})?)\s+[$£€₹]?(\d[\d,]*(?:\.\d{1,2})?)$/i.exec(
        line
      );
    if (fullRow) {
      const desc = fullRow[1].replace(/\s{2,}/g, ' ').trim();
      const qty = Number(fullRow[2]);
      const unitPrice = parseMoney(fullRow[3]);
      const lineTotal = parseMoney(fullRow[4]);
      if (desc && !ignoreLine.test(desc)) {
        items.push({
          id: `li-${items.length + 1}`,
          description: desc,
          quantity: Number.isFinite(qty) ? qty : null,
          unitPrice,
          lineTotal,
          confidence: 0.85,
        });
        continue;
      }
    }

    // Pattern B: Description ... Amount
    const twoCol = /^(.{4,85}?)\s{2,}[$£€₹]?(\d[\d,]*\.\d{2})$/.exec(line);
    if (twoCol) {
      const desc = twoCol[1].trim();
      const lineTotal = parseMoney(twoCol[2]);
      if (desc && lineTotal !== null && !ignoreLine.test(desc) && !/:\s*$/.test(desc)) {
        items.push({
          id: `li-${items.length + 1}`,
          description: desc,
          quantity: 1,
          unitPrice: lineTotal,
          lineTotal,
          confidence: 0.72,
        });
      }
    }
  }

  if (items.length === 0) {
    warnings.push('Could not automatically isolate structured line items from document text.');
  }

  return { items, warnings };
}

export function extractInvoiceFromText(
  rawText: string,
  method: ExtractionMethod = 'local-ocr'
): InvoiceExtraction {
  const normalizedText = rawText.replace(/\r\n/g, '\n');
  const lines = normalizedText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const warnings: string[] = [];

  // 1. Vendor Name
  let vendorField = field<string>(null, 0.25);
  const explicitVendor = normalizedText.match(
    /(?:^|\n)\s*(?:Supplier|Vendor|From|Remit\s+To)\s*[:#-]\s*([^\n]{3,80})/i
  );
  if (explicitVendor) {
    vendorField = field(explicitVendor[1].trim(), 0.86, explicitVendor[0].trim());
  } else {
    const skipHeader =
      /^(tax\s+invoice|invoice|statement|bill\s+to|city\s+council|accounts\s+payable|page\s+\d|date|abn|vat|ein|tel|phone|email|www\.|http)/i;
    for (const line of lines.slice(0, 8)) {
      if (!skipHeader.test(line) && /[A-Za-z]{3,}/.test(line) && line.length <= 70) {
        vendorField = field(line.replace(/\s{2,}.*$/, '').trim(), 0.78, line);
        break;
      }
    }
  }

  // 2. Vendor Tax ID
  let taxIdField = field<string>(null, 0.2);
  const taxMatch = normalizedText.match(
    /\b(?:ABN|ACN|EIN|VAT(?:\s*No\.?)?|GST(?:\s*Reg)?|Tax\s*ID)\s*[:#]?\s*([A-Z0-9- ]{6,20})/i
  );
  if (taxMatch) {
    taxIdField = field(taxMatch[1].trim(), 0.85, taxMatch[0]);
  }

  // 3. Vendor Address (heuristic: first line after vendor containing street/road/ave/city/postcode)
  let addressField = field<string>(null, 0.2);
  const addrLine = lines
    .slice(0, 12)
    .find((l) =>
      /\b(\d+\s+[A-Za-z]+\s+(?:St|Street|Rd|Road|Ave|Avenue|Blvd|Ln|Lane|Drive|Dr|Way|Parkway)|Suite\s+\d+|PO\s+Box)\b/i.test(
        l
      )
    );
  if (addrLine) {
    addressField = field(addrLine, 0.74, addrLine);
  }

  // 4. Invoice Number (supports 1-char numeric IDs like "Invoice Number: 1" as well as longer codes)
  let invNumField = field<string>(null, 0.25);
  const invMatch = normalizedText.match(
    /(?:Tax\s+)?(?:Invoice|Inv)\s*(?:No\.?|Number|#|Ref)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-\/]{0,24})(?=\s|$)/i
  );
  if (invMatch && !/^(date|amount|total|due)$/i.test(invMatch[1].trim())) {
    invNumField = field(invMatch[1].trim(), 0.88, invMatch[0]);
  } else {
    const looseInv = normalizedText.match(/\b(INV[-/][A-Z0-9-]{3,20})\b/i);
    if (looseInv) {
      invNumField = field(looseInv[1].trim(), 0.72, looseInv[0]);
    }
  }

  // 5. Purchase Order Number
  let poField = field<string>(null, 0.25);
  const poMatch = normalizedText.match(
    /(?:Purchase\s+Order|P\.?\s*O\.?\s*(?:No\.?|Number|#)?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{2,20})/i
  );
  if (poMatch) {
    const val = poMatch[1].trim();
    if (!/^(none|n\/a|na|missing|pending)$/i.test(val)) {
      poField = field(val, 0.87, poMatch[0]);
    }
  }

  // 6. Dates (explicitly prevent "Dated?" from matching inside "Due Date" or "Payment Date")
  let invDateField = field<string>(null, 0.25);
  const invDateRegex = new RegExp(
    `(?:Invoice\\s+Date|Issue\\s+Date|(?<!Due\\s)(?<!Payment\\s)\\bDated?)\\s*[:#-]?\\s*${DATE_PATTERN}`,
    'i'
  );
  const invDateMatch = normalizedText.match(invDateRegex);
  if (invDateMatch) {
    const iso = normalizeDateString(invDateMatch[1]);
    invDateField = field(iso ?? invDateMatch[1], iso ? 0.88 : 0.5, invDateMatch[0]);
  }

  let dueDateField = field<string>(null, 0.25);
  const dueDateRegex = new RegExp(
    `(?:Due\\s+Date|Payment\\s+Due|Pay\\s+By)\\s*[:#-]?\\s*${DATE_PATTERN}`,
    'i'
  );
  const dueDateMatch = normalizedText.match(dueDateRegex);
  if (dueDateMatch) {
    const iso = normalizeDateString(dueDateMatch[1]);
    dueDateField = field(iso ?? dueDateMatch[1], iso ? 0.86 : 0.5, dueDateMatch[0]);
  }

  // 7. Currency & Totals
  const currencyField = detectCurrency(normalizedText);

  const subRes = extractLabeledAmount(lines, /\b(?:sub\s*-?total|net\s+amount|net\s+total)\b/i);
  const taxRes = extractLabeledAmount(
    lines,
    /\b(?:tax|vat|gst|sales\s+tax)\b/i,
    /\b(?:tax\s+invoice|tax\s+id|abn|ein)\b/i
  );
  const totRes = extractLabeledAmount(
    lines,
    /\b(?:grand\s+total|total\s+due|amount\s+due|balance\s+due|total\s+payable|invoice\s+total|total)\b/i,
    /\b(?:sub\s*-?total|net\s+total)\b/i
  );

  // 8. Bank account last 4
  let bankField = field<string>(null, 0.2);
  const bankMatch = normalizedText.match(
    /(?:Account|Acct|IBAN|Bank\s+Acc(?:ount)?)\s*(?:No\.?|Number|#)?\s*[:#-]?\s*[X*\d\s-]*?(\d{4})\b/i
  );
  if (bankMatch) {
    bankField = field(bankMatch[1], 0.78, bankMatch[0]);
  }

  // 9. Line Items
  const { items: lineItems, warnings: lineWarnings } = parseLineItems(lines);
  warnings.push(...lineWarnings);

  // Lower confidence slightly if text looks noisy (many non-ASCII or broken tokens)
  const noiseRatio =
    rawText.length > 0
      ? (rawText.match(/[|~`^]/g)?.length ?? 0) / rawText.length
      : 0;
  if (noiseRatio > 0.015) {
    warnings.push('OCR text contains scan artifacts or skew noise; double-check numbers against the preview.');
    if (invNumField.value) invNumField.confidence = Math.min(invNumField.confidence, 0.68);
    if (totRes.value !== null) totRes.confidence = Math.min(totRes.confidence, 0.68);
  }

  if (rawText.trim().length < 40) {
    warnings.push('Very little text could be read from this document.');
  }

  return {
    vendorName: vendorField,
    vendorTaxId: taxIdField,
    vendorAddress: addressField,
    invoiceNumber: invNumField,
    purchaseOrderNumber: poField,
    invoiceDate: invDateField,
    dueDate: dueDateField,
    currency: currencyField,
    subtotal: field(subRes.value, subRes.confidence, subRes.snippet),
    taxAmount: field(taxRes.value, taxRes.confidence, taxRes.snippet),
    totalAmount: field(totRes.value, totRes.confidence, totRes.snippet),
    bankAccountLast4: bankField,
    lineItems,
    extractionMethod: method,
    rawText,
    warnings,
  };
}

function coerceField<T>(
  raw: unknown,
  parser: (v: unknown) => T | null
): ExtractedField<T> {
  if (raw && typeof raw === 'object' && 'value' in raw) {
    const obj = raw as Record<string, unknown>;
    const val = parser(obj.value);
    const conf =
      typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)
        ? Math.max(0, Math.min(1, obj.confidence))
        : val !== null
          ? 0.85
          : 0.2;
    return {
      value: val,
      confidence: Number(conf.toFixed(2)),
      ...(typeof obj.sourceSnippet === 'string'
        ? { sourceSnippet: obj.sourceSnippet.slice(0, 140) }
        : {}),
    };
  }
  const val = parser(raw);
  return {
    value: val,
    confidence: val !== null ? 0.8 : 0.2,
  };
}

const asStr = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

const asNum = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v * 100) / 100;
  if (typeof v === 'string') return parseMoney(v);
  return null;
};

export function normalizeAiExtraction(
  raw: unknown,
  method: ExtractionMethod
): InvoiceExtraction {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = Array.isArray(data.lineItems) ? data.lineItems : [];
  const lineItems: LineItem[] = rawItems.map((item, idx) => {
    const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      id: typeof rec.id === 'string' ? rec.id : `li-${idx + 1}`,
      description: typeof rec.description === 'string' ? rec.description : 'Line item',
      quantity: asNum(rec.quantity),
      unitPrice: asNum(rec.unitPrice),
      lineTotal: asNum(rec.lineTotal),
      taxRate: asNum(rec.taxRate),
      confidence:
        typeof rec.confidence === 'number' && Number.isFinite(rec.confidence)
          ? Math.max(0, Math.min(1, rec.confidence))
          : 0.85,
    };
  });

  const warnings = Array.isArray(data.warnings)
    ? data.warnings.filter((w): w is string => typeof w === 'string')
    : [];

  return {
    vendorName: coerceField(data.vendorName, asStr),
    vendorTaxId: coerceField(data.vendorTaxId, asStr),
    vendorAddress: coerceField(data.vendorAddress, asStr),
    invoiceNumber: coerceField(data.invoiceNumber, asStr),
    purchaseOrderNumber: coerceField(data.purchaseOrderNumber, asStr),
    invoiceDate: coerceField(data.invoiceDate, (v) => {
      const s = asStr(v);
      return s ? normalizeDateString(s) ?? s : null;
    }),
    dueDate: coerceField(data.dueDate, (v) => {
      const s = asStr(v);
      return s ? normalizeDateString(s) ?? s : null;
    }),
    currency: coerceField(data.currency, (v) => asStr(v)?.toUpperCase() ?? null),
    subtotal: coerceField(data.subtotal, asNum),
    taxAmount: coerceField(data.taxAmount, asNum),
    totalAmount: coerceField(data.totalAmount, asNum),
    bankAccountLast4: coerceField(data.bankAccountLast4, asStr),
    lineItems,
    extractionMethod: method,
    rawText: typeof data.rawText === 'string' ? data.rawText : undefined,
    warnings,
  };
}
