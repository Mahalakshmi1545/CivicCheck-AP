'use client';

import React, { useState } from 'react';
import { BookOpen, RotateCcw, Search, X } from 'lucide-react';
import { LedgerRecord } from '@/lib/types';

interface LedgerDrawerProps {
  open: boolean;
  records: LedgerRecord[];
  onClose: () => void;
  onReset: () => void;
}

export function LedgerDrawer({ open, records, onClose, onReset }: LedgerDrawerProps) {
  const [query, setQuery] = useState('');

  if (!open) return null;

  const filtered = records.filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.vendorName.toLowerCase().includes(q) ||
      r.invoiceNumber.toLowerCase().includes(q) ||
      (r.purchaseOrderNumber ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-slate-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Historical Payment Ledger
              </h2>
              <p className="text-xs text-slate-500">
                Every uploaded invoice is checked against these records to block duplicate payments.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vendor, invoice #, or PO #..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm focus:border-slate-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Ledger
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5">
          <div className="space-y-2.5">
            {filtered.map((rec) => (
              <div
                key={rec.id}
                className="rounded-lg border border-slate-200 bg-white p-3.5 transition hover:border-slate-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900">{rec.vendorName}</div>
                    <div className="mt-0.5 font-mono text-xs text-slate-600">
                      {rec.invoiceNumber}
                      {rec.purchaseOrderNumber ? ` · ${rec.purchaseOrderNumber}` : ' · No PO'}
                      {` · Dated ${rec.invoiceDate}`}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-sm font-semibold text-slate-900">
                      {rec.currency} {rec.totalAmount.toFixed(2)}
                    </div>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        rec.status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          : rec.status === 'approved'
                            ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                            : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>
                </div>
                {rec.notes && (
                  <p className="mt-2 text-xs text-slate-500">
                    {rec.notes} — <span className="text-slate-400">{rec.recordedBy}</span>
                  </p>
                )}
              </div>
            ))}
            {filtered.length === 0 && (
              <p className="py-10 text-center text-sm text-slate-500">
                No matching ledger records found.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
