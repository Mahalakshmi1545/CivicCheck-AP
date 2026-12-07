'use client';

import React from 'react';
import { Settings, ShieldCheck, X } from 'lucide-react';
import { CouncilSettings } from '@/lib/types';

interface SettingsDrawerProps {
  open: boolean;
  settings: CouncilSettings;
  onChange: (next: CouncilSettings) => void;
  onClose: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  onChange,
  onClose,
}: SettingsDrawerProps) {
  if (!open) return null;

  const update = <K extends keyof CouncilSettings>(key: K, value: CouncilSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Council Policy & AI Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-auto p-5">
          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Accounts Payable Policy
            </h3>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Clerk Fast-Track Approval Limit
              </label>
              <p className="mb-1.5 text-xs text-slate-500">
                Invoices above this amount always require supervisor review.
              </p>
              <input
                type="number"
                min={0}
                step={100}
                value={settings.autoApproveLimit}
                onChange={(e) => update('autoApproveLimit', Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Default Council Currency
              </label>
              <select
                value={settings.defaultCurrency}
                onChange={(e) => update('defaultCurrency', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              >
                <option value="USD">USD ($)</option>
                <option value="INR">INR (₹)</option>
                <option value="GBP">GBP (£)</option>
                <option value="AUD">AUD (A$)</option>
                <option value="CAD">CAD (C$)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <input
                type="checkbox"
                checked={settings.requirePurchaseOrder}
                onChange={(e) => update('requirePurchaseOrder', e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              <div>
                <div className="text-sm font-medium text-slate-800">
                  Require Purchase Order (PO) number
                </div>
                <div className="text-xs text-slate-500">
                  Flags invoices without a PO as &ldquo;Needs Human Look&rdquo;.
                </div>
              </div>
            </label>
          </section>

          <section className="space-y-4 border-t border-slate-200 pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              AI Extraction Engine
            </h3>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Extraction Mode
              </label>
              <select
                value={settings.aiProvider}
                onChange={(e) =>
                  update(
                    'aiProvider',
                    e.target.value as CouncilSettings['aiProvider']
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              >
                <option value="auto">Auto (Gemini if key set, else Local OCR)</option>
                <option value="local-ocr">Local OCR + Heuristic Only (Zero data leaves device)</option>
                <option value="gemini">Gemini Vision API</option>
                <option value="openai">OpenAI-Compatible Vision API</option>
              </select>
            </div>

            {settings.aiProvider !== 'local-ocr' && (
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  API Key (optional — stored only in your browser)
                </label>
                <input
                  type="password"
                  value={settings.apiKey}
                  onChange={(e) => update('apiKey', e.target.value)}
                  placeholder={
                    settings.aiProvider === 'openai'
                      ? 'sk-...'
                      : 'AIza... (or leave blank to use server env / local OCR)'
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-500 focus:outline-none"
                />
              </div>
            )}

            {settings.aiProvider === 'openai' && (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Base URL
                  </label>
                  <input
                    type="text"
                    value={settings.openAiBaseUrl ?? ''}
                    onChange={(e) => update('openAiBaseUrl', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Model Name
                  </label>
                  <input
                    type="text"
                    value={settings.openAiModel ?? ''}
                    onChange={(e) => update('openAiModel', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-slate-500 focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Verification checks (duplicate detection, arithmetic totals, PO &amp; limit
                policies) always run deterministically on structured numbers—never trusted to an
                LLM alone.
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
