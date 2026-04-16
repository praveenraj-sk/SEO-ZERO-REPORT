import { Router } from 'express';
import path from 'path';
import { PUBLIC_DIR } from '../config/settings';
import { createModuleLogger } from '../config/logger';
import { cacheService } from '../services/CacheService';

const log = createModuleLogger('MiscRoutes');
const router = Router();

// Serve the main form page
router.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'form.html'));
});

// List all domains with cached module info
router.get('/api/domains', async (req, res) => {
  try {
    const domains = await cacheService.listDomains();
    return res.json({ success: true, domains });
  } catch (err: any) {
    log.error(`/api/domains error: ${err.message}`);
    return res.json({ success: true, domains: [] });
  }
});

// Get all keywords for a single domain
router.get('/api/keywords/:domain', async (req, res) => {
  try {
    const { domain } = req.params;
    const seoMetrics = await cacheService.getSeoMetrics(domain);
    if (!seoMetrics || !seoMetrics.top_keywords) {
      return res.json({ success: true, keywords: [] });
    }
    return res.json({ success: true, keywords: seoMetrics.top_keywords });
  } catch (err: any) {
    log.error(`/api/keywords/${req.params.domain} error: ${err.message}`);
    return res.json({ success: true, keywords: [] });
  }
});

export default router;
