'use client';

import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface DocumentViewerProps {
  fileName: string;
  pages: string[];
  rawText?: string;
}

export function DocumentViewer({ fileName, pages, rawText }: DocumentViewerProps) {
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [showRawText, setShowRawText] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);

  const safeIdx = Math.min(pageIdx, Math.max(0, pages.length - 1));
  const currentSrc = pages[safeIdx];

  return (
    <>
      <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-[#13294B]" />
            <span className="text-sm font-bold text-[#13294B]">Invoice Preview</span>
            <span className="truncate text-xs text-slate-400" title={fileName}>
              ({fileName})
            </span>
          </div>

          <div className="flex items-center gap-2">
            {pages.length > 1 && (
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                  disabled={safeIdx === 0}
                  className="rounded p-0.5 text-slate-600 hover:bg-slate-200 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1 font-mono text-slate-700">
                  {safeIdx + 1}/{pages.length}
                </span>
                <button
                  type="button"
                  onClick={() => setPageIdx((p) => Math.min(pages.length - 1, p + 1))}
                  disabled={safeIdx >= pages.length - 1}
                  className="rounded p-0.5 text-slate-600 hover:bg-slate-200 disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {rawText && (
              <button
                type="button"
                onClick={() => setShowRawText((v) => !v)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                  showRawText
                    ? 'border-[#13294B] bg-[#13294B] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {showRawText ? 'Show Scan' : 'Raw OCR'}
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 p-4">
          {showRawText ? (
            <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-4 font-mono text-xs leading-relaxed text-slate-700">
              {rawText || 'No raw text extracted.'}
            </pre>
          ) : currentSrc ? (
            <div className="flex min-h-full items-start justify-center">
              <img
                src={currentSrc}
                alt={`${fileName} page ${safeIdx + 1}`}
                style={{ width: `${Math.round(zoom * 100)}%` }}
                className="max-w-none rounded-lg border border-slate-200 bg-white shadow-sm transition-all"
              />
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No preview available for this document.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-white px-4 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="font-mono text-xs font-medium text-slate-700 hover:underline"
              title="Reset zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          {currentSrc && (
            <button
              type="button"
              onClick={() => setFullScreen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              View Full Screen
            </button>
          )}
        </div>
      </div>

      {fullScreen && currentSrc && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="mb-3 flex items-center justify-between text-white">
            <span className="text-sm font-semibold">{fileName}</span>
            <button
              type="button"
              onClick={() => setFullScreen(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium hover:bg-white/25"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          <div className="flex-1 overflow-auto rounded-xl bg-slate-900/60 p-4 text-center">
            <img
              src={currentSrc}
              alt={fileName}
              className="mx-auto max-h-none max-w-4xl rounded-lg bg-white shadow-2xl"
            />
          </div>
        </div>
      )}
    </>
  );
}
