# Verification Log — Council Invoice Triage

This log records how the invoice extraction and verification pipeline was checked across **6 core test invoices** (including messy, duplicate, and altered cases) plus **3 adversarial OCR/duplicate edge cases**, all codified in [`src/lib/__tests__/triage.test.ts`](./src/lib/__tests__/triage.test.ts).

---

## Automated Checks Run After Final Edit

| Check | Command | Observed Result |
| :--- | :--- | :--- |
| Unit & Integration Suite | `npm test` (`vitest run`) | **12 / 12 tests passed** (`142ms` test execution, `6.00s` total) |
| TypeScript Typecheck | `npx tsc --noEmit` | **Passed** (exit code `0`, 0 errors) |
| Production Build | `npm run build` (`next build`) | **Passed** (`/` static `21.6 kB`, `/api/extract` dynamic) |

> **Scope note:** The automated Vitest suite exercises `extractInvoiceFromText` (against the reference text snapshots of all 6 sample invoices + noisy OCR strings) and `validateInvoice` deterministically in Node. Browser-side canvas rendering, live `tesseract.js` OCR on skewed PNGs, and remote Gemini/OpenAI Vision API calls can be exercised interactively via the **Test Sample Invoices (6)** panel in the web UI.

---

## Test Invoice Log (6 Core Scenarios + 3 Edge Cases)

### 1. Clean Digital Invoice — `harborview-INV-2026-0912.png`
- **Inputs:** Harborview Electrical Services, `INV-2026-0912`, `PO-7850`, dated `2026-12-03`, 2 line items (`10 × $145.00 = $1,450.00`, `5 × $140.00 = $700.00`), Subtotal `$2,150.00`, Tax `$215.00`, Total `$2,365.00 USD`.
- **Expected Outcome:** `Safe to Approve` (`100/100`).
- **Observed Result:** Extracted all header fields and 2 line items accurately; `triageStatus = 'safe_to_approve'`, `trustScore = 100`.
- **What the tool got wrong / limits:** None on this structured input.
- **How checked:** Automated assertion in `triage.test.ts` + verified math breakdown (`lineItemsSum = 2150`, `subtotalDiff = 0`, `totalDiff = 0`).

### 2. Duplicate of Already-Paid Invoice — `northside-INV-2026-0418-reissue.png`
- **Inputs:** Northside Civil Works Ltd, `INV-2026-0418`, `PO-7741`, `$3,240.00 USD` (matches `led-001` already marked `paid` in `SEED_LEDGER`).
- **Expected Outcome:** `Hold / Escalate` with duplicate alert.
- **Observed Result:** Triggered `dup-match` (`critical`), `matchType = 'exact-invoice'`, `matchedStatus = 'paid'`, `triageStatus = 'hold_escalate'`.
- **What the tool got wrong / limits:** None on exact vendor + invoice match; relies on the ledger being populated with paid/approved invoices.
- **How checked:** Automated assertion checking `duplicateMatches[0].matchType === 'exact-invoice'` and `triageStatus === 'hold_escalate'`.

### 3. Altered / Arithmetic Mismatch Invoice — `apex-surfacing-ARS-4420.png`
- **Inputs:** Apex Road Surfacing Co., `ARS-4420`, `PO-7888`, 2 line items summing to `$1,800.00`, Subtotal `$1,800.00`, Tax `$180.00`, **Total printed as `$2,180.00`** instead of `$1,980.00`.
- **Expected Outcome:** `Hold / Escalate` due to `$200.00` discrepancy.
- **Observed Result:** Extracted `subtotal = 1800`, `taxAmount = 180`, `totalAmount = 2180`; flagged `math-total` (`critical`) with `mathBreakdown.totalDiff = -200` and `triageStatus = 'hold_escalate'`.
- **What the tool got wrong / limits:** None; preserved printed `$2,180.00` instead of "correcting" it silently.
- **How checked:** Automated assertion verifying `mathBreakdown.totalDiff === -200` and presence of `math-total` critical check.

### 4. Messy / Skewed Scan — `valley-waste-scan-VW-774.png`
- **Inputs:** Valley Waste & Recycling, `VW-774`, `DD/MM/YYYY` date (`29/11/2026`), no PO number, `$` symbol without explicit `USD` code; canvas renderer also applies a `2.1°` rotation, speckle noise, and a coffee-ring stain.
- **Expected Outcome:** `Needs Human Look` (missing PO + currency inference check).
- **Observed Result:** Normalized `29/11/2026` → `2026-11-29`, left `purchaseOrderNumber = null`, detected `$` as `USD` at `0.72` confidence, flagged `policy-missing-po` (`warning`), `triageStatus = 'needs_review'`.
- **What the tool got wrong / limits:** In Local OCR mode without a Vision LLM, `DD/MM/YYYY` vs `MM/DD/YYYY` is ambiguous when both day and month are `<= 12` (defaults to `DD/MM/YYYY`). Also, heavy scanner skew (`>2°`) in real-world scans can cause Tesseract to drop table spacing, which is why the UI shows the scan side-by-side and flags missing line items.
- **How checked:** Automated assertion on date normalization (`2026-11-29`), missing PO detection, and `needs_review` status.

### 5. Over-Limit & Missing PO — `metro-bridge-MBE-2026-88.png`
- **Inputs:** Metro Bridge Engineering, `MBE-2026-88`, `Purchase Order: N/A`, Total `$8,450.00` (above default `$5,000` clerk fast-track limit).
- **Expected Outcome:** `Needs Human Look` with both policy flags.
- **Observed Result:** Filtered `N/A` to `purchaseOrderNumber = null` instead of treating `"N/A"` as a valid PO; flagged both `policy-missing-po` and `policy-over-limit`; `triageStatus = 'needs_review'`.
- **What the tool got wrong / limits:** Early heuristic drafts could capture literal `"N/A"` or `"None"` after `Purchase Order:`; added explicit sentinel filtering (`/^(none|n\/a|na|missing|pending)$/i`) to prevent false-positive PO passes.
- **How checked:** Automated assertion verifying `purchaseOrderNumber.value === null` and both policy checks fired.

### 6. Stale Credit Adjustment — `oakridge-CR-2025-119.png`
- **Inputs:** Oakridge Stationery Ltd, `CR-2025-119`, `PO-6104`, Invoice Date `2025-11-10` (>180 days before `2026-12-07`), Total `-$420.00`.
- **Expected Outcome:** `Hold / Escalate` (non-positive total + stale date).
- **Observed Result:** Extracted `totalAmount = -420`, triggered `math-non-positive` (`critical`) and `date-stale` (`warning`), `triageStatus = 'hold_escalate'`.
- **What the tool got wrong / limits:** Heuristic `parseLineItems` currently only matches positive line amounts, so the negative line item row on the credit note did not parse into `lineItems` (triggering `comp-no-lines` advisory). Vision AI mode handles negative line items cleanly; noted as a known heuristic limitation.
- **How checked:** Automated assertion checking `totalAmount === -420`, `math-non-positive`, `date-stale`, and `hold_escalate`.

### 7–9. Adversarial Edge Cases Checked
- **7. Noisy OCR Artifacts (`~|`, `^~`, `O` instead of `0` in `1OO.OO`):** `extractInvoiceFromText` parsed `$220.00` total, raised an OCR noise warning, and downgraded triage to `needs_review` so a clerk double-checks the scan.
- **8. 1-Character Near-Duplicate Invoice Number (`INV-2026-0419` vs paid `INV-2026-0418`):** Caught via Levenshtein distance `<= 1` (`matchType = 'near-invoice'`) and escalated to `hold_escalate`.
- **9. Identical File-Hash Re-Upload With Different Metadata:** Caught via SHA-256 `fileHash` match (`matchType = 'file-hash'`) and escalated to `hold_escalate`.

---

## Live Browser Test Log — Real PDF (`output.pdf`)

### Live Test 1 — Real PDF Invoice (`output.pdf` — Currency Policy & Tax Inconsistency Hold)
- **Vendor:** Northstar Office Supplies (`PO-CC-7781`, 3 items: A4 Copy Paper `450 × 10 = 4,500`, Printer Toner `1200 × 2 = 2,400`, Office Files `50 × 20 = 1,000`, Subtotal `₹7,900`, Tax `₹0` in summary despite `18%` shown beside each item, Total `₹7,900 INR`).
- **Policy note:** This invoice is **not** a genuine `Safe to Approve` test under the council's default `USD` policy (`INR` triggers `policy-currency`, `7,900 > 5,000` triggers `policy-over-limit`, and `18%` line tax vs `₹0` summary triggers `math-tax-inconsistency`). The genuine USD clean safe-path test is **Test 1 (`harborview-INV-2026-0912.png`)** above.
- **Expected result:** Extract supplier details, invoice number (`1`), invoice date (`07-12-2026`), due date (`06-01-2027`), purchase order (`PO-CC-7781`), line items, currency (`INR`), and totals, while surfacing the `18%` vs `₹0` tax discrepancy.
- **Initial observed result (Local OCR before fixes):**
  - Invoice number (`1`) was missed (`{2,24}` regex minimum length was 3 characters).
  - Invoice date was confused with due date (`2027-01-06` instead of `2026-12-07`, because `Dated?` matched inside `Due Date`).
  - Subtotal (`₹37,900`), Tax (`₹30`), and Total (`₹27,900`) were misread (OCR misread `₹` symbol as `3`/`2`, and parser required `.00` decimals).
  - Currency (`INR`) was missing (`detectCurrency` lacked `INR`/`₹`).
  - Line items were not automatically detected (integer amounts and `18%` column weren't matched).
- **Manual verification & clerk action:** Compared extracted fields side-by-side against `output.pdf`, corrected the fields and 3 line items manually, and clicked **Hold / Escalate** (not Approve) because of OCR errors and the source invoice's `18%` vs `₹0` tax inconsistency.
- **Fixes implemented & verified afterward:**
  1. Added `INR` / `₹` / `Rs.` support in `heuristicExtractor.ts` and `SettingsDrawer.tsx`.
  2. Allowed 1-character invoice numbers (e.g. `1`) and excluded `Due Date` from matching `Invoice Date`.
  3. Updated money and line-item patterns to handle integer amounts without `.00` and `taxRate%` columns.
  4. Added `math-tax-inconsistency` check in `validation.ts` to automatically escalate invoices whose line-item tax rates conflict with the `₹0` tax summary.
  5. Verified via new regression test in `triage.test.ts` (all 12/12 Vitest tests + `next build` passing).
  *(Note: When `₹` itself is misread by Tesseract OCR as `2` or `3` in a rasterized scan, enabling Gemini/OpenAI Vision mode provides higher symbol accuracy; side-by-side preview + Hold/Escalate remains the safeguard in Local OCR mode.)*
