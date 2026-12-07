export interface SampleInvoiceSpec {
  id: string;
  label: string;
  badge: string;
  description: string;
  fileName: string;
  messyScan?: boolean;
  lines: Array<{
    text: string;
    bold?: boolean;
    size?: number;
    yOffset?: number;
  }>;
  /** Plain text snapshot used in automated tests alongside the rendered PNG */
  referenceText: string;
}

export const SAMPLE_INVOICES: SampleInvoiceSpec[] = [
  {
    id: 'clean-digital',
    label: '1. Clean Supplier Invoice',
    badge: 'Safe path',
    description: 'Clear layout, valid PO, math reconciles, under $5,000 limit.',
    fileName: 'harborview-INV-2026-0912.png',
    lines: [
      { text: 'Harborview Electrical Services', bold: true, size: 24 },
      { text: '142 Dockyard Road, Harbor District   Tax ID: EIN 84-2291044', size: 14 },
      { text: 'TAX INVOICE', bold: true, size: 20, yOffset: 16 },
      { text: 'Invoice Number: INV-2026-0912', size: 15, yOffset: 8 },
      { text: 'Purchase Order: PO-7850', size: 15 },
      { text: 'Invoice Date: 2026-12-03', size: 15 },
      { text: 'Due Date: 2027-01-02', size: 15 },
      { text: 'Bill To: City Council Accounts Payable', size: 15, yOffset: 10 },
      { text: 'Description                        Qty    Unit Price    Line Total', bold: true, size: 14, yOffset: 16 },
      { text: 'LED Streetlight Ballast Replace     10       145.00       1450.00', size: 14 },
      { text: 'Junction Box Weatherproofing         5       140.00        700.00', size: 14 },
      { text: 'Subtotal: $2,150.00', size: 15, yOffset: 18 },
      { text: 'Tax (10%): $215.00', size: 15 },
      { text: 'Total Due: $2,365.00 USD', bold: true, size: 17 },
      { text: 'Remit Bank Account: ****4819', size: 14, yOffset: 12 },
    ],
    referenceText: [
      'Harborview Electrical Services',
      '142 Dockyard Road, Harbor District   Tax ID: EIN 84-2291044',
      'TAX INVOICE',
      'Invoice Number: INV-2026-0912',
      'Purchase Order: PO-7850',
      'Invoice Date: 2026-12-03',
      'Due Date: 2027-01-02',
      'Bill To: City Council Accounts Payable',
      'LED Streetlight Ballast Replace   10   145.00   1450.00',
      'Junction Box Weatherproofing   5   140.00   700.00',
      'Subtotal: $2,150.00',
      'Tax (10%): $215.00',
      'Total Due: $2,365.00 USD',
      'Remit Bank Account: ****4819',
    ].join('\n'),
  },
  {
    id: 'duplicate-paid',
    label: '2. Duplicate of Paid Invoice',
    badge: 'Duplicate trap',
    description: 'Re-submitted invoice INV-2026-0418 from Northside Civil Works (already paid).',
    fileName: 'northside-INV-2026-0418-reissue.png',
    lines: [
      { text: 'Northside Civil Works Ltd', bold: true, size: 24 },
      { text: '88 Quarry Avenue   Tax ID: EIN 71-9034112', size: 14 },
      { text: 'INVOICE (COPY)', bold: true, size: 20, yOffset: 16 },
      { text: 'Invoice No: INV-2026-0418', size: 15, yOffset: 8 },
      { text: 'Purchase Order: PO-7741', size: 15 },
      { text: 'Invoice Date: 2026-11-18', size: 15 },
      { text: 'Due Date: 2026-12-18', size: 15 },
      { text: 'Stormwater Grate Replacement Ward 4   1   2945.45   2945.45', size: 14, yOffset: 18 },
      { text: 'Subtotal: $2,945.45', size: 15, yOffset: 18 },
      { text: 'Tax: $294.55', size: 15 },
      { text: 'Total Due: $3,240.00 USD', bold: true, size: 17 },
    ],
    referenceText: [
      'Northside Civil Works Ltd',
      '88 Quarry Avenue   Tax ID: EIN 71-9034112',
      'INVOICE (COPY)',
      'Invoice No: INV-2026-0418',
      'Purchase Order: PO-7741',
      'Invoice Date: 2026-11-18',
      'Due Date: 2026-12-18',
      'Stormwater Grate Replacement Ward 4   1   2945.45   2945.45',
      'Subtotal: $2,945.45',
      'Tax: $294.55',
      'Total Due: $3,240.00 USD',
    ].join('\n'),
  },
  {
    id: 'math-mismatch',
    label: '3. Altered / Math Mismatch',
    badge: 'Math error',
    description: 'Subtotal ($1,800) + Tax ($180) = $1,980, but Total Due prints $2,180.00.',
    fileName: 'apex-surfacing-ARS-4420.png',
    lines: [
      { text: 'Apex Road Surfacing Co.', bold: true, size: 24 },
      { text: '19 Industrial Pkwy   Tax ID: EIN 52-4418001', size: 14 },
      { text: 'INVOICE', bold: true, size: 20, yOffset: 16 },
      { text: 'Invoice Number: ARS-4420', size: 15, yOffset: 8 },
      { text: 'P.O. Number: PO-7888', size: 15 },
      { text: 'Invoice Date: 2026-12-01', size: 15 },
      { text: 'Due Date: 2026-12-31', size: 15 },
      { text: 'Cold Mix Asphalt Patching (Tons)    6   200.00   1200.00', size: 14, yOffset: 18 },
      { text: 'Traffic Cone & Crew Mobilization    1   600.00    600.00', size: 14 },
      { text: 'Subtotal: $1,800.00', size: 15, yOffset: 18 },
      { text: 'Tax: $180.00', size: 15 },
      { text: 'Total Due: $2,180.00 USD', bold: true, size: 17 },
    ],
    referenceText: [
      'Apex Road Surfacing Co.',
      '19 Industrial Pkwy   Tax ID: EIN 52-4418001',
      'INVOICE',
      'Invoice Number: ARS-4420',
      'P.O. Number: PO-7888',
      'Invoice Date: 2026-12-01',
      'Due Date: 2026-12-31',
      'Cold Mix Asphalt Patching   6   200.00   1200.00',
      'Traffic Cone & Crew Mobilization   1   600.00   600.00',
      'Subtotal: $1,800.00',
      'Tax: $180.00',
      'Total Due: $2,180.00 USD',
    ].join('\n'),
  },
  {
    id: 'messy-scan',
    label: '4. Messy Skewed Scan',
    badge: 'Noisy OCR',
    description: 'Tilted, low-contrast scan with speckle noise to test OCR limits.',
    fileName: 'valley-waste-scan-VW-774.png',
    messyScan: true,
    lines: [
      { text: 'Valley Waste & Recycling', bold: true, size: 22 },
      { text: '405 Depot Lane', size: 14 },
      { text: 'Invoice No: VW-774', size: 15, yOffset: 14 },
      { text: 'Invoice Date: 29/11/2026', size: 15 },
      { text: 'Bin Haulage - Civic Depot   3   310.00   930.00', size: 14, yOffset: 14 },
      { text: 'Subtotal: $930.00', size: 15, yOffset: 14 },
      { text: 'Tax: $93.00', size: 15 },
      { text: 'Total Due: $1,023.00 USD', bold: true, size: 16 },
    ],
    referenceText: [
      'Valley Waste & Recycling',
      '405 Depot Lane',
      'Invoice No: VW-774',
      'Invoice Date: 29/11/2026',
      'Bin Haulage - Civic Depot   3   310.00   930.00',
      'Subtotal: $930.00',
      'Tax: $93.00',
      'Total Due: $1,023.00 USD',
    ].join('\n'),
  },
  {
    id: 'over-limit-no-po',
    label: '5. Over Limit & Missing PO',
    badge: 'Policy hold',
    description: 'Clean math ($8,450), but lacks a Purchase Order and exceeds $5,000 limit.',
    fileName: 'metro-bridge-MBE-2026-88.png',
    lines: [
      { text: 'Metro Bridge Engineering', bold: true, size: 24 },
      { text: '710 Civic Plaza   Tax ID: EIN 91-3302190', size: 14 },
      { text: 'TAX INVOICE', bold: true, size: 20, yOffset: 16 },
      { text: 'Invoice Number: MBE-2026-88', size: 15, yOffset: 8 },
      { text: 'Purchase Order: N/A', size: 15 },
      { text: 'Invoice Date: 2026-12-04', size: 15 },
      { text: 'Due Date: 2027-01-03', size: 15 },
      { text: 'Structural Pier Ultrasonic Inspection   2   3840.91   7681.82', size: 14, yOffset: 18 },
      { text: 'Subtotal: $7,681.82', size: 15, yOffset: 18 },
      { text: 'Tax (10%): $768.18', size: 15 },
      { text: 'Total Due: $8,450.00 USD', bold: true, size: 17 },
    ],
    referenceText: [
      'Metro Bridge Engineering',
      '710 Civic Plaza   Tax ID: EIN 91-3302190',
      'TAX INVOICE',
      'Invoice Number: MBE-2026-88',
      'Purchase Order: N/A',
      'Invoice Date: 2026-12-04',
      'Due Date: 2027-01-03',
      'Structural Pier Ultrasonic Inspection   2   3840.91   7681.82',
      'Subtotal: $7,681.82',
      'Tax (10%): $768.18',
      'Total Due: $8,450.00 USD',
    ].join('\n'),
  },
  {
    id: 'stale-credit-note',
    label: '6. Stale / Credit Adjustment',
    badge: 'Edge case',
    description: 'Over 180 days old (2025-11-10) with negative total (-$420.00).',
    fileName: 'oakridge-CR-2025-119.png',
    lines: [
      { text: 'Oakridge Stationery Ltd', bold: true, size: 24 },
      { text: '22 Market Street   Tax ID: EIN 33-1188220', size: 14 },
      { text: 'CREDIT NOTE', bold: true, size: 20, yOffset: 16 },
      { text: 'Invoice Number: CR-2025-119', size: 15, yOffset: 8 },
      { text: 'Purchase Order: PO-6104', size: 15 },
      { text: 'Invoice Date: 2025-11-10', size: 15 },
      { text: 'Returned Laser Toner Cartridges   4   -105.00   -420.00', size: 14, yOffset: 18 },
      { text: 'Subtotal: -$420.00', size: 15, yOffset: 18 },
      { text: 'Tax: $0.00', size: 15 },
      { text: 'Total Due: -$420.00 USD', bold: true, size: 17 },
    ],
    referenceText: [
      'Oakridge Stationery Ltd',
      '22 Market Street   Tax ID: EIN 33-1188220',
      'CREDIT NOTE',
      'Invoice Number: CR-2025-119',
      'Purchase Order: PO-6104',
      'Invoice Date: 2025-11-10',
      'Returned Laser Toner Cartridges   4   -105.00   -420.00',
      'Subtotal: -$420.00',
      'Tax: $0.00',
      'Total Due: -$420.00 USD',
    ].join('\n'),
  },
];

export async function renderSampleInvoiceFile(spec: SampleInvoiceSpec): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1050;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Paper background
  ctx.fillStyle = spec.messyScan ? '#eceae2' : '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  if (spec.messyScan) {
    // Simulate crooked scanner feed
    ctx.translate(450, 525);
    ctx.rotate((2.1 * Math.PI) / 180);
    ctx.translate(-450, -525);
  }

  // Subtle document border
  ctx.strokeStyle = spec.messyScan ? '#b8b3a6' : '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, 804, 954);

  let y = 110;
  for (const line of spec.lines) {
    y += line.yOffset ?? 0;
    const size = line.size ?? 15;
    ctx.font = `${line.bold ? 'bold ' : ''}${size}px "Courier New", monospace`;
    ctx.fillStyle = spec.messyScan ? '#3b3d42' : '#0f172a';
    ctx.fillText(line.text, 80, y);
    y += size + 16;
  }

  if (spec.messyScan) {
    // Add light scan speckles & coffee ring stain
    ctx.fillStyle = 'rgba(90, 85, 75, 0.14)';
    for (let i = 0; i < 180; i++) {
      const sx = (i * 73) % 860 + 20;
      const sy = (i * 137) % 1010 + 20;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.strokeStyle = 'rgba(130, 95, 55, 0.18)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(680, 740, 85, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to render sample PNG'))), 'image/png');
  });
  return new File([blob], spec.fileName, { type: 'image/png' });
}
