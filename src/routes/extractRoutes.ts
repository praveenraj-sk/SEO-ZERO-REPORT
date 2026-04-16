import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { createModuleLogger } from '../config/logger';
import { sseService } from '../services/SseService';
import { ExtractionPipeline } from '../pipeline/ExtractionPipeline';
import { cleanDomain } from '../utils/urlHelper';

const log = createModuleLogger('ExtractRoutes');
const router = Router();

router.post('/extract', (req, res) => {
  try {
    const { service, location, domains, force, competitors, onpageUrls, mapsUrls, businessNames } = req.body;

    if (!Array.isArray(domains) || domains.length === 0) {
      return res.json({ success: false, error: 'At least 1 domain is required.' });
    }

    const cleanedDomains = domains
      .map((d: string) => (d || '').trim())
      .filter(Boolean)
      .map(cleanDomain);

    if (cleanedDomains.length === 0) {
      return res.json({ success: false, error: 'No valid domains provided.' });
    }

    const competitorSet = new Set<string>(
      Array.isArray(competitors) ? competitors.map((d: string) => cleanDomain(d.trim())) : []
    );

    // onpageUrls: { [domain]: string[] } — specific URLs to crawl instead of full site
    const cleanedOnpageUrls: Record<string, string[]> = {};
    if (onpageUrls && typeof onpageUrls === 'object') {
      for (const [domain, urls] of Object.entries(onpageUrls)) {
        if (Array.isArray(urls) && urls.length > 0) {
          cleanedOnpageUrls[cleanDomain(domain)] = urls.filter((u: any) => typeof u === 'string' && u.startsWith('http'));
        }
      }
    }

    // mapsUrls: { [domain]: string } — Google Maps share URL for direct Place ID lookup
    const cleanedMapsUrls: Record<string, string> = {};
    if (mapsUrls && typeof mapsUrls === 'object') {
      for (const [domain, url] of Object.entries(mapsUrls)) {
        if (typeof url === 'string' && url.startsWith('http')) {
          cleanedMapsUrls[cleanDomain(domain)] = url;
        }
      }
    }

    // businessNames: { [domain]: string } — user-provided business name, overrides auto-detection
    const cleanedBusinessNames: Record<string, string> = {};
    if (businessNames && typeof businessNames === 'object') {
      for (const [domain, name] of Object.entries(businessNames)) {
        if (typeof name === 'string' && name.trim()) {
          cleanedBusinessNames[cleanDomain(domain)] = name.trim();
        }
      }
    }

    const runId = uuidv4();
    log.info(`Extraction started: runId=${runId}, domains=${cleanedDomains.join(', ')}, competitors=${[...competitorSet].join(', ') || 'none'}, onpageUrls=${JSON.stringify(cleanedOnpageUrls)}, mapsUrls=${JSON.stringify(cleanedMapsUrls)}, businessNames=${JSON.stringify(cleanedBusinessNames)}`);

    const pipeline = new ExtractionPipeline(runId, cleanedDomains, service || '', location || '', !!force, competitorSet, cleanedOnpageUrls, cleanedMapsUrls, cleanedBusinessNames);
    pipeline.run().catch((err) => log.error(`Extraction error: ${err.message}`));

    return res.json({ success: true, run_id: runId });
  } catch (err: any) {
    log.error(`/extract error: ${err.message}`);
    return res.json({ success: false, error: err.message });
  }
});

router.get('/extract/stream/:runId', (req, res) => {
  const { runId } = req.params;
  sseService.register(runId, res);
});

export default router;
