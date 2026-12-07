'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { InvoiceQueueItem, LedgerRecord } from '@/lib/types';

interface DashboardViewProps {
  queue: InvoiceQueueItem[];
  ledger: LedgerRecord[];
  defaultCurrency: string;
  onInspectInvoice: (id: string) => void;
  onResetLedger: () => void;
}

export function DashboardView({
  queue,
  ledger,
  defaultCurrency,
  onInspectInvoice,
  onResetLedger,
}: DashboardViewProps) {
  const [search, setSearch] = useState('');

  const safeCount = queue.filter(
    (q) => q.validation?.triageStatus === 'safe_to_approve'
  ).length;
  const reviewCount = queue.filter(
    (q) => q.validation?.triageStatus === 'needs_review'
  ).length;
  const rejectCount = queue.filter(
    (q) => q.validation?.triageStatus === 'hold_escalate'
  ).length;
  const ledgerTotal = ledger.reduce((sum, r) => sum + r.totalAmount, 0);

  const filteredLedger = ledger.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.vendorName.toLowerCase().includes(q) ||
      r.invoiceNumber.toLowerCase().includes(q) ||
      (r.purchaseOrderNumber ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#13294B]">
            Accounts Payable Triage Dashboard
          </h2>
          <p className="text-sm text-slate-500">
            Live queue overview and historical payment ledger used to prevent duplicate payouts.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Safe to Approve</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-700">
            {safeCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Passed all automated checks</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Needs Review</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-amber-700">
            {reviewCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Policy or confidence alerts</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Reject / Hold</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-rose-700">
            {rejectCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Duplicates or math failures</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
            <span>Ledger Records</span>
            <FileSpreadsheet className="h-4 w-4 text-[#13294B]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-[#13294B]">
            {ledger.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {defaultCurrency} {ledgerTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })} tracked
          </div>
        </div>
      </div>

      {/* Session Queue Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-[#13294B]">
            Current Session Queue ({queue.length})
          </h3>
        </div>
        {queue.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            No invoices uploaded in this session yet. Open <strong>Upload Invoice</strong> to
            process a PDF, scan, or sample invoice.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">File / Vendor</th>
                  <th className="px-4 py-2.5">Invoice #</th>
                  <th className="px-4 py-2.5">Total</th>
                  <th className="px-4 py-2.5">Risk Assessment</th>
                  <th className="px-4 py-2.5">Clerk Status</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queue.map((item) => {
                  const status = item.validation?.triageStatus;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">
                          {item.extraction?.vendorName.value || item.fileName}
                        </div>
                        <div className="text-xs text-slate-400">{item.fileName}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {item.extraction?.invoiceNumber.value ?? '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {item.extraction?.totalAmount.value !== null &&
                        item.extraction?.totalAmount.value !== undefined
                          ? `${item.extraction.currency.value ?? defaultCurrency} ${item.extraction.totalAmount.value.toFixed(2)}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        {status === 'safe_to_approve' ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            SAFE TO APPROVE
                          </span>
                        ) : status === 'needs_review' ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            NEEDS REVIEW
                          </span>
                        ) : status === 'hold_escalate' ? (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                            REJECT / HOLD
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">{item.status}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">
                        {item.status}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectInvoice(item.id)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Historical Paid Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-[#13294B]">
              Historical Payment Ledger ({ledger.length})
            </h3>
            <p className="text-xs text-slate-500">
              Duplicate detection compares every upload against these records.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter vendor or invoice #..."
                className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-slate-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={onResetLedger}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-2.5">Vendor</th>
                <th className="px-4 py-2.5">Invoice #</th>
                <th className="px-4 py-2.5">PO #</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Total</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLedger.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">{rec.vendorName}</td>
                  <td className="px-4 py-3 font-mono text-xs">{rec.invoiceNumber}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {rec.purchaseOrderNumber || '—'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {rec.invoiceDate}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">
                    {rec.currency} {rec.totalAmount.toFixed(2)}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        rec.status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          : rec.status === 'approved'
                            ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                            : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
