import { Router } from 'express';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { createModuleLogger } from '../config/logger';
import { sseService } from '../services/SseService';
import { cacheService } from '../services/CacheService';
import { PUBLIC_DIR } from '../config/settings';
import { ReportPipeline } from '../pipeline/ReportPipeline';
import { BusinessData } from '../types';
import { cleanDomain } from '../utils/urlHelper';

const log = createModuleLogger('ReportRoutes');
const router = Router();

// Serve report form
router.get('/report', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'report.html'));
});

// Generate report from DB data
router.post('/report/generate', async (req, res) => {
  try {
    const data = req.body;

    const client = cleanDomain((data.client || '').trim());
    if (!client) {
      return res.json({ success: false, error: 'Select a client domain.' });
    }

    const competitors: string[] = (data.competitors || [])
      .map((d: string) => cleanDomain((d || '').trim()))
      .filter(Boolean);

    if (competitors.length === 0) {
      return res.json({ success: false, error: 'Select at least 1 competitor.' });
    }

    // Look up business name and location from DB
    const siteInfo = await cacheService.getSiteInfo(client);
    const businessName = siteInfo?.business_name || client.split('.')[0];

    const businessData: BusinessData = {
      business_name: businessName,
      service: '',
      location: siteInfo?.location_target?.description || '',
      website: client,
      logo: data.logo || null,
      competitors,
    };

    const runId = uuidv4();
    log.info(`Report generation started: runId=${runId}, client=${client}, competitors=${competitors.join(', ')}`);

    // keyword_selections: { [domain]: string[] } from the form
    const keywordSelections: Record<string, string[]> = data.keyword_selections || {};

    const pipeline = new ReportPipeline(runId, businessData, keywordSelections);
    pipeline.run().catch((err) => log.error(`Report pipeline error: ${err.message}`));

    return res.json({ success: true, run_id: runId });
  } catch (err: any) {
    log.error(`/report/generate error: ${err.message}`);
    return res.json({ success: false, error: err.message });
  }
});

router.get('/report/stream/:runId', (req, res) => {
  const { runId } = req.params;
  sseService.register(runId, res);
});

export default router;
