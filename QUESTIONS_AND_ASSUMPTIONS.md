# Questions & Assumptions — City Council Accounts Payable

Before rolling an AI invoice tool into production for a real city council, there are operational, financial-control, and data-governance questions that determine what "safe to approve" actually means. Below are the questions I would ask the council's Finance / Accounts Payable lead, paired with the assumptions made for this MVP where answers were unavailable.

---

## 1. Payment System & Duplicate Prevention

| Question for the Council | Assumption Made in This MVP |
| :--- | :--- |
| **Which finance/ERP system do clerks retype into** (e.g., TechnologyOne, SAP, Oracle, Xero, Civica) and does it support CSV/JSON import or an API? | Assumed no live ERP API access yet. Provided **CSV** and **JSON** export plus a standalone historical ledger so clerks can verify before entering into the payment system. |
| **How did last month's duplicate payment happen?** Was the exact same PDF emailed twice, re-numbered slightly (e.g., `INV-0418` vs `INV0418`), or billed under a subsidiary name? | Implemented 4-layer duplicate detection in `src/lib/validation.ts`: (1) SHA-256 file hash, (2) normalized vendor + normalized invoice number, (3) Levenshtein edit distance `<= 1` / stripped leading zeros, and (4) same vendor + exact total within ±14 days. |
| **Where does the source-of-truth list of paid/in-flight invoices live?** Can we read a nightly export of paid/approved invoices? | Pre-seeded a realistic 4-record historical ledger (`src/lib/ledger.ts`) persisted in `localStorage`, updating immediately whenever a clerk approves or holds an invoice. |

---

## 2. Approval Policy & Financial Controls

| Question for the Council | Assumption Made in This MVP |
| :--- | :--- |
| **What dollar threshold requires secondary/supervisor sign-off**, and does it vary by department or clerk seniority? | Assumed a configurable clerk fast-track threshold defaulting to **$5,000** (`autoApproveLimit` in Settings). Anything above it is flagged `Needs Human Look`. |
| **Is a Purchase Order (PO) mandatory for all supplier invoices**, or are utilities/emergency repairs exempt? | Assumed POs are required by default (`requirePurchaseOrder: true`), configurable in Settings, and missing POs downgrade status to `Needs Human Look`. |
| **Do you perform 3-way matching** (Invoice vs. PO vs. Goods Receipt Note), or 2-way matching (Invoice vs. PO)? | Assumed PO number presence check only in the MVP (no live PO line-item/budget database connected yet). |
| **How should credit notes, zero-dollar adjustments, and partial/progress claims be handled?** | Flagged non-positive totals (`<= $0.00`) as `Hold / Escalate` so credit notes or zero-value notices are never pushed through standard payment flow. |

---

## 3. Document Formats, Edge Cases & Tax Rules

| Question for the Council | Assumption Made in This MVP |
| :--- | :--- |
| **What percentage of invoices are clean digital PDFs vs. crooked mobile photos/scans or multi-page statements?** | Built support for both digital PDFs (embedded text extraction via `pdfjs-dist`) and scanned PDFs/images (Vision AI + `tesseract.js` OCR fallback), capped at the first 4 pages per document for MVP responsiveness. |
| **Which currency and tax regimes apply** (e.g., US sales tax, UK VAT, Australian GST), and are mixed-tax-rate line items common? | Defaulted to **USD** (configurable to GBP, AUD, CAD, EUR in Settings) and validated `subtotal + taxAmount ≈ totalAmount` within `±$0.05` rounding tolerance. |
| **How stale is "too old" for a supplier invoice?** | Flagged invoices older than **180 days** as `Needs Human Look` (possible unrecorded settlement) and dates >3 days in the future. |
| **What date format do local suppliers use on ambiguous dates like `04/05/2026`?** | Assumed `DD/MM/YYYY` when ambiguous (`a <= 12 && b <= 12`), while clearly preferring ISO `YYYY-MM-DD` and flagging unrecognized dates. |

---

## 4. Security, Privacy & Auditability

| Question for the Council | Assumption Made in This MVP |
| :--- | :--- |
| **Are there data-residency or privacy restrictions** forbidding sending supplier bank account numbers, tax IDs, or personal sole-trader names to third-party cloud LLM APIs? | Included a **Local OCR + Heuristic** mode (`local-ocr`) where **zero document data leaves the clerk's browser**, alongside opt-in Gemini/OpenAI Vision modes. |
| **What audit trail do external council auditors require** when a clerk edits an extracted amount or overrides a warning? | Tracked `editedByClerk` per field, preserved `sourceSnippet`, required a written **Clerk Verification / Override Note** before approving any `Hold / Escalate` invoice, and included notes/status in exported JSON/CSV and ledger records. |
| **What happens if a supplier changes bank account details on an invoice** (Business Email Compromise / vendor fraud)? | Extracted `bankAccountLast4` as a first-class visible field for clerk comparison; full vendor master-file bank-detail matching is noted as a Phase 2 integration. |
