import { CouncilSettings, LedgerRecord } from './types';

export const DEFAULT_SETTINGS: CouncilSettings = {
  autoApproveLimit: 5000,
  requirePurchaseOrder: true,
  defaultCurrency: 'USD',
  aiProvider: 'auto',
  apiKey: '',
  openAiBaseUrl: 'https://api.openai.com/v1',
  openAiModel: 'gpt-4o-mini',
};

export const SEED_LEDGER: LedgerRecord[] = [
  {
    id: 'led-001',
    vendorName: 'Northside Civil Works Ltd',
    vendorNormalized: 'northside civil works',
    invoiceNumber: 'INV-2026-0418',
    invoiceNumberNormalized: 'INV20260418',
    purchaseOrderNumber: 'PO-7741',
    invoiceDate: '2026-11-18',
    totalAmount: 3240.0,
    currency: 'USD',
    status: 'paid',
    recordedAt: '2026-11-20T09:15:00Z',
    recordedBy: 'A. Patel (AP Clerk)',
    notes: 'Stormwater grate replacement — Ward 4',
  },
  {
    id: 'led-002',
    vendorName: 'Metro Fleet Maintenance Inc.',
    vendorNormalized: 'metro fleet maintenance',
    invoiceNumber: 'MF-8891',
    invoiceNumberNormalized: 'MF8891',
    purchaseOrderNumber: 'PO-7690',
    invoiceDate: '2026-11-24',
    totalAmount: 1875.5,
    currency: 'USD',
    status: 'paid',
    recordedAt: '2026-11-26T14:40:00Z',
    recordedBy: 'M. Chen (AP Clerk)',
    notes: 'Refuse truck hydraulic service',
  },
  {
    id: 'led-003',
    vendorName: 'GreenPark Grounds & Arboriculture',
    vendorNormalized: 'greenpark grounds arboriculture',
    invoiceNumber: 'GP-1102',
    invoiceNumberNormalized: 'GP1102',
    purchaseOrderNumber: 'PO-7802',
    invoiceDate: '2026-11-29',
    totalAmount: 4120.0,
    currency: 'USD',
    status: 'approved',
    recordedAt: '2026-12-01T11:05:00Z',
    recordedBy: 'A. Patel (AP Clerk)',
    notes: 'Winter tree pruning along Riverwalk',
  },
  {
    id: 'led-004',
    vendorName: 'Civic IT & Print Supplies LLC',
    vendorNormalized: 'civic it print supplies',
    invoiceNumber: 'CIS-3049',
    invoiceNumberNormalized: 'CIS3049',
    purchaseOrderNumber: null,
    invoiceDate: '2026-12-02',
    totalAmount: 940.25,
    currency: 'USD',
    status: 'held',
    recordedAt: '2026-12-03T16:20:00Z',
    recordedBy: 'R. Gomez (AP Lead)',
    notes: 'Held pending department PO confirmation',
  },
];

const LEDGER_STORAGE_KEY = 'council_invoice_triage_ledger_v1';
const SETTINGS_STORAGE_KEY = 'council_invoice_triage_settings_v1';

export function loadLedger(): LedgerRecord[] {
  if (typeof window === 'undefined') return SEED_LEDGER;
  try {
    const raw = window.localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) return SEED_LEDGER;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_LEDGER;
  } catch {
    return SEED_LEDGER;
  }
}

export function saveLedger(records: LedgerRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetLedger(): LedgerRecord[] {
  saveLedger(SEED_LEDGER);
  return SEED_LEDGER;
}

export function loadSettings(): CouncilSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: CouncilSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
