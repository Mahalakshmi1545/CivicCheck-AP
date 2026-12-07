'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  FileText,
  FlaskConical,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  UploadCloud,
  User,
} from 'lucide-react';
import {
  CouncilSettings,
  ExtractedField,
  InvoiceExtraction,
  InvoiceQueueItem,
  LedgerRecord,
  LineItem,
  TriageStatus,
} from '@/lib/types';
import {
  DEFAULT_SETTINGS,
  loadLedger,
  loadSettings,
  resetLedger,
  saveLedger,
  saveSettings,
} from '@/lib/ledger';
import {
  sanitizeInvoiceHistory,
  saveUserInvoiceHistory,
  subscribeUserInvoiceHistory,
} from '@/lib/firebaseStore';
import {
  normalizeInvoiceNumber,
  normalizeVendorName,
  validateInvoice,
} from '@/lib/validation';
import { extractInvoiceFromText } from '@/lib/heuristicExtractor';
import { processDocumentInBrowser } from '@/lib/pdfClient';
import { renderSampleInvoiceFile, SAMPLE_INVOICES } from '@/lib/sampleInvoices';
import { DashboardView } from './DashboardView';
import { DocumentViewer } from './DocumentViewer';
import { VerificationLogView } from './VerificationLogView';

type NavTab = 'upload' | 'dashboard' | 'verification-log' | 'settings';

interface QueueItemWithPreview extends InvoiceQueueItem {
  previewPages: string[];
  progressMessage?: string;
}

const STATUS_BANNER: Record<
  TriageStatus,
  {
    headline: string;
    subtitle: string;
    container: string;
    iconColor: string;
  }
> = {
  safe_to_approve: {
    headline: 'Overall Status: SAFE TO APPROVE',
    subtitle: 'All key details match and no critical issues found.',
    container: 'border-emerald-300 bg-emerald-50 text-emerald-950',
    iconColor: 'text-emerald-600',
  },
  needs_review: {
    headline: 'Overall Status: NEEDS REVIEW',
    subtitle: 'Review the flagged fields or policy warnings below before approval.',
    container: 'border-amber-300 bg-amber-50 text-amber-950',
    iconColor: 'text-amber-600',
  },
  hold_escalate: {
    headline: 'Overall Status: REJECT',
    subtitle: 'Critical duplicate, arithmetic error, or missing mandatory fields detected.',
    container: 'border-rose-300 bg-rose-50 text-rose-950',
    iconColor: 'text-rose-600',
  },
};

function FieldStatusDot({
  field,
  required = false,
}: {
  field: ExtractedField<string | number>;
  required?: boolean;
}) {
  const missing = field.value === null || field.value === '';
  if (field.editedByClerk && !missing) {
    return (
      <span title="Clerk verified">
        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
      </span>
    );
  }
  if (missing) {
    return required ? (
      <span title="Missing required field">
        <AlertOctagon className="h-5 w-5 text-rose-600" />
      </span>
    ) : (
      <span title="Field not detected">
        <AlertTriangle className="h-5 w-5 text-amber-500" />
      </span>
    );
  }
  if (field.confidence < 0.55) {
    return (
      <span title={`Low confidence (${Math.round(field.confidence * 100)}%)`}>
        <AlertOctagon className="h-5 w-5 text-rose-600" />
      </span>
    );
  }
  if (field.confidence < 0.78) {
    return (
      <span title={`Spot-check (${Math.round(field.confidence * 100)}%)`}>
        <AlertTriangle className="h-5 w-5 text-amber-500" />
      </span>
    );
  }
  return (
    <span title={`Verified (${Math.round(field.confidence * 100)}% confidence)`}>
      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
    </span>
  );
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function restoreHistoryItems(records: InvoiceQueueItem[]): QueueItemWithPreview[] {
  return records.map((item) => {
    const interrupted = item.status === 'extracting';
    return {
      ...item,
      status: interrupted ? 'error' : item.status,
      errorMessage: interrupted
        ? 'Processing was interrupted. Upload the invoice again.'
        : item.errorMessage,
      previewPages: [],
      progressMessage: undefined,
    };
  });
}

export function TriageWorkspace({
  initialTab = 'upload',
  userId,
  userEmail,
  onSignOut,
}: {
  initialTab?: NavTab;
  userId?: string;
  userEmail?: string;
  onSignOut?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<NavTab>(initialTab);
  const [ledger, setLedger] = useState<LedgerRecord[]>([]);
  const [settings, setSettings] = useState<CouncilSettings>(DEFAULT_SETTINGS);
  const [queue, setQueue] = useState<QueueItemWithPreview[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [historyReady, setHistoryReady] = useState(false);
  const [historySyncError, setHistorySyncError] = useState<string | null>(null);
  const [showSampleDatasets, setShowSampleDatasets] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const historyUserIdRef = useRef<string | null>(null);
  const historyFingerprintRef = useRef<string | null>(null);

  useEffect(() => {
    setLedger(loadLedger());
    setSettings(loadSettings());
  }, []);

  useEffect(() => {
    setHistoryReady(false);
    setActionFeedback(null);
    setHistorySyncError(null);
    historyUserIdRef.current = null;
    historyFingerprintRef.current = null;
    if (!userId) {
      setQueue([]);
      setSelectedId(null);
      setHistoryReady(true);
      return;
    }

    let active = true;
    const legacyKey = `civiccheck.invoiceHistory.${userId}`;
    const applyHistory = (records: InvoiceQueueItem[], isRemote: boolean) => {
      const restored = restoreHistoryItems(records);
      historyUserIdRef.current = userId;
      historyFingerprintRef.current = isRemote
        ? JSON.stringify(sanitizeInvoiceHistory(records))
        : records.length === 0
          ? JSON.stringify([])
          : null;
      setQueue(restored);
      setSelectedId(restored[0]?.id ?? null);
      setHistoryReady(true);

      if (isRemote) {
        try {
          localStorage.removeItem(legacyKey);
        } catch {
          // Keep the cloud history usable if browser storage is unavailable.
        }
      }
    };

    const unsubscribe = subscribeUserInvoiceHistory(
      userId,
      (remoteRecords, exists) => {
        if (!active) return;
        if (exists) {
          applyHistory(remoteRecords, true);
          return;
        }

        try {
          const saved = localStorage.getItem(legacyKey);
          const localRecords = saved ? (JSON.parse(saved) as InvoiceQueueItem[]) : [];
          applyHistory(Array.isArray(localRecords) ? localRecords : [], false);
        } catch {
          applyHistory([], false);
        }
      },
      (error) => {
        if (!active) return;
        const message = `Could not load invoice history from Firebase: ${error}`;
        setActionFeedback(message);
        setHistorySyncError(message);
        try {
          const saved = localStorage.getItem(legacyKey);
          const localRecords = saved ? (JSON.parse(saved) as InvoiceQueueItem[]) : [];
          applyHistory(Array.isArray(localRecords) ? localRecords : [], false);
        } catch {
          applyHistory([], false);
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  useEffect(() => {
    if (
      !userId ||
      !historyReady ||
      historyUserIdRef.current !== userId
    ) return;

    const items = queue.map(({ previewPages, progressMessage, ...item }) => item);
    const fingerprint = JSON.stringify(sanitizeInvoiceHistory(items));
    if (historyFingerprintRef.current === fingerprint) return;
    historyFingerprintRef.current = fingerprint;

    void saveUserInvoiceHistory(userId, items)
      .then(() => {
        if (historyUserIdRef.current === userId && historyFingerprintRef.current === fingerprint) {
          setHistorySyncError(null);
        }
        try {
          localStorage.removeItem(`civiccheck.invoiceHistory.${userId}`);
        } catch {
          // Firebase remains the source of truth if browser storage is unavailable.
        }
      })
      .catch((error: unknown) => {
        if (historyUserIdRef.current !== userId || historyFingerprintRef.current !== fingerprint) {
          return;
        }
        const detail = error instanceof Error ? error.message : 'Firebase write failed';
        const message = `Invoice history could not be saved to Firebase: ${detail}`;
        setActionFeedback(message);
        setHistorySyncError(message);
      });
  }, [historyReady, queue, userId]);

  useEffect(() => {
    setQueue((prev) =>
      prev.map((item) => {
        if (!item.extraction) return item;
        return {
          ...item,
          validation: validateInvoice(item.extraction, ledger, settings, item.fileHash),
        };
      })
    );
  }, [ledger, settings]);

  const selectedItem = useMemo(
    () => queue.find((q) => q.id === selectedId) ?? queue[0] ?? null,
    [queue, selectedId]
  );

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;
      setActiveTab('upload');
      setActionFeedback(null);

      for (const file of fileArray) {
        const id = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const placeholder: QueueItemWithPreview = {
          id,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || 'application/octet-stream',
          fileHash: '',
          uploadedAt: new Date().toISOString(),
          status: 'extracting',
          previewPages: [],
          progressMessage: 'Preparing document...',
        };

        setQueue((prev) => [placeholder, ...prev]);
        setSelectedId(id);

        try {
          const shouldTryRemoteAi = settings.aiProvider !== 'local-ocr';
          const processed = await processDocumentInBrowser(file, {
            runLocalOcrIfNeeded: true,
            onProgress: (msg) => {
              setQueue((prev) =>
                prev.map((q) => (q.id === id ? { ...q, progressMessage: msg } : q))
              );
            },
          });

          let extraction: InvoiceExtraction | null = null;

          if (shouldTryRemoteAi) {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === id ? { ...q, progressMessage: 'Running AI field extraction...' } : q
              )
            );
            try {
              const res = await fetch('/api/extract', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  provider: settings.aiProvider,
                  apiKey: settings.apiKey,
                  openAiBaseUrl: settings.openAiBaseUrl,
                  openAiModel: settings.openAiModel,
                  images: processed.previewPages,
                  extractedText: processed.extractedText,
                }),
              });
              const payload = await res.json();
              if (res.ok && payload.extraction) {
                extraction = {
                  ...payload.extraction,
                  rawText: processed.extractedText || payload.extraction.rawText,
                };
              } else if (!payload.fallbackRequired && payload.error) {
                throw new Error(payload.error);
              }
            } catch (aiErr) {
              if (settings.aiProvider === 'gemini' || settings.aiProvider === 'openai') {
                throw aiErr;
              }
            }
          }

          if (!extraction) {
            extraction = extractInvoiceFromText(processed.extractedText, 'local-ocr');
          }

          const validation = validateInvoice(
            extraction,
            ledger,
            settings,
            processed.fileHash
          );

          setQueue((prev) =>
            prev.map((q) =>
              q.id === id
                ? {
                    ...q,
                    fileHash: processed.fileHash,
                    previewPages: processed.previewPages,
                    status: 'ready',
                    extraction,
                    validation,
                    progressMessage: undefined,
                  }
                : q
            )
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to process file';
          setQueue((prev) =>
            prev.map((q) =>
              q.id === id
                ? { ...q, status: 'error', errorMessage: msg, progressMessage: undefined }
                : q
            )
          );
        }
      }
    },
    [ledger, settings]
  );

  const loadSample = async (sampleId: string) => {
    const spec = SAMPLE_INVOICES.find((s) => s.id === sampleId);
    if (!spec) return;
    const file = await renderSampleInvoiceFile(spec);
    await handleFiles([file]);
  };

  const updateSelectedExtraction = (
    updater: (prev: InvoiceExtraction) => InvoiceExtraction
  ) => {
    if (!selectedItem?.extraction) return;
    const nextExtraction = updater(selectedItem.extraction);
    const nextValidation = validateInvoice(
      nextExtraction,
      ledger,
      settings,
      selectedItem.fileHash
    );
    setQueue((prev) =>
      prev.map((q) =>
        q.id === selectedItem.id
          ? { ...q, extraction: nextExtraction, validation: nextValidation }
          : q
      )
    );
  };

  const updateTextField = (
    key:
      | 'vendorName'
      | 'invoiceNumber'
      | 'purchaseOrderNumber'
      | 'invoiceDate'
      | 'dueDate'
      | 'currency',
    rawVal: string
  ) => {
    updateSelectedExtraction((prev) => {
      const current = prev[key] as ExtractedField<string>;
      return {
        ...prev,
        [key]: {
          ...current,
          value: rawVal.trim() === '' ? null : rawVal,
          confidence: 1,
          editedByClerk: true,
        },
      };
    });
  };

  const updateNumberField = (
    key: 'subtotal' | 'taxAmount' | 'totalAmount',
    rawVal: string
  ) => {
    const parsed = rawVal.trim() === '' ? null : Number(rawVal);
    updateSelectedExtraction((prev) => {
      const current = prev[key] as ExtractedField<number>;
      return {
        ...prev,
        [key]: {
          ...current,
          value: parsed !== null && Number.isFinite(parsed) ? parsed : null,
          confidence: 1,
          editedByClerk: true,
        },
      };
    });
  };

  const updateLineItem = (idx: number, patch: Partial<LineItem>) => {
    updateSelectedExtraction((prev) => {
      const nextItems = prev.lineItems.map((item, i) =>
        i === idx ? { ...item, ...patch, confidence: 1 } : item
      );
      return { ...prev, lineItems: nextItems };
    });
  };

  const addLineItem = () => {
    updateSelectedExtraction((prev) => ({
      ...prev,
      lineItems: [
        ...prev.lineItems,
        {
          id: `li-${Date.now()}`,
          description: '',
          quantity: 1,
          unitPrice: 0,
          lineTotal: 0,
          confidence: 1,
        },
      ],
    }));
  };

  const removeLineItem = (idx: number) => {
    updateSelectedExtraction((prev) => ({
      ...prev,
      lineItems: prev.lineItems.filter((_, i) => i !== idx),
    }));
  };

  const recordDecision = (decision: 'approved' | 'held') => {
    if (!selectedItem?.extraction || !selectedItem.validation) return;
    const ext = selectedItem.extraction;

    if (
      decision === 'approved' &&
      selectedItem.validation.triageStatus === 'hold_escalate' &&
      !selectedItem.clerkNote?.trim()
    ) {
      setActionFeedback(
        'Cannot approve: this invoice has a critical REJECT flag. Add a Clerk Note explaining your override reason first, or click Flag for Review.'
      );
      return;
    }

    const newRecord: LedgerRecord = {
      id: `led-${Date.now()}`,
      vendorName: ext.vendorName.value ?? 'Unknown Vendor',
      vendorNormalized: normalizeVendorName(ext.vendorName.value),
      invoiceNumber: ext.invoiceNumber.value ?? 'UNKNOWN',
      invoiceNumberNormalized: normalizeInvoiceNumber(ext.invoiceNumber.value),
      purchaseOrderNumber: ext.purchaseOrderNumber.value,
      invoiceDate: ext.invoiceDate.value ?? new Date().toISOString().slice(0, 10),
      totalAmount: ext.totalAmount.value ?? 0,
      currency: ext.currency.value ?? settings.defaultCurrency,
      status: decision,
      recordedAt: new Date().toISOString(),
      recordedBy: 'Accounts Clerk',
      notes: selectedItem.clerkNote?.trim() || undefined,
      fileHash: selectedItem.fileHash || undefined,
    };

    const nextLedger = [newRecord, ...ledger];
    setLedger(nextLedger);
    saveLedger(nextLedger);

    setQueue((prev) =>
      prev.map((q) => (q.id === selectedItem.id ? { ...q, status: decision } : q))
    );

    setActionFeedback(
      decision === 'approved'
        ? 'Invoice approved and recorded to the council payment ledger.'
        : 'Invoice flagged and held in the ledger for supervisor review.'
    );
  };

  const downloadReport = () => {
    if (!selectedItem?.extraction) return;
    const payload = {
      fileName: selectedItem.fileName,
      fileHash: selectedItem.fileHash,
      riskAssessment:
        selectedItem.validation?.triageStatus === 'safe_to_approve'
          ? 'SAFE TO APPROVE'
          : selectedItem.validation?.triageStatus === 'needs_review'
            ? 'NEEDS REVIEW'
            : 'REJECT',
      trustScore: selectedItem.validation?.trustScore,
      extraction: selectedItem.extraction,
      validationChecks: selectedItem.validation?.checks,
      clerkNote: selectedItem.clerkNote ?? '',
    };
    downloadBlob(
      `${selectedItem.fileName.replace(/\.[^.]+$/, '')}-report.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  };

  const downloadCsv = () => {
    if (!selectedItem?.extraction) return;
    const e = selectedItem.extraction;
    const v = selectedItem.validation;
    const headers = [
      'Vendor',
      'Invoice Number',
      'PO Number',
      'Invoice Date',
      'Due Date',
      'Currency',
      'Subtotal',
      'GST/Tax',
      'Total',
      'Risk Assessment',
      'Trust Score',
      'Clerk Note',
    ];
    const row = [
      e.vendorName.value ?? '',
      e.invoiceNumber.value ?? '',
      e.purchaseOrderNumber.value ?? '',
      e.invoiceDate.value ?? '',
      e.dueDate.value ?? '',
      e.currency.value ?? settings.defaultCurrency,
      e.subtotal.value ?? '',
      e.taxAmount.value ?? '',
      e.totalAmount.value ?? '',
      v?.triageStatus ?? '',
      v?.trustScore ?? '',
      selectedItem.clerkNote ?? '',
    ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`);

    downloadBlob(
      `${selectedItem.fileName.replace(/\.[^.]+$/, '')}-ap-export.csv`,
      `${headers.join(',')}\n${row.join(',')}\n`,
      'text/csv'
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100">
      {/* Hidden global file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Deep Navy Top Header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between bg-[#13294B] px-5 text-white shadow-md">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10">
            <Landmark className="h-6 w-6 text-white" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-300">City Council</div>
            <h1 className="text-lg font-bold leading-tight tracking-tight">
              Smart Invoice Reader
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {queue.length > 0 && (
            <span className="hidden rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200 sm:inline-block">
              {queue.length} invoice{queue.length > 1 ? 's' : ''} in session
            </span>
          )}
          <div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium">
            <User className="h-4 w-4 text-slate-200" />
            <span className="max-w-40 truncate">{userEmail ?? 'Accounts Clerk'}</span>
          </div>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Layout: Navy Sidebar + Content Area */}
      <div className="flex flex-1 flex-col md:flex-row">
        {/* Left Navy Sidebar */}
        <aside className="flex w-full shrink-0 flex-row justify-between bg-[#162F56] text-slate-200 md:w-56 md:flex-col">
          <nav className="flex flex-1 flex-row gap-1 p-2.5 md:flex-col md:p-3">
            {(
              [
                ['upload', 'Upload Invoice', UploadCloud],
                ['dashboard', 'Dashboard', LayoutDashboard],
                ['verification-log', 'Invoice History', ClipboardCheck],
                ['settings', 'Settings', SettingsIcon],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden border-t border-white/10 px-4 py-5 text-center md:block">
            <Landmark className="mx-auto mb-2 h-8 w-8 text-slate-400/70" />
            <div className="text-xs italic text-slate-300">
              Smarter Processing.
              <br />
              Fewer Errors.
            </div>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 overflow-auto p-4 sm:p-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              queue={queue}
              ledger={ledger}
              defaultCurrency={settings.defaultCurrency}
              onInspectInvoice={(id) => {
                setSelectedId(id);
                setActiveTab('upload');
              }}
              onResetLedger={() => setLedger(resetLedger())}
            />
          )}

          {activeTab === 'verification-log' && (
            <VerificationLogView
              queue={queue}
              historyError={historySyncError}
              onInspectQueueItem={(id) => {
                setSelectedId(id);
                setActiveTab('upload');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-[#13294B]">
                Council Policy &amp; AI Extraction Settings
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Configure approval limits, PO rules, and Vision AI or Local OCR extraction.
              </p>

              <div className="mt-6 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Clerk Fast-Track Limit
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={settings.autoApproveLimit}
                      onChange={(e) => {
                        const next = {
                          ...settings,
                          autoApproveLimit: Number(e.target.value) || 0,
                        };
                        setSettings(next);
                        saveSettings(next);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Default Council Currency
                    </label>
                    <select
                      value={settings.defaultCurrency}
                      onChange={(e) => {
                        const next = { ...settings, defaultCurrency: e.target.value };
                        setSettings(next);
                        saveSettings(next);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="AUD">AUD (A$)</option>
                      <option value="INR">INR (₹)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="CAD">CAD (C$)</option>
                      <option value="EUR">EUR (€)</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <input
                    type="checkbox"
                    checked={settings.requirePurchaseOrder}
                    onChange={(e) => {
                      const next = {
                        ...settings,
                        requirePurchaseOrder: e.target.checked,
                      };
                      setSettings(next);
                      saveSettings(next);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-800">
                      Require Purchase Order (PO) number
                    </div>
                    <div className="text-xs text-slate-500">
                      Flags invoices missing a PO as &ldquo;NEEDS REVIEW&rdquo;.
                    </div>
                  </div>
                </label>

                <div className="border-t border-slate-200 pt-4">
                  <label className="block text-sm font-medium text-slate-700">
                    Extraction Provider
                  </label>
                  <select
                    value={settings.aiProvider}
                    onChange={(e) => {
                      const next = {
                        ...settings,
                        aiProvider: e.target.value as CouncilSettings['aiProvider'],
                      };
                      setSettings(next);
                      saveSettings(next);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="auto">
                      Auto (Gemini Vision if key set, else Local OCR)
                    </option>
                    <option value="local-ocr">
                      Local OCR + Heuristic Only (Zero data leaves device)
                    </option>
                    <option value="gemini">Gemini Vision API</option>
                    <option value="openai">OpenAI-Compatible Vision API</option>
                  </select>

                  {settings.aiProvider !== 'local-ocr' && (
                    <div className="mt-3">
                      <label className="block text-xs font-medium text-slate-600">
                        API Key (optional — stored only in your browser)
                      </label>
                      <input
                        type="password"
                        value={settings.apiKey}
                        onChange={(e) => {
                          const next = { ...settings, apiKey: e.target.value };
                          setSettings(next);
                          saveSettings(next);
                        }}
                        placeholder="Leave blank to use Local OCR or server GEMINI_API_KEY"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    AI extracts fields, while deterministic rule checks verify totals,
                    duplicates, dates, and approval limits. AI never approves payments alone.
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="space-y-4">
              {queue.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#13294B]">Your invoice workspace</h2>
                    <p className="text-xs text-slate-500">
                      {queue.length} saved invoice{queue.length === 1 ? '' : 's'} in this browser account.
                      Upload your own file or try a sample dataset.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Upload your invoice
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSampleDatasets((visible) => !visible)}
                      className="rounded-lg bg-[#13294B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1d3d6b]"
                    >
                      {showSampleDatasets ? 'Hide sample datasets' : 'Try sample dataset'}
                    </button>
                  </div>
                  {showSampleDatasets && (
                    <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {SAMPLE_INVOICES.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          onClick={() => {
                            setShowSampleDatasets(false);
                            void loadSample(sample.id);
                          }}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-blue-300 hover:bg-blue-50/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">{sample.label}</span>
                            <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                              {sample.badge}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{sample.description}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {/* Top 2-Column Banner Row (Matches Reference Screenshot) */}
              {selectedItem ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  {/* Left: Processed / Upload another */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
                    }}
                    className={`flex items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition lg:col-span-5 ${
                      dragOver
                        ? 'border-[#2563EB] bg-blue-50'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {selectedItem.status === 'extracting' ? (
                        <Loader2 className="h-7 w-7 shrink-0 animate-spin text-[#2563EB]" />
                      ) : selectedItem.status === 'error' ? (
                        <AlertOctagon className="h-7 w-7 shrink-0 text-rose-600" />
                      ) : (
                        <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" />
                      )}
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {selectedItem.status === 'extracting'
                            ? 'Processing Invoice...'
                            : selectedItem.status === 'error'
                              ? 'Extraction Error'
                              : 'Invoice Processed Successfully!'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {selectedItem.progressMessage ||
                            'Review the extracted details below, or drop another file.'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      + Upload
                    </button>
                  </div>

                  {/* Right: Overall Status Banner */}
                  <div className="lg:col-span-7">
                    {selectedItem.validation ? (
                      (() => {
                        const v = selectedItem.validation;
                        const banner = STATUS_BANNER[v.triageStatus];
                        const Icon =
                          v.triageStatus === 'safe_to_approve'
                            ? CheckCircle2
                            : v.triageStatus === 'needs_review'
                              ? AlertTriangle
                              : AlertOctagon;
                        return (
                          <div
                            className={`flex h-full items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-sm ${banner.container}`}
                          >
                            <div className="flex items-center gap-3">
                              <Icon className={`h-7 w-7 shrink-0 ${banner.iconColor}`} />
                              <div>
                                <div className="text-sm font-bold sm:text-base">
                                  {banner.headline}
                                </div>
                                <div className="text-xs opacity-90">{banner.subtitle}</div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                                Trust Score
                              </div>
                              <div className="font-mono text-xl font-bold">
                                {v.trustScore}/100
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <div className="flex h-full items-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
                        Running deterministic verification checks...
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Empty State: Clean Drag-and-Drop + 6 Sample Test Invoices */
                <div className="space-y-5">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`cursor-pointer rounded-xl border-2 border-dashed bg-white p-10 text-center shadow-sm transition ${
                      dragOver
                        ? 'border-[#2563EB] bg-blue-50'
                        : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50/70'
                    }`}
                  >
                    <UploadCloud className="mx-auto h-11 w-11 text-[#2563EB]" />
                    <h2 className="mt-3 text-lg font-bold text-[#13294B]">
                      Drag and drop supplier invoice PDFs, scans, or images
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Supports PDF, PNG, JPG, and WebP. Click here to browse files.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#13294B]">
                      <FlaskConical className="h-4 w-4 text-[#2563EB]" />
                      Or test immediately with 6 sample council invoices
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {SAMPLE_INVOICES.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          onClick={() => loadSample(sample.id)}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-blue-300 hover:bg-blue-50/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {sample.label}
                            </span>
                            <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                              {sample.badge}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">{sample.description}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Compact Queue Switcher when multiple invoices are loaded */}
              {queue.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2">
                  <span className="text-xs font-semibold text-slate-500">Queue:</span>
                  {queue.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(q.id);
                        setActionFeedback(null);
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        selectedItem?.id === q.id
                          ? 'border-[#2563EB] bg-blue-50 text-[#13294B]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {q.extraction?.vendorName.value || q.fileName}
                    </button>
                  ))}
                </div>
              )}

              {/* Main 2-Column Comparison View (Invoice Preview | Extracted Fields + Line Items + Alerts + Actions) */}
              {selectedItem && selectedItem.status !== 'extracting' && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Left Column: Invoice Preview */}
                  <div className="h-[680px] lg:col-span-5 lg:h-[calc(100vh-205px)] lg:sticky lg:top-[82px]">
                    {selectedItem.status === 'error' ? (
                      <div className="flex h-full flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-6 text-center">
                        <FileText className="h-9 w-9 text-slate-400" />
                        <p className="mt-3 text-sm font-semibold text-slate-700">Original PDF not saved</p>
                        <p className="mt-1 max-w-xs text-xs text-slate-500">
                          This failed history entry contains its error details, but not the source file or preview.
                        </p>
                      </div>
                    ) : (
                      <DocumentViewer
                        fileName={selectedItem.fileName}
                        pages={selectedItem.previewPages}
                        rawText={selectedItem.extraction?.rawText}
                      />
                    )}
                  </div>

                  {/* Right Column: Extracted Fields, Line Items, Alerts, Actions */}
                  <div className="space-y-4 lg:col-span-7">
                    {selectedItem.status === 'error' ? (
                      <div className="rounded-xl border border-rose-300 bg-rose-50 p-6 text-rose-900">
                        <div className="font-bold">Could not process this file</div>
                        <p className="mt-1 text-sm">{selectedItem.errorMessage}</p>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="mt-4 rounded-lg bg-rose-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-900"
                        >
                          Select PDF to retry
                        </button>
                      </div>
                    ) : (
                      selectedItem.extraction &&
                      selectedItem.validation && (
                        <>
                          {/* Extracted Fields Card */}
                          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                              <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-[#13294B]" />
                                <h2 className="text-sm font-bold text-[#13294B]">
                                  Extracted Fields
                                </h2>
                              </div>
                              <span className="font-mono text-[11px] text-slate-400">
                                {selectedItem.extraction.extractionMethod} · click any value to
                                edit
                              </span>
                            </div>

                            <div className="divide-y divide-slate-100">
                              {(
                                [
                                  ['vendorName', 'Vendor Name', 'text', true],
                                  ['invoiceNumber', 'Invoice Number', 'text', true],
                                  ['invoiceDate', 'Invoice Date', 'text', true],
                                  ['dueDate', 'Due Date', 'text', false],
                                  ['purchaseOrderNumber', 'Purchase Order', 'text', false],
                                  ['subtotal', 'Subtotal', 'number', false],
                                  ['taxAmount', 'GST / Tax Amount', 'number', false],
                                  ['totalAmount', 'Total Amount', 'number', true],
                                  ['currency', 'Currency', 'text', false],
                                ] as const
                              ).map(([key, label, inputType, required]) => {
                                const field = selectedItem.extraction![key];
                                return (
                                  <div
                                    key={key}
                                    className="grid grid-cols-12 items-center gap-2 px-4 py-2"
                                  >
                                    <label className="col-span-4 text-xs font-semibold text-slate-700 sm:text-sm">
                                      {label}
                                    </label>
                                    <div className="col-span-7">
                                      <input
                                        type={inputType}
                                        step={inputType === 'number' ? '0.01' : undefined}
                                        value={field.value ?? ''}
                                        placeholder="Missing"
                                        onChange={(e) =>
                                          inputType === 'number'
                                            ? updateNumberField(
                                                key as 'subtotal' | 'taxAmount' | 'totalAmount',
                                                e.target.value
                                              )
                                            : updateTextField(
                                                key as
                                                  | 'vendorName'
                                                  | 'invoiceNumber'
                                                  | 'purchaseOrderNumber'
                                                  | 'invoiceDate'
                                                  | 'dueDate'
                                                  | 'currency',
                                                e.target.value
                                              )
                                        }
                                        className={`w-full rounded-md border border-transparent px-2 py-1 text-sm font-medium text-slate-900 hover:border-slate-200 focus:border-[#2563EB] focus:bg-white focus:outline-none ${
                                          inputType === 'number' ? 'font-mono' : ''
                                        } ${
                                          field.value === null || field.value === ''
                                            ? 'bg-amber-50/70 text-amber-900 placeholder:text-amber-600'
                                            : 'bg-transparent'
                                        }`}
                                      />
                                    </div>
                                    <div className="col-span-1 flex justify-end">
                                      <FieldStatusDot field={field} required={required} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Line Items Table Card */}
                          <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
                            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                              <div className="flex items-center gap-2">
                                <ShoppingCart className="h-4 w-4 text-[#13294B]" />
                                <h2 className="text-sm font-bold text-[#13294B]">Line Items</h2>
                              </div>
                              <button
                                type="button"
                                onClick={addLineItem}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Add Row
                              </button>
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs sm:text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                                  <tr>
                                    <th className="px-4 py-2">Description</th>
                                    <th className="w-20 px-2 py-2 text-center">Quantity</th>
                                    <th className="w-28 px-2 py-2 text-right">Unit Price</th>
                                    <th className="w-28 px-3 py-2 text-right">Amount</th>
                                    <th className="w-9 px-2 py-2"></th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {selectedItem.extraction.lineItems.length === 0 ? (
                                    <tr>
                                      <td
                                        colSpan={5}
                                        className="px-4 py-5 text-center text-xs text-slate-400"
                                      >
                                        No line items extracted automatically. Click &ldquo;Add
                                        Row&rdquo; to enter itemized lines.
                                      </td>
                                    </tr>
                                  ) : (
                                    selectedItem.extraction.lineItems.map((item, idx) => (
                                      <tr key={item.id}>
                                        <td className="px-3 py-1.5">
                                          <input
                                            type="text"
                                            value={item.description}
                                            onChange={(e) =>
                                              updateLineItem(idx, {
                                                description: e.target.value,
                                              })
                                            }
                                            className="w-full rounded border border-transparent px-1.5 py-1 text-xs hover:border-slate-200 focus:border-[#2563EB] focus:outline-none sm:text-sm"
                                          />
                                        </td>
                                        <td className="px-2 py-1.5">
                                          <input
                                            type="number"
                                            step="any"
                                            value={item.quantity ?? ''}
                                            onChange={(e) =>
                                              updateLineItem(idx, {
                                                quantity:
                                                  e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value),
                                              })
                                            }
                                            className="w-full rounded border border-transparent px-1.5 py-1 text-center font-mono text-xs hover:border-slate-200 focus:border-[#2563EB] focus:outline-none sm:text-sm"
                                          />
                                        </td>
                                        <td className="px-2 py-1.5">
                                          <input
                                            type="number"
                                            step="0.01"
                                            value={item.unitPrice ?? ''}
                                            onChange={(e) =>
                                              updateLineItem(idx, {
                                                unitPrice:
                                                  e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value),
                                              })
                                            }
                                            className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono text-xs hover:border-slate-200 focus:border-[#2563EB] focus:outline-none sm:text-sm"
                                          />
                                        </td>
                                        <td className="px-2 py-1.5">
                                          <input
                                            type="number"
                                            step="0.01"
                                            value={item.lineTotal ?? ''}
                                            onChange={(e) =>
                                              updateLineItem(idx, {
                                                lineTotal:
                                                  e.target.value === ''
                                                    ? null
                                                    : Number(e.target.value),
                                              })
                                            }
                                            className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono text-xs font-semibold hover:border-slate-200 focus:border-[#2563EB] focus:outline-none sm:text-sm"
                                          />
                                        </td>
                                        <td className="px-2 py-1.5 text-center">
                                          <button
                                            type="button"
                                            onClick={() => removeLineItem(idx)}
                                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                            title="Remove row"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Alerts / Flags Card */}
                          <div
                            className={`rounded-xl border p-4 shadow-sm ${
                              selectedItem.validation.triageStatus === 'hold_escalate'
                                ? 'border-rose-300 bg-rose-50/90'
                                : selectedItem.validation.triageStatus === 'needs_review'
                                  ? 'border-amber-300 bg-amber-50/90'
                                  : 'border-amber-200 bg-[#FFFBEB]'
                            }`}
                          >
                            <div className="flex items-center gap-2 text-sm font-bold text-[#13294B]">
                              <AlertTriangle className="h-4 w-4 text-amber-600" />
                              Alerts / Flags
                            </div>
                            <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                              {selectedItem.validation.checks.map((chk) => (
                                <li key={chk.id} className="flex items-start gap-2">
                                  <span
                                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                      chk.severity === 'critical'
                                        ? 'bg-rose-600'
                                        : chk.severity === 'warning'
                                          ? 'bg-amber-500'
                                          : 'bg-slate-400'
                                    }`}
                                  />
                                  <span>
                                    <strong>{chk.title}:</strong> {chk.detail}
                                  </span>
                                </li>
                              ))}
                            </ul>

                            <div className="mt-3 border-t border-black/10 pt-3">
                              <input
                                type="text"
                                value={selectedItem.clerkNote ?? ''}
                                onChange={(e) => {
                                  setActionFeedback(null);
                                  setQueue((prev) =>
                                    prev.map((q) =>
                                      q.id === selectedItem.id
                                        ? { ...q, clerkNote: e.target.value }
                                        : q
                                    )
                                  );
                                }}
                                placeholder="Clerk note (required if overriding a REJECT flag)..."
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-[#2563EB] focus:outline-none"
                              />
                            </div>
                          </div>

                          {actionFeedback && (
                            <div className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 shadow-sm">
                              {actionFeedback}
                            </div>
                          )}

                          {/* Bottom Action Buttons (Matches Reference Screenshot) */}
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => recordDecision('approved')}
                              disabled={selectedItem.status === 'approved'}
                              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {selectedItem.status === 'approved'
                                ? 'Approved'
                                : 'Approve Invoice'}
                            </button>

                            <button
                              type="button"
                              onClick={() => recordDecision('held')}
                              disabled={selectedItem.status === 'held'}
                              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50"
                            >
                              <Eye className="h-4 w-4" />
                              {selectedItem.status === 'held'
                                ? 'Flagged / Held'
                                : 'Flag for Review'}
                            </button>

                            <button
                              type="button"
                              onClick={downloadReport}
                              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
                            >
                              <Download className="h-4 w-4" />
                              Download Report
                            </button>

                            <button
                              type="button"
                              onClick={downloadCsv}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
                              title="Export CSV for payment system"
                            >
                              CSV
                            </button>
                          </div>
                        </>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
