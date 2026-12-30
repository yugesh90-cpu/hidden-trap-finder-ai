# Hidden Trap Finder AI (Terms & Conditions Translator)

**Tagline:** *Understand Before You Agree.*

A lightweight, responsive, SaaS-style AI web application that helps students, employees, tenants, interns, and everyday users understand complicated legal agreements in plain English.

## Features

- **8 Complete Views:** Dashboard, Analyze Document, Analysis Results (with Smart Document Highlighting split-view), AI Comparison (Raw V0 vs Guardrailed V1), Sample Documents (6 demo agreements), Analysis History, Settings, and About Project.
- **3 Detection Categories:**
  1. **Hidden Charges** (late fees, non-refundable charges, deposit deductions, escalating fees)
  2. **Data / Privacy** (data collection, third-party sharing, monitoring/CCTV, retention)
  3. **Lock-in / Exit** (lock-in periods, notice periods, auto-renewals, exit penalties, refund limits)
- **Offline Demo Fallback Engine:** Runs 100% locally with zero API key required. Matches exact source sentences and never fabricates missing clauses.
- **Optional Google Gemini API Integration:** Uses the strict Guardrailed AI system prompt (V1), validates JSON schema, and verifies that every returned quotation exists in the source document. API keys are held in session memory only.
- **Document Input & Validation:** Drag-and-drop or upload `.pdf` (via PDF.js) and `.txt` files, with clear error handling for empty, corrupted, or password-protected PDFs.
- **PDF Report Export:** Downloads a formatted analysis report via jsPDF.

## Quick Start

Open `index.html` directly in any modern browser, or serve it locally:

```bash
cd hidden-trap-finder
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Project Structure

```
hidden-trap-finder/
├── index.html        # Complete SPA layout & all 8 views
├── css/styles.css    # Design system & responsive SaaS styles
├── js/samples.js     # 6 realistic sample agreements (demo content)
├── js/engine.js      # Offline rule-based engine + Gemini API + JSON verifier
├── js/pdf.js         # PDF.js text extraction + jsPDF report generator
├── js/app.js         # Interactive UI controller & XSS-safe rendering
└── README.md         # Setup & architecture guide
```

## Security & Production Notes

- Uploaded documents are never persisted to a server.
- Gemini API keys are kept in memory only (never hardcoded or saved to `localStorage`).
- For production deployments, proxy Gemini API requests through a secure backend server so user-facing clients never handle raw API keys.
- All untrusted document content is escaped before DOM rendering.

## Legal Disclaimer

This application is an educational and informational tool only. It does not provide professional legal advice and does not replace consultation with a qualified legal professional. Always review the original agreement before signing.
