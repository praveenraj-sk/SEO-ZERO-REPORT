import { v4 as uuidv4 } from 'uuid';
import { createModuleLogger } from '../config/logger';
import { sseService } from '../services/SseService';
import { reportStore } from '../services/ReportStore';
import { cacheService } from '../services/CacheService';
import { BusinessData, KeywordEntry, PipelineStep, RawCompetitorEntry, SeoMetrics } from '../types';
import { cleanDomain } from '../utils/urlHelper';

import { DataProcessor } from '../modules/DataProcessor';
import { InsightEngine } from '../modules/InsightEngine';
import { ReportGenerator } from '../modules/ReportGenerator';
import { dataStore } from '../services/DataStore';
import { getPool } from '../db/pool';
import * as ReportProjectDAO from '../db/ReportProjectDAO';

const log = createModuleLogger('ReportPipeline');

const STEPS: { id: string; label: string }[] = [
  { id: 'data-loading', label: 'Loading Data from Database' },
  { id: 'data-processing', label: 'Processing & Scoring Data' },
  { id: 'insight-generation', label: 'Generating Insights' },
  { id: 'report-rendering', label: 'Rendering Report' },
];

export class ReportPipeline {
  private runId: string;
  private businessData: BusinessData;
  private keywordSelections: Record<string, string[]>;

  constructor(runId: string, businessData: BusinessData, keywordSelections: Record<string, string[]> = {}) {
    this.runId = runId;
    this.businessData = businessData;
    this.keywordSelections = keywordSelections;
  }

  private emitStep(stepId: string, status: PipelineStep['status'], detail?: string, error?: string) {
    const step = STEPS.find((s) => s.id === stepId);
    sseService.emit(this.runId, {
      type: 'step_update',
      data: {
        id: stepId,
        label: step?.label || stepId,
        status,
        detail,
        error,
      },
    });
  }

  private emitAllPending() {
    for (const step of STEPS) {
      this.emitStep(step.id, 'pending');
    }
  }

  async run(): Promise<string> {
    log.info(`Starting report generation for: ${this.businessData.business_name}`);
    this.emitAllPending();

    // Include client website in the domain list
    const competitors = [...this.businessData.competitors];
    const clientWebsite = this.businessData.website;
    if (clientWebsite) {
      const cleaned = cleanDomain(clientWebsite);
      if (!competitors.includes(cleaned)) {
        competitors.unshift(cleaned);
      }
    }

    try {
      // Step 1: Load all data from DB
      this.emitStep('data-loading', 'running');

      const mergedData: RawCompetitorEntry[] = [];
      const missingDomains: string[] = [];

      for (const domain of competitors) {
        const seoMetrics = await cacheService.getSeoMetrics(domain);
        const indexedPages = await cacheService.getIndexedPages(domain);
        const webVitals = await cacheService.getWebVitals(domain);
        const onpage = await cacheService.getOnPage(domain);
        const platform = await cacheService.getPlatform(domain);
        const siteInfo = await cacheService.getSiteInfo(domain);
        // GBP only for client — skip for competitors
        const isClient = domain === cleanDomain(clientWebsite || '');
        const gbp = isClient ? await cacheService.getGbp(domain) : null;

        if (!seoMetrics) {
          missingDomains.push(domain);
          // Create a minimal entry so the domain still appears in the report
          mergedData.push({
            domain,
            authority_score: 0,
            organic_traffic: 0,
            organic_keywords: 0,
            backlinks: 0,
            top_keywords: [],
            top_10_keywords_count: 0,
            indexed_pages: indexedPages || 0,
            web_vitals: webVitals || {},
            onpage: onpage || {},
            platform: platform || 'Unknown',
            business_name: siteInfo?.business_name || domain.split('.')[0],
            location_target: siteInfo?.location_target || { count: 0, description: '' },
            gbp: gbp || {},
            seo_plugin: siteInfo?.seo_plugin || '',
          });
          continue;
        }

        mergedData.push({
          ...seoMetrics,
          indexed_pages: indexedPages || 0,
          web_vitals: webVitals || {},
          onpage: onpage || {},
          platform: platform || 'Unknown',
          business_name: siteInfo?.business_name || domain.split('.')[0],
          location_target: siteInfo?.location_target || { count: 0, description: '' },
          gbp: gbp || {},
          seo_plugin: siteInfo?.seo_plugin || '',
        });
      }

      const loadDetail = missingDomains.length > 0
        ? `${competitors.length} domains loaded (${missingDomains.length} missing SEO data)`
        : `${competitors.length} domains loaded`;
      this.emitStep('data-loading', 'done', loadDetail);

      // Step 2: Data Processing
      this.emitStep('data-processing', 'running');
      const processor = new DataProcessor(mergedData);
      const processedData = processor.process();

      // Apply keyword selections — reorder top_keywords so selected ones come first
      if (Object.keys(this.keywordSelections).length > 0) {
        for (const comp of processedData.competitors) {
          const selected = this.keywordSelections[comp.domain];
          if (!selected || selected.length === 0) continue;

          const kwMap = new Map<string, KeywordEntry>(
            comp.top_keywords.map((k) => [k.keyword, k])
          );
          const front: KeywordEntry[] = selected
            .filter((kw) => kwMap.has(kw))
            .map((kw) => kwMap.get(kw)!);
          const rest = comp.top_keywords.filter((k) => !selected.includes(k.keyword));
          comp.top_keywords = [...front, ...rest];
        }
        log.info('Keyword selections applied');
      }

      this.emitStep('data-processing', 'done');

      // Step 3: Insight Generation
      this.emitStep('insight-generation', 'running');
      const insightEngine = new InsightEngine(processedData, this.businessData.website);
      const insights = insightEngine.generate();
      this.emitStep('insight-generation', 'done');

      // Step 4: Report Rendering
      this.emitStep('report-rendering', 'running');
      const reportGen = new ReportGenerator(this.businessData, processedData, insights, this.keywordSelections);
      const reportHtml = reportGen.renderHtml();

      const reportId = uuidv4();
      reportStore.set(reportId, reportHtml);

      // Store full pipeline data so keyword picker can re-render with custom selections
      dataStore.set(reportId, { businessData: this.businessData, processedData, insights });

      // Create editor-v2 project row in DB (non-blocking — don't fail report if this errors)
      const pool = getPool();
      if (pool) {
        const clientDomain = cleanDomain(this.businessData.website || '');
        ReportProjectDAO.createProject(
          pool, reportId, clientDomain, this.businessData.business_name,
          { businessData: this.businessData, processedData, insights }
        ).catch((err: any) => log.warn(`editor-v2 project save failed: ${err.message}`));
      }

      this.emitStep('report-rendering', 'done');

      sseService.emit(this.runId, { type: 'pipeline_complete', data: { report_id: reportId } });
      sseService.close(this.runId);

      log.info(`Report pipeline complete. Report ID: ${reportId}`);
      return reportId;

    } catch (err: any) {
      log.error(`Report pipeline failed: ${err.message}`);
      sseService.emit(this.runId, { type: 'pipeline_error', data: { error: err.message } });
      sseService.close(this.runId);
      throw err;
    }
  }
}
