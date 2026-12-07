'use client';

export interface ProcessedDocument {
  fileHash: string;
  previewPages: string[];
  extractedText: string;
  usedOcr: boolean;
}

export async function computeSha256(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const subtleCrypto = globalThis.crypto?.subtle;
  let hashBytes: Uint8Array;

  if (subtleCrypto) {
    const hashBuffer = await subtleCrypto.digest('SHA-256', buffer);
    hashBytes = new Uint8Array(hashBuffer);
  } else {
    const { sha256 } = await import('@noble/hashes/sha2.js');
    hashBytes = sha256(new Uint8Array(buffer));
  }

  const hashArray = Array.from(hashBytes);
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

async function runTesseractOcr(
  images: string[],
  onProgress?: (msg: string) => void
): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  onProgress?.('Initializing local OCR engine...');
  const worker = await createWorker('eng');
  try {
    const chunks: string[] = [];
    for (let i = 0; i < images.length; i++) {
      onProgress?.(`Running local OCR on page ${i + 1} of ${images.length}...`);
      const result = await worker.recognize(images[i]);
      chunks.push(result.data.text);
    }
    return chunks.join('\n\n');
  } finally {
    await worker.terminate();
  }
}

export async function processDocumentInBrowser(
  file: File,
  options: { runLocalOcrIfNeeded: boolean; onProgress?: (msg: string) => void }
): Promise<ProcessedDocument> {
  const fileHash = await computeSha256(file);
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    options.onProgress?.('Rendering PDF pages...');
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
    const maxPages = Math.min(pdf.numPages, 4);
    const previewPages: string[] = [];
    const textChunks: string[] = [];

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.75 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport }).promise;
        previewPages.push(canvas.toDataURL('image/png'));
      }

      // Extract embedded text layer preserving approximate line breaks
      const textContent = await page.getTextContent();
      let currentY: number | null = null;
      let currentLine = '';
      const lines: string[] = [];
      for (const item of textContent.items) {
        if (!('str' in item)) continue;
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : 0;
        if (currentY !== null && Math.abs(y - currentY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = item.str;
        } else {
          currentLine += (currentLine ? '  ' : '') + item.str;
        }
        currentY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      textChunks.push(lines.join('\n'));
    }

    let extractedText = textChunks.join('\n\n').trim();
    let usedOcr = false;

    if (
      extractedText.replace(/\s+/g, '').length < 40 &&
      options.runLocalOcrIfNeeded &&
      previewPages.length > 0
    ) {
      extractedText = await runTesseractOcr(previewPages, options.onProgress);
      usedOcr = true;
    }

    return { fileHash, previewPages, extractedText, usedOcr };
  }

  // Image file
  const dataUrl = await readFileAsDataUrl(file);
  const previewPages = [dataUrl];
  let extractedText = '';
  let usedOcr = false;

  if (options.runLocalOcrIfNeeded) {
    extractedText = await runTesseractOcr(previewPages, options.onProgress);
    usedOcr = true;
  }

  return { fileHash, previewPages, extractedText, usedOcr };
}
