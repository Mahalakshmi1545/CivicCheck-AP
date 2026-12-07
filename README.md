# CivicCheck AP — City Council Invoice Triage: KOMMI Mahalakshmi

## The problem, in my words

Accounts payable teams receive invoices in different formats and need to catch duplicate payments, incorrect totals, missing purchase orders, and other risks before approval. Manual review is slow, while automated extraction alone can misread documents. This project helps a clerk extract invoice details, verify them with deterministic rules, review the original document, and record a reasoned decision.

## Questions I asked (and the answers), and questions I'd still ask

The initial council-specific answers were not available, so I made explicit MVP assumptions:

- **Which finance or ERP system is used?** No integration details were provided; the app exports CSV and JSON for manual entry.
- **What counts as a duplicate?** The app checks file hashes, normalized vendor and invoice numbers, near-matching invoice numbers, and matching vendor/amount/date combinations.
- **What requires supervisor review?** The MVP uses a configurable $5,000 fast-track threshold and flags invoices without a purchase order by default.
- **Which currencies and date formats are used?** USD is the default; several currencies are configurable. Ambiguous dates default to DD/MM/YYYY.
- **What privacy and audit controls are required?** Local OCR is available to keep document processing in the browser. The app records clerk edits and requires a note before overriding a critical hold.

Questions I would still ask the council: Which ERP should be integrated? What are the approved currency, tax, and date rules for each department? Which identity provider and access roles are required? What retention period, data residency, and immutable audit requirements apply? Where can the source-of-truth payment ledger be obtained?

## Assumptions I made

- The MVP does not post payments or connect to a live ERP; clerks export verified data for the existing process.
- Purchase orders are required by default, and invoices above $5,000 need additional review.
- The browser's local ledger is seeded with sample records for duplicate-check demonstrations.
- Users authenticate with Firebase Email/Password or Google. Processed invoice details and outcomes are saved in Firebase Realtime Database under the signed-in user's UID; the original PDF is not retained. Existing browser-stored history is migrated when the cloud history is first loaded.
- Local OCR is available for sensitive documents. Optional Gemini or OpenAI-compatible extraction is handled through the Next.js API route.
- Heuristic extraction can miss fields in unusual or low-quality scans; clerks must compare extracted fields with the source document before making a payment decision.

## What I built and how to run it

The Next.js app includes Firebase login and registration, PDF/image upload, PDF preview, local OCR and optional vision extraction, editable extracted fields, duplicate and arithmetic checks, policy warnings, a user-specific invoice history, and CSV/JSON exports. Six sample invoices are available from the upload workspace; they appear in history only after a user chooses to process them.

Prerequisites: Node.js and npm. Configure the Firebase project values with `NEXT_PUBLIC_FIREBASE_*` environment variables if using a different project. Email/Password and Google providers must be enabled in Firebase Authentication. Create a Realtime Database and add an owner-only rule under the root `rules` object so each account can read and write only its own invoice history:

```json
{
  "rules": {
    "userInvoiceHistory": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    }
  }
}
```

Merge this path into your existing rules rather than replacing rules for other app data. Remove any broader root-level read/write grants; Realtime Database rules cascade, so a permissive parent rule would make the user-specific restriction ineffective. A Gemini key is optional; without a remote provider, use Local OCR. Configure any server-side Gemini key as `GEMINI_API_KEY`, not as a `NEXT_PUBLIC_*` variable.

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`. To run a production server, use `npm run build` followed by `npm start`; this app requires a Next.js server for the `/api/extract` route and is not run by opening a standalone `index.html`.

## How I checked it works

- `npm test`: 13 tests passed, including invoice verification cases and the SHA-256 fallback when Web Crypto is unavailable.
- `npx tsc --noEmit`: passed.
- `npm run build`: production build.
- Browser smoke check: the local app returned HTTP 200 after restarting the development server.

The automated tests validate extraction and deterministic rules. Real Firebase sign-in, database rules and cross-device history sync, browser PDF rendering, OCR quality, and remote AI calls depend on the configured services and should also be checked in the target environment.

## How I used AI tools

I used GitHub Copilot to help implement and refine the authentication flow, PDF processing fallback, per-account Firebase history, and this README. I reviewed the changes and used automated tests and TypeScript validation to check them.

## What I'd do next with more time

- Confirm the council's ERP, tax, currency, retention, and approval policies with stakeholders.
- Add immutable audit events and role-based access controls.
- Add role-based access, supervisor approval, and immutable audit events.
- Test with representative council invoices and measure OCR accuracy across real scan conditions.
- Add end-to-end browser tests for registration, sign-in, upload, review, and history restoration.

## Demo: https://youtu.be/Ir2XI6fMsuk
