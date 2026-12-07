export type ExtractionMethod = 'gemini-vision' | 'openai-vision' | 'local-ocr';

export interface ExtractedField<T> {
  value: T | null;
  confidence: number; // 0.0 to 1.0
  sourceSnippet?: string;
  editedByClerk?: boolean;
}

export interface LineItem {
  id: string;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  taxRate?: number | null;
  confidence: number;
}

export interface InvoiceExtraction {
  vendorName: ExtractedField<string>;
  vendorTaxId: ExtractedField<string>;
  vendorAddress: ExtractedField<string>;
  invoiceNumber: ExtractedField<string>;
  purchaseOrderNumber: ExtractedField<string>;
  invoiceDate: ExtractedField<string>;
  dueDate: ExtractedField<string>;
  currency: ExtractedField<string>;
  subtotal: ExtractedField<number>;
  taxAmount: ExtractedField<number>;
  totalAmount: ExtractedField<number>;
  bankAccountLast4: ExtractedField<string>;
  lineItems: LineItem[];
  extractionMethod: ExtractionMethod;
  rawText?: string;
  warnings: string[];
}

export type CheckSeverity = 'pass' | 'warning' | 'critical';

export type CheckCategory =
  | 'duplicate'
  | 'arithmetic'
  | 'completeness'
  | 'dates'
  | 'confidence'
  | 'policy';

export interface ValidationCheck {
  id: string;
  category: CheckCategory;
  severity: CheckSeverity;
  title: string;
  detail: string;
  affectedFields: string[];
}

export interface DuplicateMatch {
  matchedRecordId: string;
  matchedInvoiceNumber: string;
  matchedVendorName: string;
  matchedDate: string;
  matchedTotal: number;
  matchedCurrency: string;
  matchedStatus: 'paid' | 'approved' | 'held';
  matchType: 'file-hash' | 'exact-invoice' | 'near-invoice' | 'vendor-amount-date';
  reason: string;
}

export type TriageStatus = 'safe_to_approve' | 'needs_review' | 'hold_escalate';

export interface MathBreakdown {
  lineItemsSum: number | null;
  subtotalDiff: number | null;
  totalDiff: number | null;
  lineItemErrors: number;
}

export interface ValidationReport {
  triageStatus: TriageStatus;
  trustScore: number;
  summaryReason: string;
  checks: ValidationCheck[];
  duplicateMatches: DuplicateMatch[];
  mathBreakdown: MathBreakdown;
}

export interface LedgerRecord {
  id: string;
  vendorName: string;
  vendorNormalized: string;
  invoiceNumber: string;
  invoiceNumberNormalized: string;
  purchaseOrderNumber: string | null;
  invoiceDate: string;
  totalAmount: number;
  currency: string;
  status: 'paid' | 'approved' | 'held';
  recordedAt: string;
  recordedBy: string;
  notes?: string;
  fileHash?: string;
}

export interface CouncilSettings {
  autoApproveLimit: number;
  requirePurchaseOrder: boolean;
  defaultCurrency: string;
  aiProvider: 'auto' | 'gemini' | 'openai' | 'local-ocr';
  apiKey: string;
  openAiBaseUrl?: string;
  openAiModel?: string;
}

export interface InvoiceQueueItem {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  fileHash: string;
  uploadedAt: string;
  status: 'extracting' | 'ready' | 'error' | 'approved' | 'held';
  errorMessage?: string;
  extraction?: InvoiceExtraction;
  validation?: ValidationReport;
  clerkNote?: string;
}
