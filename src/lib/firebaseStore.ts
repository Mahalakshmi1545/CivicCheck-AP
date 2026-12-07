'use client';

import { get, onValue, ref, remove, set, update } from 'firebase/database';
import { getFirebaseDatabase } from './firebase';
import { SEED_LEDGER, saveLedger } from './ledger';
import { CouncilSettings, InvoiceQueueItem, LedgerRecord } from './types';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function toRecordMap<T extends { id: string }>(items: T[]): Record<string, T> {
  const map: Record<string, T> = {};
  for (const item of items) {
    map[item.id] = stripUndefined(item);
  }
  return map;
}

function sortByTimestampDesc<T extends { recordedAt?: string; uploadedAt?: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const ta = a.recordedAt || a.uploadedAt || '';
    const tb = b.recordedAt || b.uploadedAt || '';
    return tb.localeCompare(ta);
  });
}

export async function ensureLedgerSeeded(): Promise<void> {
  const db = getFirebaseDatabase();
  const ledgerRef = ref(db, 'ledger');
  const snap = await get(ledgerRef);
  if (!snap.exists()) {
    await set(ledgerRef, toRecordMap(SEED_LEDGER));
  }
}

export function subscribeLedger(
  onData: (records: LedgerRecord[]) => void,
  onStatus?: (connected: boolean, error?: string) => void
): () => void {
  const db = getFirebaseDatabase();
  const ledgerRef = ref(db, 'ledger');

  void ensureLedgerSeeded().catch((err) => {
    onStatus?.(false, err instanceof Error ? err.message : 'Firebase connection failed');
  });

  const unsubscribe = onValue(
    ledgerRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(SEED_LEDGER);
        onStatus?.(true);
        return;
      }
      const val = snapshot.val() as Record<string, LedgerRecord>;
      const list = sortByTimestampDesc(Object.values(val));
      saveLedger(list);
      onData(list);
      onStatus?.(true);
    },
    (error) => {
      onStatus?.(false, error.message);
    }
  );

  return unsubscribe;
}

export async function saveLedgerRecordToFirebase(record: LedgerRecord): Promise<void> {
  const db = getFirebaseDatabase();
  await set(ref(db, `ledger/${record.id}`), stripUndefined(record));
}

export async function resetLedgerInFirebase(): Promise<void> {
  const db = getFirebaseDatabase();
  await set(ref(db, 'ledger'), toRecordMap(SEED_LEDGER));
}

export function sanitizeInvoiceHistory(items: InvoiceQueueItem[]): InvoiceQueueItem[] {
  return items.map((item) =>
    stripUndefined({
      ...item,
      extraction: item.extraction
        ? {
            ...item.extraction,
            rawText: item.extraction.rawText?.slice(0, 12000),
          }
        : undefined,
    })
  );
}

export function subscribeUserInvoiceHistory(
  userId: string,
  onData: (items: InvoiceQueueItem[], exists: boolean) => void,
  onError?: (error: string) => void
): () => void {
  const db = getFirebaseDatabase();
  const historyRef = ref(db, `userInvoiceHistory/${userId}`);

  const unsubscribe = onValue(
    historyRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData([], false);
        return;
      }
      const val = snapshot.val() as Record<string, InvoiceQueueItem>;
      const list = sortByTimestampDesc(Object.values(val));
      onData(list, true);
    },
    (error) => {
      onError?.(error.message);
    }
  );

  return unsubscribe;
}

export async function saveUserInvoiceHistory(
  userId: string,
  items: InvoiceQueueItem[]
): Promise<void> {
  const db = getFirebaseDatabase();
  const historyRef = ref(db, `userInvoiceHistory/${userId}`);
  const records = toRecordMap(sanitizeInvoiceHistory(items));
  if (Object.keys(records).length > 0) await update(historyRef, records);
}

export async function savePolicyToFirebase(settings: CouncilSettings): Promise<void> {
  const db = getFirebaseDatabase();
  // Never store personal API keys in shared Firebase RTDB
  const sharedPolicy = {
    autoApproveLimit: settings.autoApproveLimit,
    requirePurchaseOrder: settings.requirePurchaseOrder,
    defaultCurrency: settings.defaultCurrency,
    aiProvider: settings.aiProvider,
  };
  await set(ref(db, 'settings/councilPolicy'), sharedPolicy);
}

export async function loadPolicyFromFirebase(): Promise<Partial<CouncilSettings> | null> {
  const db = getFirebaseDatabase();
  const snap = await get(ref(db, 'settings/councilPolicy'));
  if (!snap.exists()) return null;
  return snap.val() as Partial<CouncilSettings>;
}
