require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const connectDB = require('./config/db');
const { isDbConnected } = require('./config/db');
const { sessionMiddleware } = require('./middleware/sessionMiddleware');

const app  = express();
const PORT = process.env.PORT || 5001;

// Initiate MongoDB connection (reused & awaited per-request in serverless)
connectDB();

// ── Middleware ──────────────────────────────────────────────────────────────────
if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
  app.set('trust proxy', 1);
}

const allowedOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
if (process.env.VERCEL_URL) {
  const vercelOrigin = `https://${process.env.VERCEL_URL.trim()}`;
  if (!allowedOrigins.includes(vercelOrigin)) allowedOrigins.push(vercelOrigin);
}
if (process.env.CLIENT_URL) {
  process.env.CLIENT_URL.split(',').map(u => u.trim()).filter(Boolean).forEach(u => {
    if (!allowedOrigins.includes(u)) allowedOrigins.push(u);
  });
}

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(sessionMiddleware);

// Ensure MongoDB connection is ready before handling API v1 routes in serverless
app.use('/api/v1', async (req, res, next) => {
  if (!isDbConnected()) {
    await connectDB();
  }
  next();
});

// ── Routes ──────────────────────────────────────────────────────────────────────

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'PARAKH API', version: '1.0.0' });
});

// Phase 3 & 4: OCR + Extraction routes
const analyzeRouter = require('./routes/analyze');
app.use('/api/v1/analyze', analyzeRouter);

// Phase 5: Database & Knowledge Base routes
const productRouter         = require('./routes/product');
const ingredientRouter      = require('./routes/ingredient');
const knowledgeSourceRouter = require('./routes/knowledgeSource');
const ragRoutes             = require('./routes/rag');

app.use('/api/v1/products',          productRouter);
app.use('/api/v1/ingredients',       ingredientRouter);
app.use('/api/v1/knowledge-sources', knowledgeSourceRouter);
app.use('/api/v1/rag',               ragRoutes);

// Phase 8 & 10: Auth, Preferences, Report Persistence & History routes
const authRouter        = require('./routes/auth');
const adminRouter       = require('./routes/admin');
const preferencesRouter = require('./routes/preferences');
const reportRouter      = require('./routes/report');
const historyRouter     = require('./routes/history');

app.use('/api/v1/auth',        authRouter);
app.use('/api/v1/admin',       adminRouter);
app.use('/api/v1/preferences', preferencesRouter);
app.use('/api/v1/reports',     reportRouter);
app.use('/api/v1/history',     historyRouter);


// ── Global error handler ────────────────────────────────────────────────────────
// Catches any unhandled errors thrown from routes/middleware
app.use((err, req, res, next) => {
  console.error('[Express] Unhandled error:', err.message);
  res.status(500).json({
    error:   true,
    code:    'ERR_INTERNAL',
    message: 'An unexpected server error occurred.',
  });
});

// ── Start (local/standalone server only; Vercel imports `app` directly) ─────────
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`[PARAKH] Express server running on http://localhost:${PORT}`);
    console.log('[PARAKH] OCR: tesseract.js (Node.js) | Quality: sharp (Node.js)');
  });
}

module.exports = app;
