import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { chromium } from 'playwright';
import { reportStore } from '../services/ReportStore';
import { PUBLIC_DIR, OUTPUT_DIR } from '../config/settings';

const router = Router();

router.get('/editor/:reportId', (req, res) => {
  const { reportId } = req.params;
  if (!reportStore.has(reportId)) {
    return res.status(404).send('Report not found. Please generate a new report.');
  }
  // Serve editor HTML with report_id injected
  const editorPath = path.join(PUBLIC_DIR, 'editor.html');
  res.sendFile(editorPath);
});

router.get('/report-html/:reportId', (req, res) => {
  const { reportId } = req.params;
  const html = reportStore.get(reportId);
  if (!html) {
    return res.status(404).send('Not found');
  }
  res.set('Content-Type', 'text/html');
  res.send(html);
});

router.get('/report-screenshots/:reportId', async (req, res) => {
  const { reportId } = req.params;
  const html = reportStore.get(reportId);
  if (!html) return res.status(404).json({ success: false, error: 'Not found' });

  const tempPath = path.join(OUTPUT_DIR, `temp_screenshots_${reportId}.html`);
  fs.writeFileSync(tempPath, html, 'utf-8');

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.goto(`file://${tempPath}`, { waitUntil: 'networkidle' });

  const pages = await page.$$('.page');
  const screenshots: string[] = [];

  for (const pageEl of pages) {
    const buf = await pageEl.screenshot({ type: 'png' });
    screenshots.push(`data:image/png;base64,${buf.toString('base64')}`);
  }

  await browser.close();
  if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);

  res.json({ success: true, screenshots });
});

export default router;
