import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGeoAuditComputation } from './geo-engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.post('/api/audits/compute', (req, res) => {
  try {
    const report = runGeoAuditComputation(req.body ?? {});
    res.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid audit request.';
    res.status(400).json({ error: message });
  }
});

app.use(express.static(distDir, { maxAge: '1h', index: false }));

app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`GEO Audit Studio listening on http://localhost:${port}`);
});
