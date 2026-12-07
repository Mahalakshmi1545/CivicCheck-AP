'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  ShieldAlert,
} from 'lucide-react';
import { InvoiceQueueItem } from '@/lib/types';

interface VerificationLogViewProps {
  queue: InvoiceQueueItem[];
  historyError?: string | null;
  onInspectQueueItem: (id: string) => void;
}

export function VerificationLogView({
  queue,
  historyError,
  onInspectQueueItem,
}: VerificationLogViewProps) {
  const exportLog = () => {
    const rows = queue.map((item) => ({
      uploadedAt: item.uploadedAt,
      fileName: item.fileName,
      vendor: item.extraction?.vendorName.value ?? null,
      invoiceNumber: item.extraction?.invoiceNumber.value ?? null,
      total: item.extraction?.totalAmount.value ?? null,
      outcome: item.validation?.triageStatus ?? item.status,
      trustScore: item.validation?.trustScore ?? null,
      detectedIssues:
        item.validation?.checks
          .filter((check) => check.severity !== 'pass')
          .map((check) => check.title) ?? [],
    }));
    const blob = new Blob([JSON.stringify(rows, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'verification-log.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#13294B]">Your Invoice History</h2>
          <p className="text-sm text-slate-500">
            Only invoices you upload or choose to process from the sample datasets appear here.
            History is saved to Firebase for this account and syncs across devices.
          </p>
        </div>
        {historyError && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {historyError}
          </p>
        )}
        <button
          type="button"
          onClick={exportLog}
          disabled={queue.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Export Log JSON
        </button>
      </div>

      {/* Live Uploaded Invoices Log */}
      {queue.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-3">
            <h3 className="text-sm font-bold text-[#13294B]">
              Uploaded and Selected Invoices ({queue.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">File</th>
                  <th className="px-4 py-2.5">Extracted Summary</th>
                  <th className="px-4 py-2.5">Detected Errors / Flags</th>
                  <th className="px-4 py-2.5">Outcome</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queue.map((item) => {
                  const flags =
                    item.validation?.checks
                      .filter((c) => c.severity !== 'pass')
                      .map((c) => c.title) ?? [];
                  const status = item.validation?.triageStatus;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {item.fileName}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {item.extraction?.vendorName.value ?? 'Unknown'} · #
                        {item.extraction?.invoiceNumber.value ?? '—'} ·{' '}
                        {item.extraction?.currency.value ?? ''}{' '}
                        {item.extraction?.totalAmount.value?.toFixed(2) ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {flags.length > 0 ? flags.join('; ') : 'No errors detected'}
                      </td>
                      <td className="px-4 py-3">
                        {status === 'safe_to_approve' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            SAFE TO APPROVE
                          </span>
                        ) : status === 'needs_review' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            NEEDS REVIEW
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            REJECT
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectQueueItem(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="text-base font-semibold text-[#13294B]">No invoice history yet</p>
          <p className="mt-2 text-sm text-slate-500">
            Upload a PDF or select a sample dataset from Upload Invoice to see its results here.
          </p>
        </div>
      )}
    </div>
  );
}
