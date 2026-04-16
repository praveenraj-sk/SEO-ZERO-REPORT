import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { chromium } from 'playwright';
import { getPool } from '../db/pool';
import { getProject, updateProject } from '../db/ReportProjectDAO';
import { PUBLIC_DIR, OUTPUT_DIR } from '../config/settings';
import { createModuleLogger } from '../config/logger';

const log = createModuleLogger('EditorV2');
const router = Router();

// Serve the GrapesJS editor page
router.get('/editor-v2/:reportId', async (req, res) => {
  const pool = getPool();
  if (!pool) return res.status(500).send('Database unavailable');

  const project = await getProject(pool, req.params.reportId);
  if (!project) return res.status(404).send('Report not found. Please generate a new report.');

  res.sendFile(path.join(PUBLIC_DIR, 'editor-v2.html'));
});

// Load GrapesJS state (components + styles)
router.get('/api/editor-v2/:reportId/load', async (req, res) => {
  const pool = getPool();
  if (!pool) return res.json({ success: false, error: 'Database unavailable' });

  const project = await getProject(pool, req.params.reportId);
  if (!project) return res.json({ success: false, error: 'Not found' });

  res.json({
    success: true,
    gjsComponents: project.gjs_components,
    gjsStyles: project.gjs_styles,
    title: project.title,
    domain: project.domain,
    business_name: project.business_name,
  });
});

// Load SEO data for block data binding
router.get('/api/editor-v2/:reportId/data', async (req, res) => {
  const pool = getPool();
  if (!pool) return res.json({ success: false, error: 'Database unavailable' });

  const project = await getProject(pool, req.params.reportId);
  if (!project) return res.json({ success: false, error: 'Not found' });

  res.json({ success: true, seoData: project.seo_data });
});

// Save GrapesJS state
router.post('/api/editor-v2/:reportId/save', async (req, res) => {
  const pool = getPool();
  if (!pool) return res.json({ success: false, error: 'Database unavailable' });

  const { gjsComponents, gjsStyles } = req.body;
  try {
    await updateProject(pool, req.params.reportId, gjsComponents, gjsStyles);
    res.json({ success: true });
  } catch (err: any) {
    res.json({ success: false, error: err.message });
  }
});

// Generate PDF from GrapesJS output
router.post('/api/editor-v2/:reportId/pdf', async (req, res) => {
  const { html, css } = req.body;
  if (!html) return res.json({ success: false, error: 'No HTML provided' });

  try {
    const fullHtml = `<!DOCTYPE html>
<html><head>
  <meta charset="UTF-8">
  <link href="https://fonts.googleapis.com/css2?family=Gelasio:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="file://${path.join(PUBLIC_DIR, 'css', 'report-blocks.css')}">
  <style>${css || ''}</style>
  <style>
    body { margin: 0; padding: 0; }
    .page { page-break-after: always; }
    .page:last-child { page-break-after: auto; }
  </style>
</head><body>${html}</body></html>`;

    const reportId = req.params.reportId;
    const tempPath = path.join(OUTPUT_DIR, `temp_v2_${reportId}.html`);
    const pdfPath = path.join(OUTPUT_DIR, `report_v2_${reportId}.pdf`);

    fs.writeFileSync(tempPath, fullHtml, 'utf-8');

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(`file://${tempPath}`, { waitUntil: 'networkidle' });
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      margin: { top: '0', right: '0', bottom: '0', left: '0' },
      printBackground: true,
    });
    await browser.close();

    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);

    log.info(`PDF generated: ${pdfPath}`);
    res.json({ success: true, pdf_url: `/output/report_v2_${reportId}.pdf` });
  } catch (err: any) {
    log.warn(`PDF generation failed: ${err.message}`);
    res.json({ success: false, error: err.message });
  }
});

export default router;
