import { NextRequest, NextResponse } from 'next/server';
import { normalizeAiExtraction } from '@/lib/heuristicExtractor';
import { ExtractionMethod } from '@/lib/types';

const EXTRACTION_PROMPT = `You are an AI assistant helping a city council accounts payable clerk extract structured fields from a supplier invoice image.
Return ONLY valid JSON (no markdown fences) matching this exact structure:
{
  "vendorName": { "value": string | null, "confidence": number, "sourceSnippet": string },
  "vendorTaxId": { "value": string | null, "confidence": number, "sourceSnippet": string },
  "vendorAddress": { "value": string | null, "confidence": number, "sourceSnippet": string },
  "invoiceNumber": { "value": string | null, "confidence": number, "sourceSnippet": string },
  "purchaseOrderNumber": { "value": string | null, "confidence": number, "sourceSnippet": string },
  "invoiceDate": { "value": "YYYY-MM-DD" | null, "confidence": number, "sourceSnippet": string },
  "dueDate": { "value": "YYYY-MM-DD" | null, "confidence": number, "sourceSnippet": string },
  "currency": { "value": "USD" | "INR" | "GBP" | "EUR" | "AUD" | "CAD" | null, "confidence": number },
  "subtotal": { "value": number | null, "confidence": number, "sourceSnippet": string },
  "taxAmount": { "value": number | null, "confidence": number, "sourceSnippet": string },
  "totalAmount": { "value": number | null, "confidence": number, "sourceSnippet": string },
  "bankAccountLast4": { "value": string | null, "confidence": number, "sourceSnippet": string },
  "lineItems": [
    {
      "id": string,
      "description": string,
      "quantity": number | null,
      "unitPrice": number | null,
      "lineTotal": number | null,
      "taxRate": number | null,
      "confidence": number
    }
  ],
  "warnings": string[]
}

Rules:
- Never invent or fix arithmetic errors on the invoice; report the exact numbers printed on the document so our verification engine can flag mismatches.
- Confidence must be 0.0 to 1.0 reflecting legibility and certainty. Lower confidence if text is blurry, skewed, handwritten, or ambiguous.
- Use ISO dates YYYY-MM-DD.`;

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

function stripJsonFences(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callGeminiVision(
  apiKey: string,
  model: string,
  images: string[],
  extractedText?: string
) {
  const parts: Array<Record<string, unknown>> = [
    {
      text: extractedText
        ? `${EXTRACTION_PROMPT}\n\nAdditional embedded text layer:\n${extractedText.slice(0, 6000)}`
        : EXTRACTION_PROMPT,
    },
  ];

  for (const img of images.slice(0, 3)) {
    const parsed = parseDataUrl(img);
    if (parsed) {
      parts.push({
        inlineData: {
          mimeType: parsed.mimeType,
          data: parsed.base64,
        },
      });
    }
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }
  return stripJsonFences(rawText);
}

async function callOpenAiVision(
  apiKey: string,
  baseUrl: string,
  model: string,
  images: string[],
  extractedText?: string
) {
  const content: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: extractedText
        ? `${EXTRACTION_PROMPT}\n\nAdditional embedded text layer:\n${extractedText.slice(0, 6000)}`
        : EXTRACTION_PROMPT,
    },
  ];

  for (const img of images.slice(0, 3)) {
    content.push({
      type: 'image_url',
      image_url: { url: img },
    });
  }

  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const res = await fetch(`${normalizedBase}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      messages: [{ role: 'user', content }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI-compatible API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const rawText = data?.choices?.[0]?.message?.content;
  if (!rawText) {
    throw new Error('Vision API returned an empty response.');
  }
  return stripJsonFences(rawText);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const provider: string = body.provider || 'auto';
    const clientApiKey: string = (body.apiKey || '').trim();
    const images: string[] = Array.isArray(body.images) ? body.images : [];
    const extractedText: string = typeof body.extractedText === 'string' ? body.extractedText : '';

    const serverGeminiKey = (process.env.GEMINI_API_KEY || '').trim();
    const geminiModel = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();

    if (provider === 'local-ocr') {
      return NextResponse.json({ fallbackRequired: true, reason: 'Local OCR mode selected.' });
    }

    const useOpenAi = provider === 'openai';
    const effectiveGeminiKey = clientApiKey || serverGeminiKey;

    if (useOpenAi) {
      if (!clientApiKey) {
        return NextResponse.json(
          { error: 'OpenAI-compatible provider selected, but no API key was provided.' },
          { status: 400 }
        );
      }
      const parsed = await callOpenAiVision(
        clientApiKey,
        body.openAiBaseUrl || 'https://api.openai.com/v1',
        body.openAiModel || 'gpt-4o-mini',
        images,
        extractedText
      );
      const extraction = normalizeAiExtraction(parsed, 'openai-vision' as ExtractionMethod);
      return NextResponse.json({ extraction });
    }

    if (effectiveGeminiKey) {
      const parsed = await callGeminiVision(
        effectiveGeminiKey,
        geminiModel,
        images,
        extractedText
      );
      const extraction = normalizeAiExtraction(parsed, 'gemini-vision');
      return NextResponse.json({ extraction });
    }

    if (provider === 'gemini') {
      return NextResponse.json(
        {
          error:
            'Gemini provider selected, but no GEMINI_API_KEY is configured in environment or Settings.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      fallbackRequired: true,
      reason: 'No AI API key configured; falling back to local OCR + heuristic extraction.',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected extraction error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
