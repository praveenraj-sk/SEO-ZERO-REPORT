import { Router } from 'express';
import path from 'path';
import { createModuleLogger } from '../config/logger';
import { ReportGenerator } from '../modules/ReportGenerator';
import { OUTPUT_DIR } from '../config/settings';

const log = createModuleLogger('PDF');
const router = Router();

router.post('/generate-pdf', async (req, res) => {
  try {
    const htmlContent = req.body.html || '';
    if (!htmlContent) {
      return res.json({ success: false, error: 'No HTML content provided.' });
    }

    await ReportGenerator.generatePdfFromHtml(htmlContent);

    return res.json({
      success: true,
      pdf_url: '/output/seo_zero_report.pdf',
    });
  } catch (err: any) {
    log.error(`PDF generation error: ${err.message}`);
    return res.json({ success: false, error: err.message });
  }
});

router.get('/output/:filename', (req, res) => {
  const { filename } = req.params;
  res.sendFile(path.join(OUTPUT_DIR, filename));
});

export default router;
