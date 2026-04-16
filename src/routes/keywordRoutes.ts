import { Router } from 'express';
import { createModuleLogger } from '../config/logger';
import { dataStore } from '../services/DataStore';
import { reportStore } from '../services/ReportStore';
import { ReportGenerator } from '../modules/ReportGenerator';
import { KeywordEntry } from '../types';

const log = createModuleLogger('KeywordRoutes');
const router = Router();

// Return all keywords for every domain in this report
router.get('/api/keywords/:reportId', (req, res) => {
  const { reportId } = req.params;
  const stored = dataStore.get(reportId);

  if (!stored) {
    return res.json({ success: false, error: 'Report data not found. It may have expired.' });
  }

  const domains = stored.processedData.competitors.map((comp) => ({
    domain: comp.domain,
    business_name: comp.business_name,
    keywords: comp.top_keywords.map((kw) => ({
      keyword: kw.keyword,
      volume: kw.volume,
      position: kw.position,
      relevance_score: kw.relevance_score ?? 0,
    })),
  }));

  return res.json({ success: true, domains });
});

// Apply keyword selections — re-render report with chosen keywords
router.post('/api/keywords/:reportId/apply', async (req, res) => {
  const { reportId } = req.params;
  // selections: { [domain]: string[] }  — ordered list of selected keyword strings per domain
  const { selections } = req.body as { selections: Record<string, string[]> };

  if (!selections || typeof selections !== 'object') {
    return res.json({ success: false, error: 'Invalid selections payload.' });
  }

  const stored = dataStore.get(reportId);
  if (!stored) {
    return res.json({ success: false, error: 'Report data not found. It may have expired.' });
  }

  try {
    const { businessData, processedData, insights } = stored;

    // Deep-clone processedData to avoid mutating the stored original
    const patched = {
      ...processedData,
      competitors: processedData.competitors.map((comp) => {
        const selectedKws = selections[comp.domain];
        if (!selectedKws || selectedKws.length === 0) return comp;

        // Build ordered selected entries from the full keyword list
        const kwMap = new Map<string, KeywordEntry>(
          comp.top_keywords.map((k) => [k.keyword, k])
        );

        const selected: KeywordEntry[] = selectedKws
          .filter((kw) => kwMap.has(kw))
          .map((kw) => kwMap.get(kw)!);

        // Put selected first, then remaining (preserves full list for future re-selection)
        const remaining = comp.top_keywords.filter((k) => !selectedKws.includes(k.keyword));

        return { ...comp, top_keywords: [...selected, ...remaining] };
      }),
    };

    // Re-render HTML
    const reportGen = new ReportGenerator(businessData, patched, insights);
    const reportHtml = reportGen.renderHtml();
    reportStore.set(reportId, reportHtml);

    // Update stored data so future re-selections start from current state
    dataStore.set(reportId, { businessData, processedData: patched, insights });

    log.info(`Keywords applied for report ${reportId}`);
    return res.json({ success: true });
  } catch (err: any) {
    log.error(`Keyword apply error: ${err.message}`);
    return res.json({ success: false, error: err.message });
  }
});

export default router;
