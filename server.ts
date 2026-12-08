import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { processStatementInMemory } from './server/statementExtractor.ts';
import type { ExtractionRequestPayload } from './server/statementExtractor.ts';
import { validatePolarLicenseKey } from './server/polarValidator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // In-memory JSON body parser sized for base64 PDF/image statements (never written to disk)
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/validate-license', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const licenseKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
    const result = await validatePolarLicenseKey(licenseKey, 0);
    res.status(result.httpStatus ?? (result.valid ? 200 : 400)).json(result);
  });

  app.post('/api/extract-statement', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const payload = (req.body ?? {}) as ExtractionRequestPayload;
    const result = await processStatementInMemory(payload);
    // Explicitly clear request body reference after processing
    req.body = null;
    res.status(result.statusCode).json(result.body);
  });

  app.get('/api/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const normalizeUrl = (raw?: string) => {
      const trimmed = (raw ?? '').trim();
      return trimmed.startsWith('https://') || trimmed.startsWith('http://')
        ? trimmed
        : '';
    };
    res.json({
      starterCheckoutUrl: normalizeUrl(
        process.env.VITE_POLAR_STARTER_CHECKOUT_URL,
      ),
      proCheckoutUrl: normalizeUrl(process.env.VITE_POLAR_PRO_CHECKOUT_URL),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', zeroStorage: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LedgerVerify server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LedgerVerify server:', err);
  process.exit(1);
});
