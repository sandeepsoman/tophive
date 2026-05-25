import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createOutlookDraft } from '../agent/tools/msgraph.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.post('/api/create-outlook-draft', async (req, res) => {
  try {
    const { subject, htmlBody, to } = req.body as { subject: string; htmlBody: string; to?: string[] };
    if (!subject || !htmlBody) {
      res.status(400).json({ error: 'subject and htmlBody are required' });
      return;
    }
    const result = await createOutlookDraft(subject, htmlBody, to ?? []);
    res.json(result);
  } catch (err: any) {
    console.error('Outlook draft error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Serve report data for the UI
app.get('/api/report-data', (_req, res) => {
  const dataPath = join(__dirname, '../../report-data.json');
  if (!existsSync(dataPath)) {
    res.status(404).json({ error: 'No report data found. Run npm run generate first.' });
    return;
  }
  const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
  res.json(data);
});

const PORT = 3001;
app.listen(PORT, () => console.log(`API server running on http://localhost:${PORT}`));
