# PARAKH — Personalized Product Intelligence

**Know what goes into your life.**

PARAKH is a MERN-stack product intelligence platform that reads product labels (via photo upload, multi-image front/back upload, live camera, or pasted ingredient text) and generates evidence-grounded, personalized suitability reports tailored to each user's skin type, concerns, sensitivities, allergies, dietary preferences, and ingredient watchlist.

---

## Implemented Features

- **Multi-Modal Product Input:** Upload 1–4 label photos (e.g., front label for brand/product name + back label for ingredients), live camera capture, or manual ingredient text entry.
- **Image Quality Audit & OCR:** Sharp-based 3-point quality check (sharpness, lighting, framing) and Tesseract.js OCR extraction with category-aware parsing (`skincare`, `food`, `supplements`).
- **Interactive Ingredient Review:** Edit, add, remove, search, and confirm extracted ingredients and product identity before analysis.
- **Evidence-Grounded AI & Personalization:** Local RAG vector retrieval + canonical MongoDB ingredient enrichment + Gemini AI reasoning with multi-model failover, strict citation verification, and deterministic allergy/avoidance conflict enforcement (`Appears Suitable for You`, `Suitable with Caution`, `Not Recommended for Your Preferences`, `General Assessment`).
- **Ingredient Detail Profiles:** Formulation role, benefits, concerns, personal relevance, reference citations, and honest uncertainty disclosures.
- **Accounts, History & PDF Export:** `scrypt` password hashing, HMAC-SHA256 `HttpOnly` session/auth cookies, per-account preference & report isolation, searchable history, and print/PDF export.
- **Light & Dark Themes + Brand Reveal:** Warm light mode, charcoal-emerald dark mode (`localStorage` persisted), and a once-per-tab 3-second SVG brand reveal animation.
- **Read-Only Admin Console (`/admin`):** Server-authorized `ADMIN` dashboard showing real MongoDB user/report metrics, 14-day registration trends, category breakdown, and searchable/paginated tables.

---

## Tech Stack

- **Frontend:** React, Vite, React Router, Tailwind CSS, Axios
- **Backend:** Node.js, Express, MongoDB (Mongoose), Sharp, Tesseract.js, `@xenova/transformers`, `@google/genai`, Multer

---

## Local Setup & Installation

### 1. Prerequisites
- Node.js 18+
- MongoDB running locally (or a MongoDB Atlas URI)
- Google Gemini API key

### 2. Install Dependencies
```bash
npm --prefix server install
npm --prefix frontend install
```

### 3. Configure Environment Variables
Copy `server/.env.example` to `server/.env` and set your real values (never commit `.env`):
```bash
cp server/.env.example server/.env
```
Required variables in `server/.env`:
- `PORT=5001`
- `NODE_ENV=development`
- `MONGO_URI=mongodb://127.0.0.1:27017/parakh_db`
- `SESSION_SECRET=<long-random-secret>`
- `CLIENT_URL=http://localhost:5173`
- `GEMINI_API_KEY=<your-gemini-api-key>`
- `GEMINI_MODEL=gemini-3.1-flash-lite`

### 4. Seed Knowledge Base & Run
```bash
# Optional: seed canonical ingredients & RAG knowledge sources
node server/scripts/ingestKnowledgeBase.js

# Run backend & frontend concurrently from root
npm run dev
```
- Frontend: `http://127.0.0.1:5173`
- Backend API: `http://localhost:5001`

---

## Admin Account Setup

Public sign-up always assigns the `USER` role. To grant read-only `ADMIN` access to an existing registered account, run the local CLI promotion script from `server/`:

```bash
cd server
node scripts/promoteAdmin.js user@example.com
```

Then sign in at `/signin` and visit `/admin`.
